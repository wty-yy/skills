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
        self.write_hy2_cfg('127.0.0.1:9999', TEST_SECRET, ['wty', 'yjw', 'wmh'])
        parsed = self.mod.parse_hysteria_config(self.hy2_cfg)
        self.assertEqual(parsed['listen'], '127.0.0.1:9999')
        self.assertEqual(parsed['secret'], TEST_SECRET)
        self.assertEqual(parsed['users'], ['wty', 'yjw', 'wmh'])

        self.assertTrue(self.mod.is_loopback_listen('127.0.0.1:9999'))
        self.assertTrue(self.mod.is_loopback_listen('[::1]:9999'))
        self.assertTrue(self.mod.is_loopback_listen('localhost:9999'))
        self.assertFalse(self.mod.is_loopback_listen('0.0.0.0:9999'))
        self.assertFalse(self.mod.is_loopback_listen(':9999'))
        self.assertFalse(self.mod.is_loopback_listen('192.255.132.188:9999'))

        with self.assertRaises(ValueError):
            self.mod.fetch_hysteria_endpoint('0.0.0.0:9999', TEST_SECRET, 'traffic')

    def test_normalize_user_across_all_vps_conventions(self):
        # racknerd_188
        k188 = ['wty', 'yjw', 'sxy', 'wt', 'zh', 'wmh']
        self.assertEqual(self.mod.normalize_user('rn188-wty', k188), 'wty')
        self.assertEqual(self.mod.normalize_user('rn188-wty-reality', k188), 'wty')
        self.assertEqual(self.mod.normalize_user('wty', k188), 'wty')

        # racknerd_241
        k241 = ['rn241', 'zbc', 'xfy', 'yjs', 'zms', 'ghw']
        self.assertEqual(self.mod.normalize_user('rn241-zbc-vmess', k241), 'zbc')
        self.assertEqual(self.mod.normalize_user('rn241-zbc-xhttp', k241), 'zbc')
        self.assertEqual(self.mod.normalize_user('rn241-zbc-reality', k241), 'zbc')
        self.assertEqual(self.mod.normalize_user('cdn8-vmess', k241), 'cdn8-vmess')

        # racknerd_246
        k246 = ['rn246']
        self.assertEqual(self.mod.normalize_user('racknerd246-vmess', k246), 'rn246')
        self.assertEqual(self.mod.normalize_user('racknerd246-xhttp', k246), 'rn246')
        self.assertEqual(self.mod.normalize_user('racknerd246-reality', k246), 'rn246')

        # racknerd_184
        k184 = ['wty', 'ghw', 'yjs', 'zms']
        self.assertEqual(self.mod.normalize_user('wty', k184), 'wty')
        self.assertEqual(self.mod.normalize_user('rn184-ghw-reality', k184), 'ghw')

        # explicit alias override
        self.assertEqual(
            self.mod.normalize_user('cdn8-vmess', k241, aliases={'cdn8-vmess': 'legacy'}),
            'legacy',
        )

    def test_restart_proof_accumulation_and_month_rollover(self):
        with MockHysteriaStatsServer(TEST_SECRET) as srv:
            self.write_hy2_cfg(srv.listen, TEST_SECRET, ['wty', 'yjw'])
            create_xui_db(
                self.xui_db,
                [
                    (1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess'),
                    (2, 'vless', json.dumps({'network': 'tcp', 'security': 'reality'}), 'reality'),
                ],
                [
                    (1, 1, 'rn188-wty', 1000, 4000),
                    (2, 1, 'rn188-wty-reality', 500, 1500),
                    (1, 1, 'rn188-yjw', 2000, 3000),
                ],
            )

            # T1 (2026-12-25): first poll -> HY2 initial bytes captured, Xray monthly baseline set
            srv.traffic = {'wty': {'tx': 100, 'rx': 900}}
            dec_ts = 1798200000  # 2026-12-25 UTC
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                res1 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts)
            self.assertEqual(res1['hy2_deltas'], {'wty': (100, 900)})
            self.assertEqual(res1['xray_deltas'], {})

            # T2 (same instance): incremental HY2 + incremental Xray
            srv.traffic = {'wty': {'tx': 300, 'rx': 2900}, 'yjw': {'tx': 50, 'rx': 150}}
            conn = sqlite3.connect(self.xui_db)
            conn.execute("UPDATE client_traffics SET up=1500, down=5500 WHERE email='rn188-wty'")
            conn.commit()
            conn.close()
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                res2 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts + 60)
            self.assertEqual(res2['hy2_deltas'], {'wty': (200, 2000), 'yjw': (50, 150)})
            self.assertEqual(res2['xray_deltas'], {'rn188-wty': (500, 1500)})

            # T3 (hysteria-server RESTARTED! New instance_id, and wty already sent MORE than before restart)
            srv.traffic = {'wty': {'tx': 400, 'rx': 4000}}
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='200:222'):
                res3 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=dec_ts + 120)
            # Must add full 400/4000, NOT subtract old 300/2900!
            self.assertEqual(res3['hy2_deltas'], {'wty': (400, 4000)})

            # T4 (UTC month rollover to 2027-01-01)
            jan_ts = 1798761660  # 2027-01-01 00:01 UTC
            srv.traffic = {'wty': {'tx': 500, 'rx': 4500}}
            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='200:222'):
                res4 = self.mod.collect_once(self.hy2_cfg, self.xui_db, self.state_dir, now_ts=jan_ts)
            self.assertEqual(res4['month'], '2027-01')
            self.assertEqual(res4['hy2_deltas'], {'wty': (100, 500)})

            state = res4['state']
            # Dec HY2 total for wty: (100+200+400=700 tx, 900+2000+4000=6900 rx)
            self.assertEqual(state['hysteria']['monthly']['2026-12']['wty'], {'tx': 700, 'rx': 6900})
            # Jan HY2 total for wty: (100 tx, 500 rx)
            self.assertEqual(state['hysteria']['monthly']['2027-01']['wty'], {'tx': 100, 'rx': 500})
            # Cumulative HY2 for wty: (800 tx, 7400 rx)
            self.assertEqual(state['hysteria']['cumulative']['wty'], {'tx': 800, 'rx': 7400})

            # Verify state.json never stores the secret and has mode 0600
            state_path = self.state_dir / 'state.json'
            self.assertNotIn(TEST_SECRET, state_path.read_text(encoding='utf-8'))
            self.assertEqual(os.stat(state_path).st_mode & 0o777, 0o600)

    def test_merged_report_and_secret_redaction(self):
        with MockHysteriaStatsServer(TEST_SECRET) as srv:
            self.write_hy2_cfg(srv.listen, TEST_SECRET, ['wty', 'yjw'])
            create_xui_db(
                self.xui_db,
                [
                    (1, 'vmess', json.dumps({'network': 'ws', 'security': 'tls'}), 'vmess'),
                    (2, 'vless', json.dumps({'network': 'xhttp', 'security': 'tls'}), 'xhttp'),
                    (3, 'vless', json.dumps({'network': 'tcp', 'security': 'reality'}), 'reality'),
                ],
                [
                    (1, 1, 'rn188-wty', 1000, 2000),
                    (2, 1, 'rn188-wty-xhttp', 500, 500),
                    (3, 1, 'rn188-wty-reality', 1000, 1000),
                    (1, 1, 'rn188-yjw', 2000, 2000),
                ],
            )
            self.usage_json.write_text(
                json.dumps({'used': 100000, 'total': 500000, 'remaining': 400000, 'checked_at': 1798200000}),
                encoding='utf-8',
            )
            srv.traffic = {'wty': {'tx': 1000, 'rx': 3000}, 'yjw': {'tx': 500, 'rx': 500}}
            srv.online = {'wty': 2}

            with patch.object(self.mod, 'get_hysteria_instance_id', return_value='100:111'):
                rep = self.mod.build_report(
                    self.hy2_cfg,
                    self.xui_db,
                    self.state_dir,
                    usage_path=self.usage_json,
                    period='both',
                    now_ts=1798200000,
                )

            # Cumulative table: wty = 4000 HY2 + 3000 VMess + 1000 XHTTP + 2000 Reality = 10000
            #                   yjw = 1000 HY2 + 4000 VMess = 5000
            rows = {r['user']: r for r in rep['tables']['total']['rows']}
            self.assertEqual(rows['wty']['hy2'], 4000)
            self.assertEqual(rows['wty']['vmess'], 3000)
            self.assertEqual(rows['wty']['xhttp'], 1000)
            self.assertEqual(rows['wty']['reality'], 2000)
            self.assertEqual(rows['wty']['total'], 10000)
            self.assertEqual(rows['wty']['online'], 2)
            self.assertAlmostEqual(rows['wty']['share_pct'], 66.6666, places=2)
            self.assertEqual(rows['yjw']['total'], 5000)
            self.assertAlmostEqual(rows['yjw']['share_pct'], 33.3333, places=2)

            rendered = self.mod.format_report_text(rep)
            self.assertIn('RackNerd Official Monthly Meter', rendered)
            self.assertIn('wty', rendered)
            self.assertIn('yjw', rendered)
            self.assertNotIn(TEST_SECRET, rendered)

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
