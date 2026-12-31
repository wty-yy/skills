import contextlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import io
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch


MODULE_PATH = Path(__file__).with_name('vps_traffic_stats.py')
TEST_SECRET = 'test-hy2-secret-0123456789abcdef01234567'


def load_module(name='vps_traffic_stats_under_test'):
    spec = importlib.util.spec_from_file_location(name, MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def create_xui_db(db_path: Path, inbounds: list[tuple], client_rows: list[tuple]) -> None:
    conn = sqlite3.connect(db_path)
    conn.execute(
        'CREATE TABLE inbounds (id INTEGER PRIMARY KEY, protocol TEXT, stream_settings TEXT, remark TEXT)'
    )
    conn.execute(
        'CREATE TABLE client_traffics '
        '(id INTEGER PRIMARY KEY AUTOINCREMENT, inbound_id INTEGER, enable INTEGER, '
        'email TEXT, up INTEGER, down INTEGER)'
    )
    conn.executemany('INSERT INTO inbounds VALUES (?, ?, ?, ?)', inbounds)
    conn.executemany(
        'INSERT INTO client_traffics (inbound_id, enable, email, up, down) VALUES (?, ?, ?, ?, ?)',
        client_rows,
    )
    conn.commit()
    conn.close()


class MockHysteriaStatsServer:
    def __init__(self, secret: str):
        self.secret = secret
        self.traffic = {}
        self.online = {}

        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                pass

            def do_GET(self):
                if outer.secret and self.headers.get('Authorization') != outer.secret:
                    self.send_response(401)
                    self.end_headers()
                    return
                if self.path.startswith('/traffic'):
                    body = json.dumps(outer.traffic).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                elif self.path.startswith('/online'):
                    body = json.dumps(outer.online).encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                else:
                    self.send_response(404)
                    self.end_headers()

        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.listen = f'127.0.0.1:{self.httpd.server_address[1]}'
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.httpd.shutdown()
        self.httpd.server_close()


class VpsTrafficStatsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.state_dir = self.root / 'state'
        self.hy2_cfg = self.root / 'config.yaml'
        self.xui_db = self.root / 'x-ui.db'
        self.usage_json = self.root / 'usage.json'
        self.mod = load_module()

    def tearDown(self):
        self.tmp.cleanup()

    def write_hy2_cfg(self, listen: str, secret: str, users: list[str]) -> None:
        user_lines = '\n'.join(f'    {u}: "pw-{u}"' for u in users)
        content = (
            'listen: :34443\n'
            'auth:\n'
            '  type: userpass\n'
            '  userpass:\n'
            f'{user_lines}\n'
            'trafficStats:\n'
            f'  listen: {listen}\n'
            f'  secret: "{secret}"\n'
        )
        self.hy2_cfg.write_text(content, encoding='utf-8')

    def test_parse_hysteria_config_and_loopback_guard(self):
        self.write_hy2_cfg('127.0.0.1:9999', TEST_SECRET, ['alice', 'bob', 'carol'])
        parsed = self.mod.parse_hysteria_config(self.hy2_cfg)
        self.assertEqual(parsed['listen'], '127.0.0.1:9999')
        self.assertEqual(parsed['secret'], TEST_SECRET)
        self.assertEqual(parsed['users'], ['alice', 'bob', 'carol'])

        self.assertTrue(self.mod.is_loopback_listen('127.0.0.1:9999'))
        self.assertTrue(self.mod.is_loopback_listen('[::1]:9999'))
        self.assertTrue(self.mod.is_loopback_listen('localhost:9999'))
        self.assertFalse(self.mod.is_loopback_listen('0.0.0.0:9999'))
        self.assertFalse(self.mod.is_loopback_listen(':9999'))
        self.assertFalse(self.mod.is_loopback_listen('203.0.113.10:9999'))

        with self.assertRaises(ValueError):
            self.mod.fetch_hysteria_endpoint('0.0.0.0:9999', TEST_SECRET, 'traffic')

    def test_normalize_user_across_all_vps_conventions(self):
        # Multi-user rn<id>-<user> convention
        k101 = ['alice', 'bob', 'carol', 'dave']
        self.assertEqual(self.mod.normalize_user('rn101-alice', k101), 'alice')
        self.assertEqual(self.mod.normalize_user('rn101-alice-reality', k101), 'alice')
        self.assertEqual(self.mod.normalize_user('alice', k101), 'alice')

        # Multi-user with transport suffix + legacy unmanaged email
        k202 = ['rn202', 'erin', 'frank', 'grace']
        self.assertEqual(self.mod.normalize_user('rn202-erin-vmess', k202), 'erin')
        self.assertEqual(self.mod.normalize_user('rn202-erin-xhttp', k202), 'erin')
        self.assertEqual(self.mod.normalize_user('rn202-erin-reality', k202), 'erin')
        self.assertEqual(self.mod.normalize_user('cdn1-vmess', k202), 'cdn1-vmess')

        # Single-user racknerd<id>-<transport> convention
        k303 = ['rn303']
        self.assertEqual(self.mod.normalize_user('racknerd303-vmess', k303), 'rn303')
        self.assertEqual(self.mod.normalize_user('racknerd303-xhttp', k303), 'rn303')
        self.assertEqual(self.mod.normalize_user('racknerd303-reality', k303), 'rn303')

        # Explicit alias override
        self.assertEqual(
            self.mod.normalize_user('cdn1-vmess', k202, aliases={'cdn1-vmess': 'legacy'}),
            'legacy',
        )

    def test_restart_proof_accumulation_and_month_rollover(self):
        with MockHysteriaStatsServer(TEST_SECRET) as srv:
            self.write_hy2_cfg(srv.listen, TEST_SECRET, ['alice', 'bob'])
            create_xui_db(
                self.xui_db,
                [
                    (1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess'),
                    (2, 'vless', json.dumps({'network': 'tcp', 'security': 'reality'}), 'reality'),
                ],
                [
                    (1, 1, 'rn101-alice', 1000, 4000),
                    (2, 1, 'rn101-alice-reality', 500, 1500),
                    (1, 1, 'rn101-bob', 2000, 3000),
                ],
            )

            # T1 (2026-12-25): first poll -> HY2 initial bytes captured, Xray monthly baseline set
            srv.traffic = {'alice': {'tx': 100, 'rx': 900}}
            dec_ts = 1798200000  # 2026-12-25 UTC
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                res1 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts)
            self.assertEqual(res1['hy2_deltas'], {'alice': (100, 900)})
            self.assertEqual(res1['xray_deltas'], {})

            # T2 (same instance): incremental HY2 + incremental Xray
            srv.traffic = {'alice': {'tx': 300, 'rx': 2900}, 'bob': {'tx': 50, 'rx': 150}}
            conn = sqlite3.connect(self.xui_db)
            conn.execute("UPDATE client_traffics SET up=1500, down=5500 WHERE email='rn101-alice'")
            conn.commit()
            conn.close()
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                res2 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts + 60)
            self.assertEqual(res2['hy2_deltas'], {'alice': (200, 2000), 'bob': (50, 150)})
            self.assertEqual(res2['xray_deltas'], {'1:rn101-alice': (500, 1500)})

            # T3 (hysteria-server RESTARTED! New instance_id, and alice already sent MORE than before restart)
            srv.traffic = {'alice': {'tx': 400, 'rx': 4000}}
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='200:222'):
                res3 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts + 120)
            # Must add full 400/4000, NOT subtract old 300/2900!
            self.assertEqual(res3['hy2_deltas'], {'alice': (400, 4000)})

            # T4 (UTC month rollover to 2027-01-01)
            jan_ts = 1798761660  # 2027-01-01 00:01 UTC
            srv.traffic = {'alice': {'tx': 500, 'rx': 4500}}
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='200:222'):
                res4 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=jan_ts)
            self.assertEqual(res4['month'], '2027-01')
            self.assertEqual(res4['hy2_deltas'], {'alice': (100, 500)})

            state = res4['state']
            # Dec HY2 total for alice: (100+200+400=700 tx, 900+2000+4000=6900 rx)
            self.assertEqual(state['hysteria']['monthly']['2026-12']['alice'], {'tx': 700, 'rx': 6900})
            # Jan HY2 total for alice: (100 tx, 500 rx)
            self.assertEqual(state['hysteria']['monthly']['2027-01']['alice'], {'tx': 100, 'rx': 500})
            # Cumulative HY2 for alice: (800 tx, 7400 rx)
            self.assertEqual(state['hysteria']['cumulative']['alice'], {'tx': 800, 'rx': 7400})

            # Verify state.json never stores the secret and has mode 0600
            state_path = self.state_dir / 'state.json'
            self.assertNotIn(TEST_SECRET, state_path.read_text(encoding='utf-8'))
            self.assertEqual(os.stat(state_path).st_mode & 0o777, 0o600)

    def test_merged_report_and_secret_redaction(self):
        with MockHysteriaStatsServer(TEST_SECRET) as srv:
            self.write_hy2_cfg(srv.listen, TEST_SECRET, ['alice', 'bob'])
            create_xui_db(
                self.xui_db,
                [
                    (1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess'),
                    (2, 'vless', json.dumps({'network': 'xhttp', 'security': 'tls'}), 'xhttp'),
                    (3, 'vless', json.dumps({'network': 'tcp', 'security': 'reality'}), 'reality'),
                ],
                [
                    (1, 1, 'rn101-alice', 1000, 2000),
                    (2, 1, 'rn101-alice-xhttp', 500, 500),
                    (3, 1, 'rn101-alice-reality', 1000, 1000),
                    (1, 1, 'rn101-bob', 2000, 2000),
                ],
            )
            self.usage_json.write_text(
                json.dumps({'used': 100000, 'total': 500000, 'remaining': 400000, 'checked_at': 1798200000}),
                encoding='utf-8',
            )
            srv.traffic = {'alice': {'tx': 1000, 'rx': 3000}, 'bob': {'tx': 500, 'rx': 500}}
            srv.online = {'alice': 2}

            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                rep = self.mod.build_report(
                    self.hy2_cfg,
                    self.xui_db,
                    self.state_dir,
                    usage_path=self.usage_json,
                    period='both',
                    now_ts=1798200000,
                )

            # Cumulative table: alice = 4000 HY2 + 3000 VMess + 1000 XHTTP + 2000 Reality = 10000
            #                   bob = 1000 HY2 + 4000 VMess = 5000
            rows = {r['user']: r for r in rep['tables']['total']['rows']}
            self.assertEqual(rows['alice']['hy2'], 4000)
            self.assertEqual(rows['alice']['vmess'], 3000)
            self.assertEqual(rows['alice']['xhttp'], 1000)
            self.assertEqual(rows['alice']['reality'], 2000)
            self.assertEqual(rows['alice']['total'], 10000)
            self.assertEqual(rows['alice']['online'], 2)
            self.assertAlmostEqual(rows['alice']['share_pct'], 66.6666, places=2)
            self.assertEqual(rows['bob']['total'], 5000)
            self.assertAlmostEqual(rows['bob']['share_pct'], 33.3333, places=2)

            rendered = self.mod.format_report_text(rep)
            self.assertIn('RackNerd Official Monthly Meter', rendered)
            self.assertIn('HY2-TX', rendered)
            self.assertIn('HY2-RX', rendered)
            self.assertIn('HY2 direction:', rendered)
            self.assertIn('alice', rendered)
            self.assertIn('bob', rendered)
            self.assertNotIn(TEST_SECRET, rendered)

    def test_strip_yaml_scalar_with_quoted_inline_comments(self):
        self.assertEqual(self.mod._strip_yaml_scalar('"my-secret" # inline comment'), 'my-secret')
        self.assertEqual(self.mod._strip_yaml_scalar("'my-secret' # inline comment"), 'my-secret')
        self.assertEqual(self.mod._strip_yaml_scalar('"sec # ret" # real comment'), 'sec # ret')
        self.assertEqual(self.mod._strip_yaml_scalar("'it''s-secret' # comment"), "it's-secret")
        self.assertEqual(self.mod._strip_yaml_scalar('plain-secret # comment'), 'plain-secret')
        self.hy2_cfg.write_text(
            'trafficStats:\n'
            '  listen: "127.0.0.1:9999" # loopback only\n'
            f'  secret: "{TEST_SECRET}" # rotate quarterly\n',
            encoding='utf-8',
        )
        parsed = self.mod.parse_hysteria_config(self.hy2_cfg)
        self.assertEqual(parsed['listen'], '127.0.0.1:9999')
        self.assertEqual(parsed['secret'], TEST_SECRET)

    def test_xray_keyed_by_inbound_and_email_plus_legacy_migration(self):
        # Two different inbounds sharing the exact same email must stay separated by protocol
        create_xui_db(
            self.xui_db,
            [
                (1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess'),
                (2, 'vless', json.dumps({'network': 'xhttp', 'security': 'tls'}), 'xhttp'),
            ],
            [
                (1, 1, 'shared-user', 1000, 2000),
                (2, 1, 'shared-user', 500, 1500),
            ],
        )
        clients = self.mod.read_xui_traffics(self.xui_db)
        self.assertIn('1:shared-user', clients)
        self.assertIn('2:shared-user', clients)
        self.assertEqual(clients['1:shared-user']['protocol'], 'vmess')
        self.assertEqual(clients['2:shared-user']['protocol'], 'xhttp')

        # Verify seamless legacy migration for single-inbound plain-email state.json
        self.state_dir.mkdir(parents=True, exist_ok=True)
        legacy_state = self.mod.empty_state(1798200000)
        legacy_state['xray']['monthly_since'] = 1798200000
        legacy_state['xray']['last_raw'] = {
            'rn303-vmess': {'up': 10000, 'down': 20000, 'protocol': 'vmess'},
        }
        self.mod.save_state_atomic(self.state_dir / 'state.json', legacy_state)
        create_xui_db(
            self.root / 'legacy-xui.db',
            [(1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess')],
            [(1, 1, 'rn303-vmess', 10500, 21000)],
        )
        live = self.mod.read_xui_traffics(self.root / 'legacy-xui.db')
        deltas = self.mod.apply_xray_sample(legacy_state, live, '2026-12', 1798200060)
        # Only incremental delta (500, 1000), NOT full all-time counter (10500, 21000)
        self.assertEqual(deltas, {'1:rn303-vmess': (500, 1000)})
        self.assertNotIn('rn303-vmess', legacy_state['xray']['last_raw'])
        self.assertIn('1:rn303-vmess', legacy_state['xray']['last_raw'])

    def test_official_usage_month_validation_gib_display_rollover_label_and_nic_delta(self):
        gib = 1024 ** 3
        dec_ts = 1798200000  # 2026-12-25 UTC
        jan_ts = 1798765200  # 2027-01-01 01:00 UTC

        proc_dev = self.root / 'proc_net_dev'
        proc_route = self.root / 'proc_net_route'
        proc_route.write_text(
            'Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT\n'
            'eth0\t00000000\t0100000A\t0003\t0\t0\t100\t00000000\t0\t0\t0\n',
            encoding='utf-8',
        )

        def write_proc_dev(rx_b: int, tx_b: int):
            proc_dev.write_text(
                'Inter-|   Receive |  Transmit\n'
                ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n'
                '    lo: 100 1 0 0 0 0 0 0 100 1 0 0 0 0 0 0\n'
                f'  eth0: {rx_b} 10 0 0 0 0 0 0 {tx_b} 10 0 0 0 0 0 0\n',
                encoding='utf-8',
            )

        with MockHysteriaStatsServer(TEST_SECRET) as srv:
            self.write_hy2_cfg(srv.listen, TEST_SECRET, ['alice'])
            create_xui_db(self.xui_db, [], [])

            # Baseline in Dec 2026
            write_proc_dev(1000 * gib, 1000 * gib)
            srv.traffic = {'alice': {'tx': 5 * gib, 'rx': 5 * gib}}
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                self.mod.collect_once(
                    self.hy2_cfg, self.xui_db, self.state_dir,
                    now_ts=dec_ts, proc_net_dev=proc_dev, proc_net_route=proc_route,
                )

            # Jan 2027: +10 GiB HY2 proxy (6 GiB TX, 4 GiB RX) vs +24 GiB NIC (11 GiB RX + 13 GiB TX -> 1.20x over 2x proxy)
            write_proc_dev(1011 * gib, 1013 * gib)
            srv.traffic = {'alice': {'tx': 11 * gib, 'rx': 9 * gib}}
            self.usage_json.write_text(
                json.dumps({
                    'used': 910 * gib,
                    'total': 3000 * gib,
                    'remaining': 2090 * gib,
                    'checked_at': jan_ts - 60,
                    'month': '2026-12',  # Mismatched month!
                }),
                encoding='utf-8',
            )
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                rep_mismatch = self.mod.build_report(
                    self.hy2_cfg, self.xui_db, self.state_dir,
                    usage_path=self.usage_json, period='month', now_ts=jan_ts,
                    proc_net_dev=proc_dev, proc_net_route=proc_route,
                )
            self.assertFalse(rep_mismatch['official_usage']['month_match'])
            txt_mismatch = self.mod.format_report_text(rep_mismatch)
            self.assertIn('MONTH MISMATCH', txt_mismatch)
            self.assertNotIn('910.00 GiB / 3000.00 GiB', txt_mismatch)
            # Monthly rollover label must clamp to 2027-01-01 00:00 UTC, NOT 2026-12-25!
            self.assertIn('HY2 tracked since 2027-01-01 00:00 UTC', txt_mismatch)
            # NIC overhead visibility
            self.assertIn('NIC (eth0) delta: 24.00 GiB', txt_mismatch)
            self.assertIn('NIC / 2x Proxy: 1.20x', txt_mismatch)
            self.assertIn('HY2 direction: TX 6.00 GiB / RX 4.00 GiB (TX/RX: 1.50x)', txt_mismatch)

            # Matching month displays 3000.00 GiB (NOT 2.93 TiB)
            self.usage_json.write_text(
                json.dumps({
                    'used': 910 * gib,
                    'total': 3000 * gib,
                    'remaining': 2090 * gib,
                    'checked_at': jan_ts - 60,
                    'month': '2027-01',
                }),
                encoding='utf-8',
            )
            rep_match = self.mod.build_report(
                self.hy2_cfg, self.xui_db, self.state_dir,
                usage_path=self.usage_json, period='month', do_collect=False, now_ts=jan_ts,
            )
            txt_match = self.mod.format_report_text(rep_match)
            self.assertIn('910.00 GiB / 3000.00 GiB', txt_match)
            self.assertNotIn('2.93 TiB', txt_match)

            # Reboot reset on NIC counter (curr < prev) safely adds curr
            write_proc_dev(1 * gib, 2 * gib)
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                res_reboot = self.mod.collect_once(
                    self.hy2_cfg, self.xui_db, self.state_dir,
                    now_ts=jan_ts + 60, proc_net_dev=proc_dev, proc_net_route=proc_route,
                )
            self.assertEqual(res_reboot['nic_delta'], (1 * gib, 2 * gib))

    def test_corrupt_state_recovery(self):
        self.state_dir.mkdir(parents=True, exist_ok=True)
        (self.state_dir / 'state.json').write_text('{corrupt', encoding='utf-8')
        buf = io.StringIO()
        with contextlib.redirect_stderr(buf):
            state = self.mod.load_state(self.state_dir / 'state.json', 1798200000)
        self.assertEqual(state['schema_version'], 1)
        self.assertTrue((self.state_dir / 'state.json.corrupt.1798200000').is_file())


if __name__ == '__main__':
    unittest.main()
