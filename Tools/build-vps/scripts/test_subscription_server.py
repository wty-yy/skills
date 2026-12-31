import contextlib
import datetime as dt
import errno
import gzip
import http.client
import importlib.util
import io
import ipaddress
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen


MODULE_PATH = Path(__file__).with_name('subscription_server.py')
TEST_TOKEN = 'test-token-0123456789abcdef'


def load_module(name='subscription_under_test'):
    spec = importlib.util.spec_from_file_location(name, MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def generate_self_signed_cert(directory, common_name, prefix='cert'):
    cert_path = Path(directory) / f'{prefix}.pem'
    key_path = Path(directory) / f'{prefix}.key'
    subprocess.run(
        [
            'openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
            '-keyout', str(key_path),
            '-out', str(cert_path),
            '-days', '2',
            '-subj', f'/CN={common_name}',
            '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1',
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return cert_path, key_path


class SubscriptionTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.server_ip = '127.0.0.1'
        self.settings_data = {
            'server_ip': self.server_ip,
            'listen_host': '127.0.0.1',
            'port': 2087,
            'expires_at': None,
            'token': TEST_TOKEN,
            'api_credentials': str(self.root / 'api.json'),
        }
        (self.root / 'settings.json').write_text(json.dumps(self.settings_data), encoding='utf-8')
        (self.root / 'api.json').write_text(
            json.dumps({'key': 'SECRET_KEY', 'hash': 'SECRET_HASH'}),
            encoding='utf-8',
        )
        (self.root / 'clash.yaml').write_text(
            'mixed-port: 7890\nproxies:\n  - name: demo\nrules:\n  - MATCH,DIRECT\n',
            encoding='utf-8',
        )
        self.environment = patch.dict(
            os.environ,
            {
                'RACKNERD_SUB_CONFIG': str(self.root),
                'RACKNERD_SUB_DATA': str(self.root),
            },
        )
        self.environment.start()
        self.module = load_module()

    def tearDown(self):
        self.environment.stop()
        self.directory.cleanup()

    def api_result(self, **updates):
        value = {'status': 'success', 'ipaddress': self.server_ip, 'bw': '10000,1200,8800,12'}
        value.update(updates)
        return io.BytesIO(json.dumps(value).encode('utf-8'))

    @contextlib.contextmanager
    def run_server(self, use_tls=False, settings_overrides=None, **server_kwargs):
        cfg = self.module.load_settings(self.root)
        cfg['port'] = 0
        if settings_overrides:
            cfg.update(settings_overrides)
        server_kwargs.setdefault('keepalive_timeout', 0.5)
        server = self.module.SubscriptionServer(
            cfg,
            self.root,
            self.root,
            use_tls=use_tls,
            **server_kwargs,
        )
        worker = threading.Thread(
            target=server.serve_forever,
            kwargs={'poll_interval': 0.05},
            daemon=True,
        )
        worker.start()
        try:
            yield server
        finally:
            server.shutdown()
            server.server_close()
            worker.join(timeout=5)

    def test_no_import_time_side_effects(self):
        with patch.dict(os.environ, {'RACKNERD_SUB_CONFIG': str(self.root / 'missing-dir')}):
            mod = load_module('subscription_import_clean_test')
            self.assertTrue(hasattr(mod, 'SubscriptionServer'))

    def test_download_headers_and_no_api_credentials(self):
        with patch.object(self.module, 'urlopen', return_value=self.api_result()) as provider:
            with self.run_server(use_tls=False) as server:
                url = f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml'
                with urlopen(url, timeout=3) as response:
                    content = response.read()
                    self.assertEqual(
                        response.headers['Subscription-Userinfo'],
                        'upload=0; download=1200; total=10000',
                    )
                    self.assertIn('no-store', response.headers['Cache-Control'])
                    self.assertEqual(response.headers['Vary'], 'Accept-Encoding')
                    self.assertEqual(response.headers['Profile-Update-Interval'], '24')
                    self.assertIn(b'mixed-port: 7890', content)
                    self.assertNotIn(b'SECRET', content)
            request = provider.call_args.args[0]
            self.assertNotIn('SECRET', request.full_url)
            self.assertIn(b'action=info', request.data)

    def test_unknown_token_returns_404_close_without_querying_provider(self):
        with patch.object(self.module, 'urlopen') as provider, self.run_server(use_tls=False) as server:
            conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=3)
            try:
                conn.request('GET', '/sub/wrong-token-0123456789/clash.yaml')
                resp = conn.getresponse()
                resp.read()
                self.assertEqual(resp.status, 404)
                self.assertEqual(resp.getheader('Connection', '').lower(), 'close')
            finally:
                conn.close()
            provider.assert_not_called()

    def test_expiry_in_get_and_head(self):
        expiry = int(dt.datetime(2030, 1, 1, tzinfo=dt.timezone.utc).timestamp())
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=False, settings_overrides={'expires_at': expiry}) as server:
                base = f'http://127.0.0.1:{server.server_port}'
                for method in ['GET', 'HEAD']:
                    with self.subTest(method=method):
                        req = Request(f'{base}/sub/{TEST_TOKEN}/clash.yaml', method=method)
                        with urlopen(req, timeout=3) as response:
                            self.assertEqual(
                                response.headers['Subscription-Userinfo'],
                                f'upload=0; download=1200; total=10000; expire={expiry}',
                            )
                            body = response.read()
                            if method == 'HEAD':
                                self.assertEqual(body, b'')
                                self.assertGreater(int(response.headers['Content-Length']), 0)
                            else:
                                self.assertIn(b'mixed-port: 7890', body)

    def test_settings_validation_expiry_and_token(self):
        for value in [None, 1893456000, 0, -1, True, 1.5, '1893456000']:
            with self.subTest(expires_at=value):
                raw = dict(self.settings_data, expires_at=value)
                if value is None or (type(value) is int and value > 0):
                    validated = self.module.validate_settings(raw)
                    self.assertEqual(validated['expires_at'], value)
                else:
                    with self.assertRaisesRegex(ValueError, 'expires_at'):
                        self.module.validate_settings(raw)

        for bad_token in [
            '',
            'too-short',
            '<GENERATE_RANDOM_SUBSCRIPTION_TOKEN>',
            'valid-token-0123456789\r\n',
            'valid/token-0123456789',
            'valid token 0123456789',
        ]:
            with self.subTest(token=bad_token):
                with self.assertRaisesRegex(ValueError, 'token'):
                    self.module.validate_settings(dict(self.settings_data, token=bad_token))

    def test_provider_error_with_http_200_and_wrong_vps_rejected(self):
        cfg = self.module.load_settings(self.root)
        tracker = self.module.UsageTracker(cfg, self.root, backoff_base=0.01)
        with patch.object(self.module, 'urlopen', return_value=self.api_result(status='error')):
            with self.assertRaises(RuntimeError):
                tracker.get_sync()
            self.assertFalse((self.root / 'usage.json').exists())

        wrong_ip = str(ipaddress.IPv4Address(int(ipaddress.IPv4Address(self.server_ip)) ^ 1))
        with patch.object(self.module, 'urlopen', return_value=self.api_result(ipaddress=wrong_ip)):
            with self.assertRaises(RuntimeError):
                tracker.get_sync()

    def test_stale_cache_month_boundary_and_ntp_backward_jump(self):
        cfg = self.module.load_settings(self.root)
        tracker = self.module.UsageTracker(cfg, self.root, backoff_base=60.0)
        stale_record = {
            'total': 10000,
            'used': 1200,
            'remaining': 8800,
            'checked_at': int(time.time()) - 300,
            'month': self.module.month_key(),
        }
        tracker.set_cached_usage(stale_record, monotonic_age=300)
        with patch.object(self.module, 'urlopen', side_effect=TimeoutError):
            usage, state = tracker.get_for_request()
            self.assertEqual(state, 'stale')
            self.assertEqual(usage['used'], 1200)

            # Prior month must never be served
            tracker.set_cached_usage(dict(stale_record, month='2000-01'), monotonic_age=60)
            with self.assertRaises(RuntimeError):
                tracker.get_for_request()

            # Expired beyond 3600s must fail with RuntimeError
            tracker.set_cached_usage(stale_record, monotonic_age=3700)
            with self.assertRaises(RuntimeError):
                tracker.get_for_request()

        # Future wall-clock timestamp (backward NTP jump) forces refresh rather than infinite cache
        future_record = dict(stale_record, checked_at=int(time.time()) + 600)
        tracker2 = self.module.UsageTracker(cfg, self.root)
        tracker2.set_cached_usage(future_record, monotonic_age=None)
        with patch.object(self.module, 'urlopen', return_value=self.api_result(bw='20000,2400,17600,12')):
            usage, state = tracker2.get_for_request()
            self.assertEqual(state, 'live')
            self.assertEqual(usage['used'], 2400)

    def test_non_fatal_startup_and_swr_nonblocking_and_stampede_coalescing(self):
        # 1. Non-fatal startup + warm SWR returns immediately even when upstream hangs
        warm = {
            'total': 10000,
            'used': 2500,
            'remaining': 7500,
            'checked_at': int(time.time()) - 200,
            'month': self.module.month_key(),
        }
        (self.root / 'usage.json').write_text(json.dumps(warm), encoding='utf-8')
        slow_calls = []

        def slow_upstream(*_args, **_kwargs):
            slow_calls.append(1)
            time.sleep(0.4)
            return self.api_result(bw='10000,3000,7000,30')

        with patch.object(self.module, 'urlopen', side_effect=slow_upstream):
            with self.run_server(use_tls=False) as server:
                url = f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml'
                start = time.monotonic()
                results = []

                def fetch():
                    with urlopen(url, timeout=3) as resp:
                        results.append((resp.status, resp.headers['X-RackNerd-Usage-Source']))

                threads = [threading.Thread(target=fetch) for _ in range(8)]
                for t in threads:
                    t.start()
                for t in threads:
                    t.join(timeout=3)
                elapsed = time.monotonic() - start
                self.assertEqual(len(results), 8)
                self.assertTrue(all(code == 200 for code, _ in results))
                self.assertLess(elapsed, 0.35, 'SWR requests must not block on slow upstream')
                # Wait briefly for async single-flight refresh to finish before patching exits
                time.sleep(0.5)
                self.assertEqual(len(slow_calls), 1)

        # 2. Cold-start stampede coalesces N concurrent requests into 1 upstream call
        (self.root / 'usage.json').unlink()
        cold_calls = []

        def cold_upstream(*_args, **_kwargs):
            cold_calls.append(1)
            time.sleep(0.15)
            return self.api_result(bw='10000,4000,6000,40')

        cfg = self.module.load_settings(self.root)
        tracker = self.module.UsageTracker(cfg, self.root, backoff_base=60.0)
        with patch.object(self.module, 'urlopen', side_effect=cold_upstream):
            barrier = threading.Barrier(10)
            out = []

            def cold_fetch():
                barrier.wait()
                out.append(tracker.get_for_request())

            threads = [threading.Thread(target=cold_fetch) for _ in range(10)]
            for t in threads:
                t.start()
            for t in threads:
                t.join(timeout=3)
            self.assertEqual(len(out), 10)
            self.assertEqual(len(cold_calls), 1)

        # 3. Backoff suppresses hammering after failure
        fail_calls = []

        def failing_upstream(*_args, **_kwargs):
            fail_calls.append(1)
            raise TimeoutError('simulated timeout')

        tracker_fail = self.module.UsageTracker(cfg, self.root, backoff_base=30.0)
        tracker_fail.set_cached_usage(None)
        with patch.object(self.module, 'urlopen', side_effect=failing_upstream):
            with self.assertRaises(RuntimeError):
                tracker_fail.get_for_request()
            with self.assertRaises(RuntimeError):
                tracker_fail.get_for_request()
            self.assertEqual(len(fail_calls), 1)

    def test_corrupt_usage_json_recovery_and_concurrent_save_usage(self):
        for payload in ['{}', '[]', '{"checked_at": "bad"}', '{truncated']:
            with self.subTest(corrupt_payload=payload):
                (self.root / 'usage.json').write_text(payload, encoding='utf-8')
                cfg = self.module.load_settings(self.root)
                tracker = self.module.UsageTracker(cfg, self.root)
                with patch.object(self.module, 'urlopen', return_value=self.api_result()):
                    usage, state = tracker.get_for_request()
                    self.assertEqual(state, 'live')
                    self.assertEqual(usage['used'], 1200)

        # Concurrent save_usage across 12 threads must never race or leave temp files
        errors = []

        def writer(idx):
            try:
                for step in range(5):
                    self.module.save_usage(
                        self.root,
                        {
                            'total': 10000,
                            'used': idx * 100 + step,
                            'remaining': 5000,
                            'checked_at': int(time.time()),
                            'month': self.module.month_key(),
                        },
                    )
            except Exception as err:
                errors.append(err)

        threads = [threading.Thread(target=writer, args=(i,)) for i in range(12)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=5)
        self.assertEqual(errors, [])
        saved = json.loads((self.root / 'usage.json').read_text(encoding='utf-8'))
        self.assertIsNotNone(self.module.validate_usage_record(saved))
        self.assertEqual(list(self.root.glob('usage.*.tmp')), [])
        self.assertEqual(os.stat(self.root / 'usage.json').st_mode & 0o777, 0o600)

    def test_gzip_keepalive_and_load_shedding(self):
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=False, max_workers=4, keepalive_timeout=2.0) as server:
                conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=3)
                try:
                    path = f'/sub/{TEST_TOKEN}/clash.yaml'
                    conn.request('GET', path, headers={'Accept-Encoding': 'gzip, deflate'})
                    r1 = conn.getresponse()
                    raw_gz = r1.read()
                    self.assertEqual(r1.status, 200)
                    self.assertEqual(r1.getheader('Content-Encoding'), 'gzip')
                    self.assertEqual(r1.getheader('Vary'), 'Accept-Encoding')
                    self.assertEqual(r1.getheader('Connection', '').lower(), 'keep-alive')
                    self.assertIn(b'mixed-port: 7890', gzip.decompress(raw_gz))
                    first_sock = conn.sock

                    # Second request reuses exact same persistent TCP connection
                    conn.request('HEAD', path, headers={'Accept-Encoding': 'gzip'})
                    r2 = conn.getresponse()
                    self.assertEqual(r2.read(), b'')
                    self.assertEqual(r2.status, 200)
                    self.assertEqual(r2.getheader('Content-Encoding'), 'gzip')
                    self.assertEqual(int(r2.getheader('Content-Length')), len(raw_gz))
                    self.assertIs(conn.sock, first_sock)

                    # Simulate >50% active worker load -> server sheds keep-alive with Connection: close
                    with server._active_lock:
                        server._active_workers = 3
                    try:
                        conn.request('GET', path, headers={'Accept-Encoding': 'gzip;q=0'})
                        r3 = conn.getresponse()
                        body3 = r3.read()
                        self.assertEqual(r3.status, 200)
                        self.assertIsNone(r3.getheader('Content-Encoding'))
                        self.assertIn(b'mixed-port: 7890', body3)
                        self.assertEqual(r3.getheader('Connection', '').lower(), 'close')
                    finally:
                        with server._active_lock:
                            server._active_workers = 0
                finally:
                    conn.close()

    def test_profile_missing_503_and_last_known_good_fallback(self):
        profile = self.root / 'clash.yaml'
        profile.unlink()
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=False) as server:
                url = f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml'
                with self.assertRaises(HTTPError) as raised:
                    urlopen(url, timeout=3)
                self.assertEqual(raised.exception.code, 503)

                # Restore profile -> 200 OK and cached in memory
                profile.write_text('proxies: [v1]\n', encoding='utf-8')
                with urlopen(url, timeout=3) as resp:
                    self.assertEqual(resp.read(), b'proxies: [v1]\n')

                # Truncate to 0 bytes (simulating non-atomic edit) -> serves last-known-good v1
                profile.write_text('', encoding='utf-8')
                with urlopen(url, timeout=3) as resp:
                    self.assertEqual(resp.read(), b'proxies: [v1]\n')

                # Atomic update -> serves v2
                tmp = self.root / 'clash.yaml.tmp'
                tmp.write_text('proxies: [v2]\n', encoding='utf-8')
                os.replace(tmp, profile)
                with urlopen(url, timeout=3) as resp:
                    self.assertEqual(resp.read(), b'proxies: [v2]\n')

    def test_dual_stack_ipv4_and_ipv6_binding(self):
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=False, settings_overrides={'listen_host': '', 'port': 0}) as server:
                # IPv4 must always work
                with urlopen(f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml', timeout=3) as r4:
                    self.assertEqual(r4.status, 200)
                # When dual-stack IPv6 is active, ::1 must also connect on the exact same port
                if server._dual_stack:
                    with urlopen(f'http://[::1]:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml', timeout=3) as r6:
                        self.assertEqual(r6.status, 200)

    def test_ipv6_bind_eafnosupport_falls_back_to_ipv4_and_eaddrinuse_propagates(self):
        original_bind = self.module.SubscriptionServer.server_bind

        def fail_ipv6_bind(srv):
            if srv.address_family == socket.AF_INET6:
                raise OSError(errno.EAFNOSUPPORT, 'Address family not supported')
            return original_bind(srv)

        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with patch.object(self.module.SubscriptionServer, 'server_bind', fail_ipv6_bind):
                with self.run_server(use_tls=False, settings_overrides={'listen_host': '', 'port': 0}) as server:
                    self.assertFalse(server._dual_stack)
                    self.assertFalse(server.is_shutting_down)
                    self.assertEqual(server.address_family, socket.AF_INET)
                    with urlopen(f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml', timeout=3) as resp:
                        self.assertEqual(resp.status, 200)

        # Non-fallback OSError (e.g. EADDRINUSE) must propagate cleanly without AttributeError
        def fail_eaddrinuse(_srv):
            raise OSError(errno.EADDRINUSE, 'Address already in use')

        cfg = self.module.load_settings(self.root)
        cfg['listen_host'] = ''
        cfg['port'] = 0
        with patch.object(self.module.SubscriptionServer, 'server_bind', fail_eaddrinuse):
            with self.assertRaises(OSError) as raised:
                self.module.SubscriptionServer(cfg, self.root, self.root, use_tls=False)
            self.assertEqual(raised.exception.errno, errno.EADDRINUSE)

    def test_background_startup_non_fatal_when_upstream_fails_then_recovers(self):
        (self.root / 'usage.json').unlink(missing_ok=True)
        upstream_healthy = threading.Event()

        def flaky_upstream(*_args, **_kwargs):
            if not upstream_healthy.is_set():
                raise TimeoutError('provider down at boot')
            return self.api_result(bw='10000,3333,6667,33')

        cfg = self.module.load_settings(self.root)
        cfg['port'] = 0
        tracker = self.module.UsageTracker(cfg, self.root, backoff_base=0.1, backoff_max=0.2)
        with patch.object(self.module, 'urlopen', side_effect=flaky_upstream):
            with self.run_server(use_tls=False, usage_tracker=tracker) as server:
                server.usage_tracker.start_background()
                url = f'http://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml'
                with self.assertRaises(HTTPError) as raised:
                    urlopen(url, timeout=3)
                self.assertEqual(raised.exception.code, 503)

                upstream_healthy.set()
                deadline = time.monotonic() + 2.0
                while time.monotonic() < deadline:
                    try:
                        with urlopen(url, timeout=3) as resp:
                            if resp.status == 200:
                                self.assertIn('download=3333', resp.headers['Subscription-Userinfo'])
                                break
                    except HTTPError:
                        time.sleep(0.05)
                else:
                    self.fail('Server did not recover after upstream came back online')

    @unittest.skipUnless(shutil.which('openssl'), 'openssl CLI required for TLS tests')
    def test_tls_slowloris_does_not_block_valid_https_client(self):
        cert, key = generate_self_signed_cert(self.root, 'localhost', prefix='slowloris')
        overrides = {'certificate': str(cert), 'private_key': str(key)}
        client_ctx = ssl.create_default_context(cafile=str(cert))
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=True, settings_overrides=overrides, tls_handshake_timeout=1.5) as server:
                # Open two stalled TCP sockets sending zero ClientHello bytes (TLS Slowloris)
                stalled = [
                    socket.create_connection(('127.0.0.1', server.server_port), timeout=2),
                    socket.create_connection(('127.0.0.1', server.server_port), timeout=2),
                ]
                try:
                    start = time.monotonic()
                    url = f'https://127.0.0.1:{server.server_port}/sub/{TEST_TOKEN}/clash.yaml'
                    with urlopen(url, timeout=2, context=client_ctx) as response:
                        self.assertEqual(response.status, 200)
                        self.assertIn(b'mixed-port: 7890', response.read())
                    elapsed = time.monotonic() - start
                    self.assertLess(elapsed, 1.0, 'Slowloris peers must not block TLS accept loop')
                finally:
                    for sock in stalled:
                        sock.close()

    @unittest.skipUnless(shutil.which('openssl'), 'openssl CLI required for TLS tests')
    def test_sighup_cert_and_settings_hot_reload_and_deferred_corrupt_cert(self):
        cert_a, key_a = generate_self_signed_cert(self.root, 'cert-a.test', prefix='a')
        cert_b, key_b = generate_self_signed_cert(self.root, 'cert-b.test', prefix='b')
        active_cert = self.root / 'active.pem'
        active_key = self.root / 'active.key'
        shutil.copyfile(cert_a, active_cert)
        shutil.copyfile(key_a, active_key)

        settings_with_tls = dict(
            self.settings_data,
            certificate=str(active_cert),
            private_key=str(active_key),
        )
        (self.root / 'settings.json').write_text(json.dumps(settings_with_tls), encoding='utf-8')

        def fetch_cn_and_userinfo(port, ca_path):
            ctx = ssl.create_default_context(cafile=str(ca_path))
            ctx.check_hostname = False
            with socket.create_connection(('127.0.0.1', port), timeout=3) as raw:
                with ctx.wrap_socket(raw, server_hostname='localhost') as tls_sock:
                    peer = tls_sock.getpeercert()
                    cn = dict(item[0] for item in peer['subject'])['commonName']
            with urlopen(
                f'https://127.0.0.1:{port}/sub/{TEST_TOKEN}/clash.yaml',
                timeout=3,
                context=ctx,
            ) as resp:
                return cn, resp.headers['Subscription-Userinfo']

        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=True, cert_check_interval=300.0) as server:
                cn1, ui1 = fetch_cn_and_userinfo(server.server_port, cert_a)
                self.assertEqual(cn1, 'cert-a.test')
                self.assertNotIn('expire=', ui1)

                # Simulate mid-write corrupt cert -> reload must defer and retain cert A
                active_cert.write_text('not-a-valid-pem', encoding='utf-8')
                server.reload_config_and_tls()
                cn_still_a, _ = fetch_cn_and_userinfo(server.server_port, cert_a)
                self.assertEqual(cn_still_a, 'cert-a.test')

                # Atomically install cert B + update expires_at -> trigger SIGHUP-style reload
                shutil.copyfile(cert_b, active_cert)
                shutil.copyfile(key_b, active_key)
                expiry = int(dt.datetime(2031, 6, 1, tzinfo=dt.timezone.utc).timestamp())
                settings_with_tls['expires_at'] = expiry
                (self.root / 'settings.json').write_text(json.dumps(settings_with_tls), encoding='utf-8')
                server.request_reload()
                time.sleep(0.2)

                cn2, ui2 = fetch_cn_and_userinfo(server.server_port, cert_b)
                self.assertEqual(cn2, 'cert-b.test')
                self.assertIn(f'expire={expiry}', ui2)

                # Automatic mtime cert hot-reload (without SIGHUP)
                cert_c, key_c = generate_self_signed_cert(self.root, 'cert-c.test', prefix='c')
                server.cert_check_interval = 0.05
                shutil.copyfile(cert_c, active_cert)
                shutil.copyfile(key_c, active_key)
                time.sleep(0.2)
                cn3, _ = fetch_cn_and_userinfo(server.server_port, cert_c)
                self.assertEqual(cn3, 'cert-c.test')

    def test_sd_notify_and_usage_cli(self):
        sock_path = str(self.root / 'notify.sock')
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as receiver:
            receiver.bind(sock_path)
            receiver.settimeout(2.0)
            with patch.dict(os.environ, {'NOTIFY_SOCKET': sock_path}):
                self.assertTrue(self.module.sd_notify('READY=1'))
            self.assertEqual(receiver.recv(64), b'READY=1')

        buf = io.StringIO()
        with patch.object(self.module, 'urlopen', return_value=self.api_result()), contextlib.redirect_stdout(buf):
            rc = self.module.main(['--usage'])
        self.assertEqual(rc, 0)
        parsed = json.loads(buf.getvalue())
        self.assertEqual(parsed['used'], 1200)
        self.assertEqual(parsed['source'], 'live')
        self.assertTrue((self.root / 'usage.json').exists())

    def test_per_user_profiles_coexist_with_legacy_and_hot_reload(self):
        users_dir = self.root / 'users'
        users_dir.mkdir()
        (users_dir / 'alice.yaml').write_text('proxies:\n  - name: alice-hy2\n', encoding='utf-8')
        (users_dir / 'bob.yaml').write_text('proxies:\n  - name: bob-hy2\n', encoding='utf-8')
        alice_tok = 'alice-token-0123456789abcdef'
        bob_tok = 'bob-token-0123456789abcdef01'

        # Path traversal in relative profile path must be rejected
        with self.assertRaisesRegex(ValueError, 'traversal'):
            self.module.validate_settings(dict(
                self.settings_data,
                profiles={alice_tok: {'path': '../escape.yaml'}},
            ))

        # Profiles-only settings (without top-level token) must be accepted
        profiles_only = dict(self.settings_data)
        profiles_only.pop('token')
        profiles_only['profiles'] = {
            alice_tok: {'path': 'users/alice.yaml', 'filename': 'vps1-alice.yaml', 'title': 'VPS1-Alice'},
            bob_tok: 'users/bob.yaml',
        }
        validated = self.module.validate_settings(profiles_only)
        self.assertEqual(validated['profiles'][alice_tok]['filename'], 'vps1-alice.yaml')
        self.assertEqual(validated['profiles'][bob_tok]['path'], 'users/bob.yaml')

        # Coexistence of legacy token + per-user profiles
        combined = dict(
            self.settings_data,
            profiles={
                alice_tok: {'path': 'users/alice.yaml', 'filename': 'vps1-alice.yaml', 'title': 'VPS1-Alice'},
            },
        )
        (self.root / 'settings.json').write_text(json.dumps(combined), encoding='utf-8')

        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=False) as server:
                base = f'http://127.0.0.1:{server.server_port}'
                with urlopen(f'{base}/sub/{TEST_TOKEN}/clash.yaml', timeout=3) as r_leg:
                    self.assertIn(b'mixed-port: 7890', r_leg.read())
                    self.assertEqual(r_leg.headers['Profile-Title'], f'racknerd_{self.server_ip}')
                with urlopen(f'{base}/sub/{alice_tok}/clash.yaml', timeout=3) as r_alice:
                    self.assertIn(b'alice-hy2', r_alice.read())
                    self.assertEqual(r_alice.headers['Profile-Title'], 'VPS1-Alice')
                    self.assertEqual(r_alice.headers['Content-Disposition'], 'attachment; filename=vps1-alice.yaml')
                with urlopen(f'{base}/sub/{alice_tok}/vps1-alice.yaml', timeout=3) as r_alice_alt:
                    self.assertIn(b'alice-hy2', r_alice_alt.read())

                # Hot-reload adding bob_tok via SIGHUP path
                combined['profiles'][bob_tok] = 'users/bob.yaml'
                (self.root / 'settings.json').write_text(json.dumps(combined), encoding='utf-8')
                server.reload_config_and_tls()
                with urlopen(f'{base}/sub/{bob_tok}/clash.yaml', timeout=3) as r_bob:
                    self.assertIn(b'bob-hy2', r_bob.read())
                    self.assertEqual(r_bob.headers['Profile-Title'], f'racknerd_{self.server_ip}_bob')

    def test_utc_month_rollover_prevents_mislabeled_pre_reset_bytes(self):
        dec_ts = int(dt.datetime(2026, 12, 31, 23, 59, 50, tzinfo=dt.timezone.utc).timestamp())
        jan_pre_reset = int(dt.datetime(2027, 1, 1, 0, 2, 0, tzinfo=dt.timezone.utc).timestamp())
        jan_post_reset = int(dt.datetime(2027, 1, 1, 0, 5, 0, tzinfo=dt.timezone.utc).timestamp())
        clock_now = [dec_ts]

        cfg = self.module.load_settings(self.root)
        alerts = self.module.AlertManager(cfg, self.root, clock=lambda: clock_now[0])
        tracker = self.module.UsageTracker(
            cfg,
            self.root,
            alert_manager=alerts,
            clock=lambda: clock_now[0],
        )

        # 1. Dec 31 23:59:50 UTC: 90% used in 2026-12
        dec_bw = '10000000000,9000000000,1000000000,90'
        with patch.object(self.module, 'urlopen', return_value=self.api_result(bw=dec_bw)):
            usage_dec, src_dec = tracker.get_for_request()
        self.assertEqual(src_dec, 'live')
        self.assertEqual(usage_dec['month'], '2026-12')
        self.assertFalse(usage_dec.get('rollover_pending', False))

        # 2. Jan 1 00:02:00 UTC: provider has NOT reset counter yet (still 9.05 GB >= 9.00 GB)
        clock_now[0] = jan_pre_reset
        pre_reset_bw = '10000000000,9050000000,950000000,90'
        with patch.object(self.module, 'urlopen', return_value=self.api_result(bw=pre_reset_bw)):
            usage_roll, src_roll = tracker.get_for_request()
        self.assertEqual(src_roll, 'rollover-pending')
        self.assertEqual(usage_roll['month'], '2026-12')
        self.assertTrue(usage_roll.get('rollover_pending'))
        # Disk usage.json must NOT label pre-reset bytes as 2027-01
        disk_usage = json.loads((self.root / 'usage.json').read_text(encoding='utf-8'))
        self.assertEqual(disk_usage['month'], '2026-12')
        self.assertTrue(disk_usage.get('rollover_pending'))
        # Alerts state must NOT record a false 2027-01 quota alert
        alert_state = json.loads((self.root / 'alerts_state.json').read_text(encoding='utf-8'))
        self.assertFalse(any(k.startswith('quota:2027-01:') for k in alert_state['sent']))

        # 3. Jan 1 00:05:00 UTC: provider counter resets to 100 MB (< 9.05 GB) -> flips cleanly to 2027-01
        clock_now[0] = jan_post_reset
        post_reset_bw = '10000000000,100000000,9900000000,1'
        with patch.object(self.module, 'urlopen', return_value=self.api_result(bw=post_reset_bw)):
            usage_jan, src_jan = tracker.get_sync(cache_ttl=0)
        self.assertEqual(src_jan, 'live')
        self.assertEqual(usage_jan['month'], '2027-01')
        self.assertFalse(usage_jan.get('rollover_pending', False))
        self.assertEqual(usage_jan['used'], 100000000)

    def test_proactive_alerting_webhook_dedup_feishu_spike_cert_and_expiry(self):
        received = []

        class WebhookHandler(self.module.BaseHTTPRequestHandler):
            def log_message(self, fmt, *args):
                pass

            def do_POST(self):
                length = int(self.headers.get('Content-Length', '0'))
                body = json.loads(self.rfile.read(length).decode('utf-8'))
                received.append(body)
                self.send_response(200)
                self.send_header('Content-Length', '2')
                self.end_headers()
                self.wfile.write(b'ok')

        webhook_srv = self.module.HTTPServer(('127.0.0.1', 0), WebhookHandler)
        webhook_thread = threading.Thread(target=webhook_srv.serve_forever, daemon=True)
        webhook_thread.start()
        try:
            webhook_url = f'http://127.0.0.1:{webhook_srv.server_port}/hook'
            base_ts = int(dt.datetime(2026, 12, 29, 10, 0, 0, tzinfo=dt.timezone.utc).timestamp())
            gib = 1024 ** 3
            total_b = 1000 * gib

            # 1. When alert_webhook_url is unset: cleanly no-op with WARNING log & persist dedup
            cfg_noop = self.module.validate_settings(dict(
                self.settings_data,
                alert_webhook_url=None,
                expires_at=base_ts + 5 * 86400,
            ))
            mgr_noop = self.module.AlertManager(cfg_noop, self.root, clock=lambda: base_ts)
            with self.assertLogs(level='WARNING') as cm:
                fired1 = mgr_noop.evaluate(
                    usage={'total': total_b, 'used': 520 * gib, 'remaining': 480 * gib, 'checked_at': base_ts, 'month': '2026-12'},
                    now_ts=base_ts,
                )
            self.assertEqual(len(fired1), 2)  # quota 50% + vps_expiry (5d <= 14d)
            self.assertTrue(any('alert_webhook_url unset' in line for line in cm.output))
            self.assertEqual(received, [])
            self.assertEqual(os.stat(self.root / 'alerts_state.json').st_mode & 0o777, 0o600)

            # Second identical evaluation must be deduplicated (0 alerts)
            fired2 = mgr_noop.evaluate(
                usage={'total': total_b, 'used': 530 * gib, 'remaining': 470 * gib, 'checked_at': base_ts + 300, 'month': '2026-12'},
                now_ts=base_ts + 300,
            )
            self.assertEqual(fired2, [])

            # 2. Generic JSON webhook: spike (+120 GiB within 24h) + quota jump to 82% (single highest alert 80%)
            cert_path, key_path = generate_self_signed_cert(self.root, 'expiring.test', prefix='exp')
            cfg_hook = self.module.validate_settings(dict(
                self.settings_data,
                certificate=str(cert_path),
                private_key=str(key_path),
                alert_webhook_url=webhook_url,
                alert_webhook_format='generic',
                alert_daily_gib=100,
                alert_cert_days=14,
            ))
            mgr_hook = self.module.AlertManager(cfg_hook, self.root, clock=lambda: base_ts + 600)
            fired3 = mgr_hook.evaluate(
                usage={'total': total_b, 'used': 820 * gib, 'remaining': 180 * gib, 'checked_at': base_ts + 600, 'month': '2026-12'},
                now_ts=base_ts + 600,
            )
            events = {a['event'] for a in fired3}
            self.assertIn('quota_threshold', events)
            self.assertIn('daily_spike', events)
            self.assertIn('cert_expiry', events)  # self-signed cert is 2 days <= 14 days
            quota_alert = next(a for a in fired3 if a['event'] == 'quota_threshold')
            self.assertEqual(quota_alert['details']['threshold_pct'], 80)
            self.assertEqual(len(received), 3)

            # Reloading AlertManager from disk preserves dedup state
            mgr_reloaded = self.module.AlertManager(cfg_hook, self.root, clock=lambda: base_ts + 900)
            fired4 = mgr_reloaded.evaluate(
                usage={'total': total_b, 'used': 830 * gib, 'remaining': 170 * gib, 'checked_at': base_ts + 900, 'month': '2026-12'},
                now_ts=base_ts + 900,
            )
            self.assertEqual(fired4, [])

            # 3. Feishu format sends msg_type=text on next threshold (90%)
            cfg_feishu = self.module.validate_settings(dict(
                cfg_hook,
                alert_webhook_format='feishu',
            ))
            mgr_feishu = self.module.AlertManager(cfg_feishu, self.root, clock=lambda: base_ts + 1200)
            fired5 = mgr_feishu.evaluate(
                usage={'total': total_b, 'used': 910 * gib, 'remaining': 90 * gib, 'checked_at': base_ts + 1200, 'month': '2026-12'},
                now_ts=base_ts + 1200,
            )
            self.assertEqual([a['event'] for a in fired5], ['quota_threshold'])
            feishu_msg = received[-1]
            self.assertEqual(feishu_msg['msg_type'], 'text')
            self.assertIn('90%', feishu_msg['content']['text'])
        finally:
            webhook_srv.shutdown()
            webhook_srv.server_close()
            webhook_thread.join(timeout=3)

    @unittest.skipUnless(shutil.which('openssl'), 'openssl CLI required for TLS tests')
    def test_sni_certificates_multi_domain_selection_and_reload(self):
        cert_def, key_def = generate_self_signed_cert(self.root, 'default.test', prefix='def')
        cert_sni, key_sni = generate_self_signed_cert(self.root, 'alt.example.test', prefix='sni')
        sni_overrides = {
            'certificate': str(cert_def),
            'private_key': str(key_def),
            'sni_certificates': {
                'Alt.Example.Test': {
                    'certificate': str(cert_sni),
                    'private_key': str(key_sni),
                },
            },
        }
        with patch.object(self.module, 'urlopen', return_value=self.api_result()):
            with self.run_server(use_tls=True, settings_overrides=sni_overrides) as server:
                def get_peer_cn(sni_name, ca_path):
                    ctx = ssl.create_default_context(cafile=str(ca_path))
                    ctx.check_hostname = False
                    with socket.create_connection(('127.0.0.1', server.server_port), timeout=3) as raw:
                        with ctx.wrap_socket(raw, server_hostname=sni_name) as tls_sock:
                            peer = tls_sock.getpeercert()
                            return dict(item[0] for item in peer['subject'])['commonName']

                self.assertEqual(get_peer_cn('unknown.test', cert_def), 'default.test')
                self.assertEqual(get_peer_cn('alt.example.test', cert_sni), 'alt.example.test')


if __name__ == '__main__':
    unittest.main()
