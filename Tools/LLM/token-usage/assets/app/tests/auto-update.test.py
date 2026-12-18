import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

APP_ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('auto_update', APP_ROOT / 'deploy/auto-update.py')
auto_update = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(auto_update)

BASE_CLIENT_FILES = {
    'run.cjs': b"'use strict';\nmodule.exports = { version: 1 };\n",
    'agy-accounts.cjs': b"'use strict';\nmodule.exports = { mask: (s) => s };\n",
    'agy-accounts.test.cjs': (
        b"'use strict';\n"
        b"const test = require('node:test');\n"
        b"const assert = require('node:assert/strict');\n"
        b"const agy = require('./agy-accounts.cjs');\n"
        b"test('basic agy fixture', () => { assert.equal(agy.mask('ok'), 'ok'); });\n"
    ),
}


def _copy_app_tree(src_root: Path, dst_root: Path) -> None:
    for rel_dir in ('src', 'public', 'tests', 'deploy'):
        src_dir = src_root / rel_dir
        if not src_dir.is_dir():
            continue
        for file_path in sorted(src_dir.rglob('*')):
            if not file_path.is_file() or file_path.is_symlink():
                continue
            rel = file_path.relative_to(src_root).as_posix()
            if auto_update.is_ignored_rel_path(rel) or auto_update.is_preserved_app_path(rel):
                continue
            target = dst_root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file_path, target)
    for root_file in ('package.json', '.gitignore'):
        fp = src_root / root_file
        if fp.is_file():
            shutil.copyfile(fp, dst_root / root_file)


def _populate_vendor(dst_root: Path) -> None:
    vendor_src = APP_ROOT / 'vendor'
    if vendor_src.is_dir():
        shutil.copytree(vendor_src, dst_root / 'vendor')
        return
    bundle = APP_ROOT.parent / 'upstream.tar.xz'
    versions = json.loads((APP_ROOT.parent / 'versions.json').read_text(encoding='utf-8'))
    auto_update.unpack_upstream_bundle(bundle, versions, dst_root)


def _make_live_and_source(base_dir: Path, client_files=None):
    client_files = dict(client_files or BASE_CLIENT_FILES)
    live_root = base_dir / 'live'
    source_root = base_dir / 'source'
    source_assets = source_root / 'assets'

    _copy_app_tree(APP_ROOT, live_root)
    _populate_vendor(live_root)

    # Restore template placeholder in source cf-worker.mjs (simulating raw git repo)
    _copy_app_tree(APP_ROOT, source_assets / 'app')
    worker_src = source_assets / 'app/deploy/cf-worker.mjs'
    raw_worker = worker_src.read_text(encoding='utf-8')
    import re as _re
    template_worker = _re.sub(
        r"const HUB_HOSTNAME = [^;]+;",
        "const HUB_HOSTNAME = 'usage.example.com';",
        raw_worker,
        count=1
    )
    worker_src.write_text(template_worker, encoding='utf-8')

    # Live deployment config & substituted cf-worker.mjs (identical to manage.py server)
    (live_root / 'config').mkdir(parents=True, exist_ok=True)
    (live_root / 'data').mkdir(parents=True, exist_ok=True)
    (live_root / 'deploy/tls').mkdir(parents=True, exist_ok=True)
    (live_root / 'deploy/acme').mkdir(parents=True, exist_ok=True)
    deployment = {'publicUrl': 'https://hub.example.test', 'timeZone': 'Asia/Shanghai', 'port': 17320}
    (live_root / 'config/deployment.json').write_text(json.dumps(deployment, indent=2) + '\n', encoding='utf-8')
    (live_root / 'deploy/cf-worker.mjs').write_text(
        template_worker.replace("'usage.example.com'", json.dumps('hub.example.test')),
        encoding='utf-8'
    )

    # Sentinel preserved files that must never be overwritten or deleted
    (live_root / 'config/users.json').write_text('{"users":[{"id":"sentinel"}]}\n', encoding='utf-8')
    (live_root / 'data/history.sqlite').write_bytes(b'sentinel-sqlite-bytes')
    (live_root / 'deploy/tls/key.pem').write_text('sentinel-tls-key\n', encoding='utf-8')
    (live_root / 'deploy/token-usage.service').write_text('[Unit]\nDescription=sentinel\n', encoding='utf-8')
    (live_root / 'deploy/operations.md').write_text('# Instance Operations Sentinel\n', encoding='utf-8')

    # Client files in source + initial live client-release
    (source_assets / 'client').mkdir(parents=True, exist_ok=True)
    for name, data in client_files.items():
        (source_assets / 'client' / name).write_bytes(data)
    (source_assets / 'versions.json').write_text(json.dumps({'node': '22.22.2'}) + '\n', encoding='utf-8')

    init_manifest = auto_update.build_client_manifest(client_files, commit='1111111111111111111111111111111111111111')
    auto_update.write_client_release_atomic(live_root / 'client-release', client_files, init_manifest)

    return live_root, source_root, init_manifest


