import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

spec = importlib.util.spec_from_file_location('cf_push', Path(__file__).resolve().parents[1] / 'deploy/cf-push.py')
push = importlib.util.module_from_spec(spec)
spec.loader.exec_module(push)


class PublishTests(unittest.TestCase):
    def test_origin_uses_generated_loopback_port(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'config').mkdir()
            (root / 'config/deployment.json').write_text(json.dumps({'port': 18420}))
            response = MagicMock()
            response.__enter__.return_value.read.return_value = b'public snapshot'
            response.__enter__.return_value.headers = {'content-type': 'application/json'}
            with patch.object(push, 'ROOT', root), patch.object(push, 'urlopen', return_value=response) as request:
                body, headers = push.read_origin('/api/public/stats')
            request.assert_called_once_with('http://127.0.0.1:18420/api/public/stats', timeout=25)
            self.assertEqual(body, b'public snapshot')
            self.assertEqual(headers['content-type'], 'application/json')

    def test_repeated_push_updates_only_snapshot_and_keeps_failed_state(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            origin = lambda route: (b'{"users":[]}' if route in push.PUBLIC_APIS else b'public website', {'content-type': 'text/plain'})
            with patch.object(push, 'ROOT', root), patch.object(push, 'read_origin', origin), patch.dict(push.os.environ, {'CF_KV_NAMESPACE_ID': 'isolated-namespace'}), patch.object(push, 'put') as put:
                push.main()
                self.assertEqual(put.call_count, 9)
                first_state = (root / 'data/cf-push-state.json').read_bytes()
                put.reset_mock()
                push.main()
                self.assertEqual([call.args[0] for call in put.call_args_list], ['snapshot'])
                snapshot = json.loads(put.call_args.args[1])
                self.assertEqual(set(snapshot['responses']), set(push.PUBLIC_APIS))
                saved = (root / 'data/cf-push-state.json').read_bytes()
                put.side_effect = RuntimeError('network failure')
                with self.assertRaises(RuntimeError):
                    push.main()
                self.assertEqual((root / 'data/cf-push-state.json').read_bytes(), saved)
                self.assertIn(b'isolated-namespace', first_state)

    def test_private_fields_abort_before_any_cloudflare_write(self):
        with patch.object(push, 'read_origin', return_value=(b'{"users":[{"token":"private"}]}', {})), patch.object(push, 'put') as put:
            with self.assertRaisesRegex(ValueError, 'Private field'):
                push.main()
            put.assert_not_called()
        with self.assertRaisesRegex(ValueError, 'credential'):
            push.assert_public({'name': 'th_' + 'x' * 43})
        with self.assertRaisesRegex(ValueError, 'Private field'):
            push.assert_public({'accounts': [{'hint': 'al***th@example.com'}]})
        with self.assertRaisesRegex(ValueError, 'Private field'):
            push.assert_public({'accounts': [{'email': 'al***th@example.com'}]})
        with self.assertRaisesRegex(ValueError, 'Email address'):
            push.assert_public({'alias': 'leak@gmail.com'})

    def test_masked_email_aliases_pass_while_raw_and_weak_masks_are_blocked(self):
        # Strictly masked full-domain email labels and legacy transition labels pass in public aliases
        for safe_alias in [
            'al***th@example.com',
            'ab***e@example.com',
            'ab***@example.com',
            'j***n@example.com',
            'a***@example.com',
            '***@example.com',
            '共享账号 al***th@example.com',
            'a***b@g***',
        ]:
            push.assert_public({'accounts': [{'id': 'agy_a1b2c3d4e5f6', 'alias': safe_alias}]})

        # Any unmasked or under-masked email address is still hard-blocked
        for unsafe_value in [
            'alice@example.com',
            'john.doe@example.com',
            'foo@bar.co',
            'ali***ce@example.com',
            'al***ice@example.com',
            'a*e@example.com',
            'al***th@example.com and leak@example.com',
            '***alice@example.com',
        ]:
            with self.assertRaisesRegex(ValueError, 'Email address', msg=unsafe_value):
                push.assert_public({'alias': unsafe_value})

        # Private keys remain strictly blocked even with safely masked values
        for private_obj in [
            {'hint': 'al***th@example.com'},
            {'email': 'al***th@example.com'},
            {'token': 'safe-looking'},
            {'hostname': 'workstation-1'},
        ]:
            with self.assertRaisesRegex(ValueError, 'Private field'):
                push.assert_public(private_obj)

        # Credentials remain hard-blocked
        with self.assertRaisesRegex(ValueError, 'credential'):
            push.assert_public({'alias': 'th_' + 'A' * 40})

    def test_quota_windows_snapshot_passes_public_guard_and_rejects_leaks(self):
        snapshot = {
            'schemaVersion': 2,
            'generatedAt': '2026-12-11T15:00:00.000Z',
            'timeZone': 'Asia/Shanghai',
            'users': [],
            'accounts': [
                {'id': 'agy_a1b2c3d4e5f6', 'alias': '共享账号 Alpha', 'provider': 'antigravity', 'plan': 'Google AI Ultra'},
                {'id': 'agy_223344556677', 'alias': 'al***th@example.com', 'provider': 'antigravity', 'plan': ''},
                {'id': 'codex_112233445566', 'alias': 'j***n@example.com', 'provider': 'codex', 'plan': 'Pro'},
                {'id': 'codex_6677889900aa', 'alias': 'Codex 账号 #1', 'provider': 'codex', 'plan': 'Pro Lite'},
            ],
            'groups': [],
            'history': {},
            'quotaWindows': {
                'v': 1,
                'accounts': [
                    {'id': 'agy_a1b2c3d4e5f6', 'alias': '共享账号 Alpha', 'provider': 'antigravity', 'plan': 'Google AI Ultra'},
                    {'id': 'agy_223344556677', 'alias': 'al***th@example.com', 'provider': 'antigravity', 'plan': 'Google AI Ultra'},
                    {'id': 'codex_112233445566', 'alias': 'j***n@example.com', 'provider': 'codex', 'plan': 'Pro'},
                    {'id': 'codex_6677889900aa', 'alias': 'Codex 账号 #1', 'provider': 'codex', 'plan': 'Plus'},
                ],
                'series': [
                    {
                        'pr': 'antigravity',
                        'a': 'agy_a1b2c3d4e5f6',
                        'pl': 'gemini',
                        'lb': 'Gemini',
                        'k': '5h',
                        'wm': 300,
                        'plan': 'Google AI Ultra',
                        'w': [
                            {
                                's': 1765448508,
                                'r': 1765466508,
                                'u': 840,
                                'o': 1765460000,
                                'src': 'oauth',
                                'p': [15, 125, 75, 372, 191, 840],
                                't': 159300000,
                                'c': 68.42,
                                'm': {'user-a': [120000000, 51.2], 'user-b': [39300000, 17.22]},
                            }
                        ],
                    },
                    {
                        'pr': 'codex',
                        'a': 'codex_112233445566',
                        'pl': 'codex',
                        'lb': 'Codex',
                        'k': '7d',
                        'wm': 10080,
                        'plan': 'Pro',
                        'w': [
                            {
                                's': 1764860000,
                                'r': 1765464800,
                                'u': 760,
                                'o': 1765460000,
                                'src': 'codex_jsonl',
                                'p': [60, 120, 2880, 540, 8640, 760],
                                't': 85000000,
                                'c': 31.5,
                                'm': {'user-a': [85000000, 31.5]},
                            }
                        ],
                    },
                ],
            },
        }
        push.assert_public(snapshot)
        push.assert_public({
            'accounts': [
                {'id': 'agy_a1b2c3d4e5f6', 'alias': 'ag***01@example.com', 'provider': 'antigravity', 'plan': 'Google AI Ultra'},
                {'id': 'codex_112233445566', 'alias': 'cx***01@example.com', 'provider': 'codex', 'plan': 'Pro'},
                {'id': 'codex_6677889900aa', 'alias': 'Codex 账号 #1', 'provider': 'codex', 'plan': 'Free'},
            ],
            'scope': {
                'kind': 'account',
                'id': 'codex_112233445566',
                'name': 'cx***01@example.com',
                'mode': 'accounts',
                'accounts': ['codex_112233445566'],
                'provider': 'codex',
                'plan': 'Pro',
                'clients': ['codex'],
            },
        })
        with self.assertRaisesRegex(ValueError, 'Private field'):
            push.assert_public({'quotaWindows': {'accounts': [{'id': 'codex_112233445566', 'hint': 'al***th@example.com'}]}})
        with self.assertRaisesRegex(ValueError, 'Email address'):
            push.assert_public({'quotaWindows': {'accounts': [{'id': 'codex_112233445566', 'alias': 'raw@example.com'}]}})
        with self.assertRaisesRegex(ValueError, 'Email address'):
            push.assert_public({'accounts': [{'id': 'codex_112233445566', 'alias': 'Codex 账号 #1', 'provider': 'codex', 'plan': 'leak@example.com'}]})

    def test_uses_origin_etag_and_reads_deployment_once(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'config').mkdir()
            (root / 'config/deployment.json').write_text(json.dumps({'port': 18421}))

            def fake_urlopen(url, timeout=25):
                resp = MagicMock()
                if url.endswith('/api/public/stats'):
                    resp.__enter__.return_value.read.return_value = b'{"generatedAt":"2026-12-11T00:00:00Z","users":[]}'
                    resp.__enter__.return_value.headers = {'content-type': 'application/json', 'etag': 'W/"stableorigin1234567890ab"'}
                elif '/api/' in url:
                    resp.__enter__.return_value.read.return_value = b'{"ok":true}'
                    resp.__enter__.return_value.headers = {'content-type': 'application/json'}
                else:
                    resp.__enter__.return_value.read.return_value = b'asset-bytes'
                    resp.__enter__.return_value.headers = {'content-type': 'text/plain'}
                return resp

            original_read_text = Path.read_text
            deploy_reads = []

            def tracking_read_text(path_obj, *args, **kwargs):
                if path_obj.name == 'deployment.json':
                    deploy_reads.append(path_obj)
                return original_read_text(path_obj, *args, **kwargs)

            with patch.object(push, 'ROOT', root), \
                 patch.object(push, 'urlopen', side_effect=fake_urlopen), \
                 patch.object(Path, 'read_text', tracking_read_text), \
                 patch.dict(push.os.environ, {'CF_KV_NAMESPACE_ID': 'ns-etag'}), \
                 patch.object(push, 'put') as put:
                push.main()

            self.assertEqual(len(deploy_reads), 1)
            snapshot_call = [call for call in put.call_args_list if call.args[0] == 'snapshot'][0]
            snapshot = json.loads(snapshot_call.args[1])
            self.assertEqual(snapshot['responses']['/api/public/stats']['etag'], '"stableorigin1234567890ab"')
            self.assertEqual(
                snapshot['responses']['/api/health']['etag'],
                '"' + push.digest(b'{"ok":true}')[:32] + '"'
            )


if __name__ == '__main__':
    unittest.main()