class AutoUpdateTests(unittest.TestCase):
    def test_canonical_version_hash_determinism_and_js_parity(self):
        # Verify strict ASCII lexicographical sorting: '0-first.cjs' < 'a-file.cjs' < 'a.file.cjs' < 'agy-accounts.cjs' < 'run.cjs'
        files = {
            'run.cjs': b'run-bytes\n',
            'a.file.cjs': b'dot-bytes\n',
            'a-file.cjs': b'dash-bytes\n',
            '0-first.cjs': b'zero-bytes\n',
            'agy-accounts.cjs': b'agy-bytes\n',
        }
        hashes = {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}
        expected_order = ['0-first.cjs', 'a-file.cjs', 'a.file.cjs', 'agy-accounts.cjs', 'run.cjs']
        self.assertEqual(sorted(hashes.keys()), expected_order)
        expected_input = ''.join(f'{name}:{hashes[name]}\n' for name in expected_order).encode('utf-8')
        expected_version = hashlib.sha256(expected_input).hexdigest()[:16]

        actual_version = auto_update.compute_canonical_client_version(hashes)
        self.assertEqual(actual_version, expected_version)
        self.assertRegex(actual_version, r'^[0-9a-f]{16}$')

        # Cross-check exact byte-for-byte parity with Node server.js computeCanonicalClientVersion
        node_bin = shutil.which('node')
        self.assertIsNotNone(node_bin)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            _copy_app_tree(APP_ROOT, tmp_root)
            _populate_vendor(tmp_root)
            js_code = (
                "const { computeCanonicalClientVersion } = require('./src/server'); "
                f"process.stdout.write(computeCanonicalClientVersion({json.dumps(hashes)}));"
            )
            res = subprocess.run([node_bin, '-e', js_code], cwd=tmp_root, capture_output=True, text=True, check=True)
            self.assertEqual(res.stdout, actual_version)

        # Validation accepts good release and rejects tampered hash
        with tempfile.TemporaryDirectory() as tmp:
            rel_dir = Path(tmp) / 'client-release'
            manifest = auto_update.build_client_manifest(files, commit='abcdef0123456789')
            self.assertEqual(manifest['version'], actual_version)
            auto_update.write_client_release_atomic(rel_dir, files, manifest)
            self.assertIsNotNone(auto_update.validate_client_release_dir(rel_dir))
            (rel_dir / 'run.cjs').write_bytes(b'tampered')
            self.assertIsNone(auto_update.validate_client_release_dir(rel_dir))

    def test_304_not_modified_noop(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root = Path(tmp)
            auto_update.write_state(live_root, {
                'etag': '"github-etag-1"',
                'lastAppliedSha': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                'lastFailedSha': None,
                'lastCheckedAt': '2026-12-11T00:00:00Z'
            })

            seen_requests = []

            def fake_urlopen(req, timeout=15):
                seen_requests.append((req.full_url, dict(req.header_items()), timeout))
                raise HTTPError(req.full_url, 304, 'Not Modified', {'ETag': '"github-etag-1"'}, io.BytesIO(b''))

            with patch.object(auto_update, 'urlopen', side_effect=fake_urlopen), \
                 patch.object(auto_update, 'fetch_assets') as mock_fetch, \
                 patch.object(auto_update, 'restart_service') as mock_restart:
                rc = auto_update.main(['--root', str(live_root)])

            self.assertEqual(rc, 0)
            mock_fetch.assert_not_called()
            mock_restart.assert_not_called()
            self.assertEqual(len(seen_requests), 1)
            url, headers, timeout = seen_requests[0]
            self.assertEqual(
                url,
                'https://api.github.com/repos/wty-yy/skills/commits?path=Tools%2FLLM%2Ftoken-usage%2Fassets&sha=master&per_page=1'
            )
            self.assertEqual(headers.get('If-none-match'), '"github-etag-1"')
            self.assertEqual(headers.get('User-agent'), 'token-usage-auto-updater')
            self.assertEqual(timeout, 15)
            state = auto_update.read_state(live_root)
            self.assertEqual(state['etag'], '"github-etag-1"')
            self.assertNotEqual(state['lastCheckedAt'], '2026-12-11T00:00:00Z')

    def test_last_failed_sha_skipped_unless_forced(self):
        failed_sha = 'deadbeef0123456789abcdef0123456789abcdef'
        with tempfile.TemporaryDirectory() as tmp:
            live_root = Path(tmp)
            auto_update.write_state(live_root, {
                'etag': '"e1"',
                'lastAppliedSha': '1111111111111111111111111111111111111111',
                'lastFailedSha': failed_sha,
                'lastCheckedAt': '2026-12-11T00:00:00Z'
            })
            remote_res = {'status': 200, 'etag': '"e2"', 'sha': failed_sha}
            with patch.object(auto_update, 'check_remote_commit', return_value=remote_res), \
                 patch.object(auto_update, 'fetch_assets') as mock_fetch, \
                 patch.object(auto_update, 'restart_service') as mock_restart:
                rc = auto_update.main(['--root', str(live_root)])

            self.assertEqual(rc, 0)
            mock_fetch.assert_not_called()
            mock_restart.assert_not_called()
            self.assertEqual(auto_update.read_state(live_root)['etag'], '"e2"')

            # With --force, skips the lastFailedSha short-circuit and attempts fetch
            with patch.object(auto_update, 'check_remote_commit', return_value=remote_res) as mock_check, \
                 patch.object(auto_update, 'fetch_assets', side_effect=auto_update.FetchError('forced-fetch')) as mock_fetch:
                rc_forced = auto_update.main(['--root', str(live_root), '--force'])
            self.assertEqual(rc_forced, 1)
            mock_check.assert_called_once()
            self.assertIsNone(mock_check.call_args.kwargs.get('etag'))
            mock_fetch.assert_called_once()

    def test_client_only_update_applies_without_hub_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root, source_root, init_manifest = _make_live_and_source(Path(tmp))
            new_run = b"'use strict';\n// client-only bump\nmodule.exports = { version: 2 };\n"
            new_extra = b"'use strict';\nmodule.exports = { helper: true };\n"
            (source_root / 'assets/client/run.cjs').write_bytes(new_run)
            (source_root / 'assets/client/extra.cjs').write_bytes(new_extra)

            new_sha = '2222222222222222222222222222222222222222'
            with patch.object(auto_update, 'restart_service') as mock_restart, \
                 patch.object(auto_update, 'wait_for_health') as mock_health, \
                 patch.object(auto_update, 'trigger_cf_push') as mock_push, \
                 patch.object(auto_update, 'run_verify_script') as mock_verify:
                rc = auto_update.main([
                    '--source-dir', str(source_root),
                    '--commit', new_sha,
                    '--root', str(live_root)
                ])

            self.assertEqual(rc, 0)
            mock_restart.assert_not_called()
            mock_health.assert_not_called()
            mock_push.assert_not_called()
            mock_verify.assert_not_called()

            updated = auto_update.validate_client_release_dir(live_root / 'client-release')
            self.assertIsNotNone(updated)
            self.assertNotEqual(updated['version'], init_manifest['version'])
            self.assertEqual(updated['commit'], new_sha)
            self.assertEqual((live_root / 'client-release/run.cjs').read_bytes(), new_run)
            self.assertEqual((live_root / 'client-release/extra.cjs').read_bytes(), new_extra)
            self.assertEqual(stat.S_IMODE((live_root / 'client-release/manifest.json').stat().st_mode), 0o644)
            self.assertEqual(auto_update.read_state(live_root)['lastAppliedSha'], new_sha)

            # Preserved files remain untouched
            self.assertEqual((live_root / 'config/users.json').read_text(encoding='utf-8'), '{"users":[{"id":"sentinel"}]}\n')
            self.assertEqual((live_root / 'data/history.sqlite').read_bytes(), b'sentinel-sqlite-bytes')
            self.assertEqual((live_root / 'deploy/tls/key.pem').read_text(encoding='utf-8'), 'sentinel-tls-key\n')
            self.assertEqual((live_root / 'deploy/token-usage.service').read_text(encoding='utf-8'), '[Unit]\nDescription=sentinel\n')
            self.assertEqual((live_root / 'deploy/operations.md').read_text(encoding='utf-8'), '# Instance Operations Sentinel\n')

    def test_verification_failure_blocks_apply_and_records_last_failed_sha(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root, source_root, init_manifest = _make_live_and_source(Path(tmp))
            orig_server_bytes = (live_root / 'src/server.js').read_bytes()

            # Break staged server.js so server tests fail in staging
            (source_root / 'assets/app/src/server.js').write_text('syntax error {{{{', encoding='utf-8')
            bad_sha = '3333333333333333333333333333333333333333'

            with patch.object(auto_update, 'restart_service') as mock_restart:
                rc = auto_update.main([
                    '--source-dir', str(source_root),
                    '--commit', bad_sha,
                    '--root', str(live_root)
                ])

            self.assertEqual(rc, 1)
            mock_restart.assert_not_called()
            self.assertEqual((live_root / 'src/server.js').read_bytes(), orig_server_bytes)
            self.assertEqual(
                auto_update.validate_client_release_dir(live_root / 'client-release')['version'],
                init_manifest['version']
            )
            state = auto_update.read_state(live_root)
            self.assertEqual(state['lastFailedSha'], bad_sha)
            self.assertIsNone(state['lastAppliedSha'])

            # Subsequent run with same failing SHA exits 0 immediately without re-testing
            with patch.object(auto_update, 'run_verification_gate') as mock_gate:
                rc_skip = auto_update.main([
                    '--source-dir', str(source_root),
                    '--commit', bad_sha,
                    '--root', str(live_root)
                ])
            self.assertEqual(rc_skip, 0)
            mock_gate.assert_not_called()

    def test_post_restart_verify_failure_triggers_automatic_rollback(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root, source_root, init_manifest = _make_live_and_source(Path(tmp))
            orig_server_bytes = (live_root / 'src/server.js').read_bytes()
            orig_verify_bytes = (live_root / 'deploy/verify.js').read_bytes()
            orig_run_bytes = (live_root / 'client-release/run.cjs').read_bytes()

            # Stage valid app + client changes (passes all staging tests) PLUS failing live verify.js
            (source_root / 'assets/app/src/server.js').write_bytes(orig_server_bytes + b'\n// staged-update-marker\n')
            (source_root / 'assets/app/src/newly-added-module.js').write_text("'use strict';\nmodule.exports = 42;\n", encoding='utf-8')
            (source_root / 'assets/app/deploy/verify.js').write_text(
                "'use strict';\nconsole.error('simulated post-restart verify failure');\nprocess.exit(1);\n",
                encoding='utf-8'
            )
            (source_root / 'assets/client/run.cjs').write_bytes(b"'use strict';\nmodule.exports = { version: 99 };\n")

            bad_live_sha = '4444444444444444444444444444444444444444'
            with patch.object(auto_update, 'restart_service') as mock_restart, \
                 patch.object(auto_update, 'wait_for_health') as mock_health, \
                 patch.object(auto_update, 'trigger_cf_push') as mock_push:
                rc = auto_update.main([
                    '--source-dir', str(source_root),
                    '--commit', bad_live_sha,
                    '--root', str(live_root),
                    '--service', 'token-usage'
                ])

            self.assertEqual(rc, 1)
            # Restarted once for new code, then restarted a second time after rollback!
            self.assertEqual(mock_restart.call_count, 2)
            mock_health.assert_called()
            mock_push.assert_called_once_with('token-usage')

            # Previous code & client-release restored byte-for-byte; newly added file deleted!
            self.assertEqual((live_root / 'src/server.js').read_bytes(), orig_server_bytes)
            self.assertEqual((live_root / 'deploy/verify.js').read_bytes(), orig_verify_bytes)
            self.assertFalse((live_root / 'src/newly-added-module.js').exists())
            self.assertEqual((live_root / 'client-release/run.cjs').read_bytes(), orig_run_bytes)
            self.assertEqual(
                auto_update.validate_client_release_dir(live_root / 'client-release')['version'],
                init_manifest['version']
            )
            # Preserved files still intact
            self.assertEqual((live_root / 'config/users.json').read_text(encoding='utf-8'), '{"users":[{"id":"sentinel"}]}\n')
            self.assertEqual((live_root / 'deploy/tls/key.pem').read_text(encoding='utf-8'), 'sentinel-tls-key\n')
            self.assertEqual((live_root / 'deploy/token-usage.service').read_text(encoding='utf-8'), '[Unit]\nDescription=sentinel\n')
            self.assertEqual((live_root / 'deploy/operations.md').read_text(encoding='utf-8'), '# Instance Operations Sentinel\n')
            # Failed SHA recorded
            self.assertEqual(auto_update.read_state(live_root)['lastFailedSha'], bad_live_sha)

    def test_dry_run_and_disabled_env(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root, source_root, init_manifest = _make_live_and_source(Path(tmp))
            (source_root / 'assets/client/run.cjs').write_bytes(b"'use strict';\nmodule.exports = { version: 3 };\n")

            # AUTO_UPDATE_DISABLED=1 exits 0 without touching anything
            with patch.dict(os.environ, {'AUTO_UPDATE_DISABLED': '1'}), \
                 patch.object(auto_update, 'check_remote_commit') as mock_check:
                self.assertEqual(auto_update.main(['--root', str(live_root)]), 0)
            mock_check.assert_not_called()

            # --dry-run verifies staging without modifying live files or state
            with patch.object(auto_update, 'restart_service') as mock_restart:
                rc = auto_update.main([
                    '--source-dir', str(source_root),
                    '--commit', '5555555555555555555555555555555555555555',
                    '--root', str(live_root),
                    '--dry-run'
                ])
            self.assertEqual(rc, 0)
            mock_restart.assert_not_called()
            self.assertEqual(
                auto_update.validate_client_release_dir(live_root / 'client-release')['version'],
                init_manifest['version']
            )
            self.assertFalse((live_root / 'data/auto-update-state.json').exists())

    def test_deploys_backfill_script_and_preserves_operations_md(self):
        with tempfile.TemporaryDirectory() as tmp:
            live_root, source_root, _ = _make_live_and_source(Path(tmp))
            source_backfill = source_root / 'assets/app/deploy/backfill-unattributed.js'
            self.assertTrue(source_backfill.is_file())
            expected_bytes = source_backfill.read_bytes()

            # Simulate an older VPS deployment that does not yet have deploy/backfill-unattributed.js
            live_backfill = live_root / 'deploy/backfill-unattributed.js'
            live_backfill.unlink(missing_ok=True)
            self.assertFalse(live_backfill.exists())

            sha1 = '6666666666666666666666666666666666666666'
            rc = auto_update.main([
                '--source-dir', str(source_root),
                '--commit', sha1,
                '--root', str(live_root),
                '--skip-systemd'
            ])
            self.assertEqual(rc, 0)
            self.assertTrue(live_backfill.is_file())
            self.assertEqual(live_backfill.read_bytes(), expected_bytes)
            self.assertEqual(stat.S_IMODE(live_backfill.stat().st_mode), 0o644)
            self.assertEqual(auto_update.read_state(live_root)['lastAppliedSha'], sha1)

            # Preserved deploy/operations.md and runtime files stay completely untouched
            self.assertEqual((live_root / 'deploy/operations.md').read_text(encoding='utf-8'), '# Instance Operations Sentinel\n')
            self.assertEqual((live_root / 'deploy/token-usage.service').read_text(encoding='utf-8'), '[Unit]\nDescription=sentinel\n')
            self.assertEqual((live_root / 'deploy/tls/key.pem').read_text(encoding='utf-8'), 'sentinel-tls-key\n')
            self.assertEqual((live_root / 'config/users.json').read_text(encoding='utf-8'), '{"users":[{"id":"sentinel"}]}\n')
            self.assertEqual((live_root / 'data/history.sqlite').read_bytes(), b'sentinel-sqlite-bytes')

            # Syntax error in staged deploy/backfill-unattributed.js fails verification gate without touching live script
            source_backfill.write_text('function broken( {\n', encoding='utf-8')
            sha2 = '7777777777777777777777777777777777777777'
            rc_bad = auto_update.main([
                '--source-dir', str(source_root),
                '--commit', sha2,
                '--root', str(live_root),
                '--skip-systemd'
            ])
            self.assertEqual(rc_bad, 1)
            self.assertEqual(live_backfill.read_bytes(), expected_bytes)
            self.assertEqual(auto_update.read_state(live_root)['lastFailedSha'], sha2)


if __name__ == '__main__':
    unittest.main()
