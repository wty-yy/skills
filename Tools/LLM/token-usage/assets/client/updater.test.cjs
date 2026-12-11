'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');

const updater = require('./updater.cjs');

function spawnAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    const timer = options.timeout
      ? setTimeout(() => {
          child.kill('SIGKILL');
          reject(new Error(`spawnAsync timed out after ${options.timeout}ms\nstderr: ${stderr}`));
        }, options.timeout)
      : null;
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
    child.on('close', (status, signal) => {
      if (timer) clearTimeout(timer);
      resolve({ status, signal, stdout, stderr });
    });
  });
}

function makeReleasePayload(filesMap, overrides = {}) {
  const names = Object.keys(filesMap).sort(updater.asciiCompare);
  const files = {};
  const hashes = {};
  for (const name of names) {
    const content = filesMap[name];
    const buf = Buffer.from(content, 'utf8');
    const sha256 = updater.sha256Hex(buf);
    files[name] = { sha256, size: buf.byteLength, content };
    hashes[name] = sha256;
  }
  const version = updater.computeBundleVersion(hashes);
  return {
    schemaVersion: 1,
    version,
    commit: 'abc1234',
    updatedAt: '2026-12-11T12:00:00.000Z',
    minNodeMajor: 22,
    files,
    ...overrides
  };
}

function seedClientDir(root, filesMap) {
  fs.mkdirSync(root, { recursive: true });
  for (const [name, content] of Object.entries(filesMap)) {
    fs.writeFileSync(path.join(root, name), content, 'utf8');
  }
}

async function startMockUpdateServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('canonical bundle version hash is deterministic with pure ASCII sort and ignores non-managed files', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-hash-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // Missing required agy-accounts.cjs -> null
  fs.writeFileSync(path.join(root, 'run.cjs'), "'use strict';\n");
  assert.equal(updater.computeLocalClientVersion(root), null);

  // Add required + ASCII ordering edge cases: '-' (45) < '.' (46) < '_' (95)
  const files = {
    'run.cjs': "'use strict'; // run\n",
    'agy-accounts.cjs': "'use strict'; // agy\n",
    'a_b.cjs': "'use strict'; // underscore\n",
    'a-b.cjs': "'use strict'; // hyphen\n",
    'a.b.cjs': "'use strict'; // dot\n"
  };
  seedClientDir(root, files);

  // Non-managed files & dirs must be ignored completely
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN_MONITOR_SECRET=ignored\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"agent"}\n');
  fs.writeFileSync(path.join(root, '.run.cjs.tmp.123.abc'), 'temp');
  fs.writeFileSync(path.join(root, '.hidden.cjs'), 'hidden');
  fs.writeFileSync(path.join(root, 'UPPER.cjs'), 'upper');
  fs.mkdirSync(path.join(root, 'subdir.cjs'));

  const expectedOrder = ['a-b.cjs', 'a.b.cjs', 'a_b.cjs', 'agy-accounts.cjs', 'run.cjs'];
  const canonicalText = expectedOrder.map((name) => {
    const hash = crypto.createHash('sha256').update(Buffer.from(files[name], 'utf8')).digest('hex');
    return `${name}:${hash}\n`;
  }).join('');
  const expectedVersion = crypto.createHash('sha256').update(canonicalText, 'utf8').digest('hex').slice(0, 16);

  const bundle = updater.scanLocalClientBundle(root);
  assert.deepEqual(bundle.names, expectedOrder);
  assert.equal(bundle.version, expectedVersion);
  assert.equal(updater.computeLocalClientVersion(root), expectedVersion);
  assert.match(expectedVersion, /^[0-9a-f]{16}$/);
});

test('no-op fast path, TOKEN_MONITOR_AUTO_UPDATE=0 opt-out, and --dry-run/--accounts skip perform 0 fetches and 0 disk writes', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-noop-test-'));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    updater.resetMemoryState(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  seedClientDir(root, {
    'run.cjs': "'use strict';\n",
    'agy-accounts.cjs': "'use strict';\n"
  });
  const localVersion = updater.computeLocalClientVersion(root);
  let fetchCalls = 0;
  const fakeFetch = async () => {
    fetchCalls += 1;
    throw new Error('fetch must not be called');
  };

  // Matching version -> instant up_to_date
  const r1 = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: 'http://127.0.0.1:1',
    ackVersion: localVersion,
    localVersion,
    fetchFn: fakeFetch,
    env: {},
    argv: []
  });
  assert.equal(r1.status, 'up_to_date');

  // Opt-out via TOKEN_MONITOR_AUTO_UPDATE=0
  const r2 = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: 'http://127.0.0.1:1',
    ackVersion: '0123456789abcdef',
    localVersion,
    fetchFn: fakeFetch,
    env: { TOKEN_MONITOR_AUTO_UPDATE: '0' },
    argv: []
  });
  assert.equal(r2.status, 'disabled');

  // Skip via --dry-run, --dryRun, and --accounts
  for (const flag of ['--dry-run', '--dryRun', '--accounts']) {
    const r = await updater.maybeUpdate({
      root,
      stateDir,
      hubOrigin: 'http://127.0.0.1:1',
      ackVersion: '0123456789abcdef',
      localVersion,
      fetchFn: fakeFetch,
      env: {},
      argv: [flag]
    });
    assert.equal(r.status, 'disabled', `flag ${flag} must disable updater`);
  }

  // Invalid / omitted ackVersion -> ignored
  const r3 = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: 'http://127.0.0.1:1',
    ackVersion: 'not-a-hex-hash',
    localVersion,
    fetchFn: fakeFetch,
    env: {},
    argv: []
  });
  assert.equal(r3.status, 'ignored');

  assert.equal(fetchCalls, 0);
  assert.equal(fs.existsSync(path.join(stateDir, 'update-state.json')), false);
});

test('happy-path gzipped /api/client-update verifies SHA-256, runs staged check & tests, creates backup, swaps atomically, and cleans staging', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-happy-test-'));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    updater.resetMemoryState(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  // Initial v1 files + preserved non-managed files
  const v1Files = {
    'run.cjs': "'use strict'; module.exports = { ver: 1 };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { ver: 1 };\n",
    'legacy.cjs': "'use strict'; module.exports = { legacy: true };\n"
  };
  seedClientDir(root, v1Files);
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN_MONITOR_SECRET=keep-me\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"keep-pkg"}\n');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'keep-state.json'), '{"ok":true}\n');

  const v1Version = updater.computeLocalClientVersion(root);

  // Release v2: updates run.cjs & agy-accounts.cjs, adds helper.cjs & sample.test.cjs, removes legacy.cjs
  const v2Files = {
    'run.cjs': "'use strict'; const h = require('./helper.cjs'); module.exports = { ver: 2, tag: h.tag };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { ver: 2 };\n",
    'helper.cjs': "'use strict'; module.exports = { tag: 'v2-ok' };\n",
    'sample.test.cjs': [
      "'use strict';",
      "const test = require('node:test');",
      "const assert = require('node:assert/strict');",
      "const run = require('./run.cjs');",
      "test('staged v2 bundle sanity', () => {",
      "  assert.equal(run.ver, 2);",
      "  assert.equal(run.tag, 'v2-ok');",
      "  assert.equal(process.env.TZ, 'Asia/Shanghai');",
      '});'
    ].join('\n') + '\n'
  };
  const payload = makeReleasePayload(v2Files);

  const seenRequests = [];
  let respond304 = true;
  const server = await startMockUpdateServer((req, res) => {
    seenRequests.push({
      url: req.url,
      auth: req.headers.authorization,
      acceptEncoding: req.headers['accept-encoding'],
      ifNoneMatch: req.headers['if-none-match']
    });
    if (respond304) {
      respond304 = false;
      res.writeHead(304);
      return res.end();
    }
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'));
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-encoding': 'gzip',
      etag: `W/"${payload.version}"`
    });
    res.end(gz);
  });
  t.after(() => server.close());

  // First call hits 304 Not Modified -> no mutation, no cooldown
  const res304 = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    authHeaders: { authorization: 'Bearer test-token-123' },
    ackVersion: payload.version,
    localVersion: v1Version,
    isOnce: true,
    env: {},
    argv: [],
    log: () => {}
  });
  assert.equal(res304.status, 'not_modified');
  assert.equal(updater.computeLocalClientVersion(root), v1Version);

  // Second call downloads gzipped v2 -> verifies, tests, backs up, swaps
  let restartEvent = null;
  const resUpdate = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    authHeaders: { authorization: 'Bearer test-token-123' },
    ackVersion: payload.version,
    localVersion: v1Version,
    isOnce: false,
    jitterMs: 0,
    env: {},
    argv: [],
    log: () => {},
    onRestart: (evt) => {
      restartEvent = evt;
      return { restarted: true, mode: 'test-stub' };
    }
  });

  assert.equal(resUpdate.status, 'updated');
  assert.equal(resUpdate.previousVersion, v1Version);
  assert.equal(resUpdate.version, payload.version);
  assert.deepEqual(resUpdate.removedFiles, ['legacy.cjs']);
  assert.deepEqual(restartEvent, {
    root,
    isOnce: false,
    reason: 'updated',
    prevVersion: v1Version,
    nextVersion: payload.version
  });

  // Verify request headers sent to /api/client-update
  assert.equal(seenRequests.length, 2);
  assert.equal(seenRequests[1].url, '/api/client-update');
  assert.equal(seenRequests[1].auth, 'Bearer test-token-123');
  assert.match(seenRequests[1].acceptEncoding || '', /gzip/);
  assert.equal(seenRequests[1].ifNoneMatch, `W/"${v1Version}"`);

  // Verify live files swapped & untouched files preserved
  assert.equal(updater.computeLocalClientVersion(root), payload.version);
  assert.equal(fs.readFileSync(path.join(root, 'run.cjs'), 'utf8'), v2Files['run.cjs']);
  assert.equal(fs.readFileSync(path.join(root, 'helper.cjs'), 'utf8'), v2Files['helper.cjs']);
  assert.equal(fs.existsSync(path.join(root, 'legacy.cjs')), false);
  assert.equal(fs.readFileSync(path.join(root, '.env'), 'utf8'), 'TOKEN_MONITOR_SECRET=keep-me\n');
  assert.equal(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), '{"name":"keep-pkg"}\n');
  assert.equal(fs.readFileSync(path.join(stateDir, 'keep-state.json'), 'utf8'), '{"ok":true}\n');

  // Verify backup & manifest created
  const backupDir = path.join(stateDir, 'update-backup');
  assert.equal(fs.readFileSync(path.join(backupDir, 'run.cjs'), 'utf8'), v1Files['run.cjs']);
  assert.equal(fs.readFileSync(path.join(backupDir, 'legacy.cjs'), 'utf8'), v1Files['legacy.cjs']);
  const backupManifest = JSON.parse(fs.readFileSync(path.join(backupDir, 'manifest.json'), 'utf8'));
  assert.equal(backupManifest.version, v1Version);

  // Verify update-state.json has pendingVerify: true
  const state = updater.readUpdateState(stateDir);
  assert.equal(state.pendingVerify, true);
  assert.equal(state.bootAttempts, 0);
  assert.equal(state.previousVersion, v1Version);
  assert.equal(state.targetVersion, payload.version);
  assert.deepEqual(state.appliedFiles, Object.keys(v2Files).sort(updater.asciiCompare));
  assert.deepEqual(state.backupFiles, Object.keys(v1Files).sort(updater.asciiCompare));

  // Verify no leftover staging directories in stateDir
  const leftoverStaging = fs.readdirSync(stateDir).filter((n) => n.startsWith('update-staging-'));
  assert.deepEqual(leftoverStaging, []);
});

test('tamper, path traversal, missing required files, high minNodeMajor, syntax errors, failing tests, and oversized responses are rejected with cooldown', async (t) => {
  const baseV1 = {
    'run.cjs': "'use strict'; module.exports = { v: 1 };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { v: 1 };\n"
  };

  const cases = [
    {
      name: 'bad file sha256',
      expectedReason: 'file_sha256_mismatch',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; module.exports = { v: 2 };\n",
          'agy-accounts.cjs': "'use strict'; module.exports = { v: 2 };\n"
        });
        p.files['run.cjs'].sha256 = '0'.repeat(64);
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    },
    {
      name: 'mismatched canonical bundle version',
      expectedReason: 'bundle_version_mismatch',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; module.exports = { v: 3 };\n",
          'agy-accounts.cjs': "'use strict'; module.exports = { v: 3 };\n"
        });
        const bogusVersion = 'deadbeef01234567';
        p.version = bogusVersion;
        return { ackVersion: bogusVersion, body: JSON.stringify(p) };
      }
    },
    {
      name: 'path traversal ../evil.cjs',
      expectedReason: 'invalid_filename',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; module.exports = { v: 4 };\n",
          'agy-accounts.cjs': "'use strict'; module.exports = { v: 4 };\n",
          '../evil.cjs': "'use strict';\n"
        });
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    },
    {
      name: 'missing required run.cjs',
      expectedReason: 'missing_required_run.cjs',
      buildPayload: () => {
        const p = makeReleasePayload({
          'agy-accounts.cjs': "'use strict';\n",
          'other.cjs': "'use strict';\n"
        });
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    },
    {
      name: 'minNodeMajor too high',
      expectedReason: 'min_node_major_99',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; module.exports = { v: 5 };\n",
          'agy-accounts.cjs': "'use strict'; module.exports = { v: 5 };\n"
        }, { minNodeMajor: 99 });
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    },
    {
      name: 'oversized response > 1 MiB',
      expectedReason: 'response_too_large',
      buildPayload: () => ({
        ackVersion: 'aaaaaaaaaaaaaaaa',
        body: 'x'.repeat(updater.MAX_RESPONSE_BYTES + 128)
      })
    },
    {
      name: 'syntax error in staged file',
      expectedReason: 'syntax_check_failed:run.cjs',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; function broken( { return 1;\n",
          'agy-accounts.cjs': "'use strict';\n"
        });
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    },
    {
      name: 'failing staged unit test',
      expectedReason: 'staged_tests_failed',
      buildPayload: () => {
        const p = makeReleasePayload({
          'run.cjs': "'use strict'; module.exports = { v: 6 };\n",
          'agy-accounts.cjs': "'use strict';\n",
          'fail.test.cjs': "const test = require('node:test'); const assert = require('node:assert/strict'); test('boom', () => assert.equal(1, 2));\n"
        });
        return { ackVersion: p.version, body: JSON.stringify(p) };
      }
    }
  ];

  for (const tc of cases) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-reject-test-'));
    const stateDir = path.join(root, 'state');
    t.after(() => {
      updater.resetMemoryState(stateDir);
      fs.rmSync(root, { recursive: true, force: true });
    });
    seedClientDir(root, baseV1);
    const localVersion = updater.computeLocalClientVersion(root);
    const { ackVersion, body } = tc.buildPayload();

    let serverHits = 0;
    const server = await startMockUpdateServer((req, res) => {
      serverHits += 1;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(body);
    });
    t.after(() => server.close());

    let fakeNow = 1_700_000_000_000;
    const r1 = await updater.maybeUpdate({
      root,
      stateDir,
      hubOrigin: server.origin,
      ackVersion,
      localVersion,
      isOnce: true,
      now: () => fakeNow,
      env: {},
      argv: [],
      log: () => {}
    });
    assert.equal(r1.status, 'rejected', `${tc.name} must be rejected`);
    assert.equal(r1.reason, tc.expectedReason, `${tc.name} mismatch`);
    assert.equal(serverHits, 1);

    // Live files must be completely untouched and no staging dir left behind
    assert.equal(updater.computeLocalClientVersion(root), localVersion, `${tc.name} must not modify live files`);
    assert.equal(fs.readFileSync(path.join(root, 'run.cjs'), 'utf8'), baseV1['run.cjs']);
    const leftover = fs.existsSync(stateDir)
      ? fs.readdirSync(stateDir).filter((n) => n.startsWith('update-staging-'))
      : [];
    assert.deepEqual(leftover, [], `${tc.name} must clean up staging dir`);

    // Cooldown recorded -> immediate retry must NOT hit server
    const state = updater.readUpdateState(stateDir);
    assert.equal(state.failedVersions[ackVersion]?.reason, tc.expectedReason);
    const r2 = await updater.maybeUpdate({
      root,
      stateDir,
      hubOrigin: server.origin,
      ackVersion,
      localVersion,
      isOnce: true,
      now: () => fakeNow + 60_000,
      env: {},
      argv: [],
      log: () => {}
    });
    assert.equal(r2.status, 'cooldown');
    assert.equal(serverHits, 1, `${tc.name} cooldown must prevent repeated fetches`);

    // After 6h cooldown expires -> allowed to retry
    fakeNow += updater.COOLDOWN_MS + 1000;
    const r3 = await updater.maybeUpdate({
      root,
      stateDir,
      hubOrigin: server.origin,
      ackVersion,
      localVersion,
      isOnce: true,
      now: () => fakeNow,
      env: {},
      argv: [],
      log: () => {}
    });
    assert.equal(r3.status, 'rejected');
    assert.equal(serverHits, 2, `${tc.name} must retry after 6h cooldown`);
  }
});

test('crash-loop auto-rollback restores backup on 3rd boot, removes newly added files, and blacklists crashed version', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-rollback-test-'));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    updater.resetMemoryState(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  const v1Files = {
    'run.cjs': "'use strict'; module.exports = { ver: 'v1-good' };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { ver: 'v1-good' };\n",
    'old-only.cjs': "'use strict'; module.exports = { old: true };\n"
  };
  const v2Files = {
    'run.cjs': "'use strict'; module.exports = { ver: 'v2-crash' };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { ver: 'v2-crash' };\n",
    'v2-extra.cjs': "'use strict'; module.exports = { extra: true };\n"
  };

  seedClientDir(root, v1Files);
  const v1Version = updater.computeLocalClientVersion(root);
  const payload = makeReleasePayload(v2Files);

  const server = await startMockUpdateServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(payload));
  });
  t.after(() => server.close());

  const applyRes = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    ackVersion: payload.version,
    localVersion: v1Version,
    isOnce: true,
    env: {},
    argv: [],
    log: () => {}
  });
  assert.equal(applyRes.status, 'updated');
  assert.equal(updater.computeLocalClientVersion(root), payload.version);
  assert.equal(fs.existsSync(path.join(root, 'v2-extra.cjs')), true);
  assert.equal(fs.existsSync(path.join(root, 'old-only.cjs')), false);

  // Boot 1 -> increments bootAttempts to 1
  const b1 = updater.checkBootHealthAndRollback({ root, stateDir, restart: false, log: () => {} });
  assert.equal(b1.action, 'verify');
  assert.equal(b1.bootAttempts, 1);
  assert.equal(updater.readUpdateState(stateDir).bootAttempts, 1);

  // Boot 2 -> increments bootAttempts to 2
  const b2 = updater.checkBootHealthAndRollback({ root, stateDir, restart: false, log: () => {} });
  assert.equal(b2.action, 'verify');
  assert.equal(b2.bootAttempts, 2);
  assert.equal(updater.readUpdateState(stateDir).bootAttempts, 2);

  // Boot 3 -> bootAttempts 3 (> 2) -> restores v1 backup, deletes v2-extra.cjs, records crash_rollback, triggers restart
  let rollbackRestart = null;
  const b3 = updater.checkBootHealthAndRollback({
    root,
    stateDir,
    log: () => {},
    onRestart: (evt) => {
      rollbackRestart = evt;
      return { restarted: true, mode: 'stub' };
    }
  });
  assert.equal(b3.action, 'rolled_back');
  assert.equal(b3.bootAttempts, 3);
  assert.deepEqual(b3.removedFiles, ['v2-extra.cjs']);
  assert.equal(rollbackRestart.reason, 'rollback');
  assert.equal(rollbackRestart.prevVersion, payload.version);
  assert.equal(rollbackRestart.nextVersion, v1Version);

  // Verify live files restored to v1 byte-for-byte
  assert.equal(updater.computeLocalClientVersion(root), v1Version);
  assert.equal(fs.readFileSync(path.join(root, 'run.cjs'), 'utf8'), v1Files['run.cjs']);
  assert.equal(fs.readFileSync(path.join(root, 'old-only.cjs'), 'utf8'), v1Files['old-only.cjs']);
  assert.equal(fs.existsSync(path.join(root, 'v2-extra.cjs')), false);

  // Verify state cleared pendingVerify & recorded crash_rollback cooldown
  const stateAfter = updater.readUpdateState(stateDir);
  assert.equal(stateAfter.pendingVerify, false);
  assert.equal(stateAfter.bootAttempts, 0);
  assert.equal(stateAfter.failedVersions[payload.version]?.reason, 'crash_rollback');

  // Verify subsequent maybeUpdate for crashed version is blocked by cooldown (0 fetches)
  const retryRes = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    ackVersion: payload.version,
    localVersion: v1Version,
    isOnce: true,
    fetchFn: async () => { throw new Error('must not fetch crashed version during cooldown'); },
    env: {},
    argv: [],
    log: () => {}
  });
  assert.equal(retryRes.status, 'cooldown');
  assert.equal(retryRes.reason, 'crash_rollback');
});

test('markUpdateHealthy clears pendingVerify once on matching version and performs 0 disk writes on steady-state ticks', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-healthy-test-'));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    updater.resetMemoryState(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  const v1 = '1111111111111111';
  const v2 = '2222222222222222';
  updater.writeUpdateState(stateDir, {
    pendingVerify: true,
    bootAttempts: 1,
    previousVersion: v1,
    targetVersion: v2,
    appliedFiles: ['agy-accounts.cjs', 'run.cjs'],
    backupFiles: ['agy-accounts.cjs', 'run.cjs']
  });

  // Old process race guard: v1 must NOT clear pendingVerify for v2
  const wrongVer = updater.markUpdateHealthy({ stateDir, version: v1 });
  assert.equal(wrongVer.cleared, false);
  assert.equal(updater.readUpdateState(stateDir).pendingVerify, true);

  // New process (v2) gets first 200 ACK -> clears pendingVerify & bootAttempts ONCE
  const cleared = updater.markUpdateHealthy({ stateDir, version: v2, now: () => 1_700_000_005_000 });
  assert.equal(cleared.cleared, true);
  const state = updater.readUpdateState(stateDir);
  assert.equal(state.pendingVerify, false);
  assert.equal(state.bootAttempts, 0);
  assert.equal(state.verifiedAt, 1_700_000_005_000);

  // Backdate mtime to prove subsequent ticks do 0 disk writes
  const stateFile = path.join(stateDir, 'update-state.json');
  const oldMtime = new Date(Date.now() - 120_000);
  fs.utimesSync(stateFile, oldMtime, oldMtime);
  const mtimeBefore = fs.statSync(stateFile).mtimeMs;

  for (let i = 0; i < 5; i += 1) {
    const noop = updater.markUpdateHealthy({ stateDir, version: v2 });
    assert.equal(noop.cleared, false);
  }
  assert.equal(fs.statSync(stateFile).mtimeMs, mtimeBefore, 'normal ticks must not rewrite update-state.json');
});

test('cross-platform restart strategy detects once, systemd, launchd, and Windows/unmanaged detached respawn', () => {
  assert.equal(updater.detectRestartMode({ isOnce: true, platform: 'linux', env: { INVOCATION_ID: 'abc' } }), 'once');
  assert.equal(updater.detectRestartMode({ isOnce: false, platform: 'linux', env: { INVOCATION_ID: 'abc' } }), 'systemd');
  assert.equal(updater.detectRestartMode({ isOnce: false, platform: 'darwin', env: { XPC_SERVICE_NAME: 'com.token.agent' } }), 'launchd');
  assert.equal(updater.detectRestartMode({ isOnce: false, platform: 'darwin', env: { XPC_SERVICE_NAME: '0' } }), 'respawn');
  assert.equal(updater.detectRestartMode({ isOnce: false, platform: 'win32', env: { INVOCATION_ID: 'abc' } }), 'respawn');
  assert.equal(updater.detectRestartMode({ isOnce: false, platform: 'linux', env: {} }), 'respawn');

  // systemd exits cleanly with 0 without spawning a child
  let exitCode = null;
  let spawned = null;
  const sysRes = updater.executeRestart({
    root: '/tmp/agent',
    isOnce: false,
    platform: 'linux',
    env: { INVOCATION_ID: 'unit-1' },
    argv: ['--interval', '60000'],
    log: () => {},
    spawnFn: () => { spawned = true; },
    exitFn: (c) => { exitCode = c; }
  });
  assert.equal(sysRes.mode, 'systemd');
  assert.equal(exitCode, 0);
  assert.equal(spawned, null);

  // Windows detached respawn passes TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS=2000, unrefs, and exits 0
  exitCode = null;
  let unrefCalled = false;
  let spawnCall = null;
  const winRes = updater.executeRestart({
    root: '/tmp/agent',
    isOnce: false,
    platform: 'win32',
    env: { PATH: '/bin' },
    argv: ['--interval', '60000'],
    execPath: '/usr/bin/node',
    log: () => {},
    spawnFn: (cmd, args, opts) => {
      spawnCall = { cmd, args, opts };
      return { unref: () => { unrefCalled = true; } };
    },
    exitFn: (c) => { exitCode = c; }
  });
  assert.equal(winRes.mode, 'respawn');
  assert.equal(exitCode, 0);
  assert.equal(unrefCalled, true);
  assert.equal(spawnCall.cmd, '/usr/bin/node');
  assert.deepEqual(spawnCall.args, [path.join('/tmp/agent', 'run.cjs'), '--interval', '60000']);
  assert.equal(spawnCall.opts.detached, true);
  assert.equal(spawnCall.opts.stdio, 'ignore');
  assert.equal(spawnCall.opts.windowsHide, true);
  assert.equal(spawnCall.opts.env.TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS, '2000');

  // --once mode logs only and neither spawns nor exits early
  exitCode = null;
  spawned = null;
  const logs = [];
  const onceRes = updater.executeRestart({
    root: '/tmp/agent',
    isOnce: true,
    prevVersion: 'aaaaaaaaaaaaaaaa',
    nextVersion: 'bbbbbbbbbbbbbbbb',
    log: (m) => logs.push(m),
    spawnFn: () => { spawned = true; },
    exitFn: (c) => { exitCode = c; }
  });
  assert.equal(onceRes.mode, 'once');
  assert.equal(onceRes.restarted, false);
  assert.equal(exitCode, null);
  assert.equal(spawned, null);
  assert.match(logs[0], /next scheduled run will use the new version/);
});

test('run.cjs end-to-end --once integration awaits update inside fetch ACK, honors respawn delay, and clears pendingVerify on next boot', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-e2e-run-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // Minimal mock dotenv + mock token-monitor inside temp root (zero external deps!)
  const mockDotenv = path.join(root, 'node_modules/dotenv');
  const mockTm = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(mockDotenv, { recursive: true });
  fs.mkdirSync(path.join(mockTm, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(mockTm, 'src/agent'), { recursive: true });
  fs.writeFileSync(path.join(mockDotenv, 'package.json'), '{"name":"dotenv","main":"index.js"}\n');
  fs.writeFileSync(path.join(mockDotenv, 'index.js'), 'module.exports = { config: () => ({ parsed: {} }) };\n');
  fs.writeFileSync(path.join(mockTm, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockTm, 'scripts/ensure-vendored-tokscale.js'), 'module.exports = { ensureVendoredTokscale: async () => ({ status: "ok" }) };\n');
  fs.writeFileSync(path.join(mockTm, 'src/agent/agent.js'), `
    'use strict';
    (async () => {
      const hub = process.env.TEST_HUB_ORIGIN;
      const res = await fetch(hub + '/api/ingest', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer e2e-secret' },
        body: JSON.stringify({ deviceId: 'dev-e2e', history: { daily: [] } })
      });
      const ack = await res.json();
      console.log(JSON.stringify({
        ok: ack.ok,
        respawnEnvCleared: process.env.TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS === undefined
      }));
      process.exit(0);
    })().catch((err) => { console.error(err); process.exit(1); });
  `);

  // Copy real run.cjs and updater.cjs + minimal agy-accounts.cjs v1
  const realRunContent = fs.readFileSync(path.join(__dirname, 'run.cjs'), 'utf8');
  const realUpdaterContent = fs.readFileSync(path.join(__dirname, 'updater.cjs'), 'utf8');
  const agyV1 = "'use strict'; module.exports = { startAuthWatcher() {}, enrichIngestPayload(p) { return p; }, summarizeLocalAccounts() { return []; } };\n";
  const agyV2 = "'use strict'; /* v2 */ module.exports = { startAuthWatcher() {}, enrichIngestPayload(p) { return p; }, summarizeLocalAccounts() { return []; }, versionTag: 'v2' };\n";

  seedClientDir(root, {
    'run.cjs': realRunContent,
    'updater.cjs': realUpdaterContent,
    'agy-accounts.cjs': agyV1
  });
  const v1Version = updater.computeLocalClientVersion(root);

  const v2Payload = makeReleasePayload({
    'run.cjs': realRunContent,
    'updater.cjs': realUpdaterContent,
    'agy-accounts.cjs': agyV2,
    'smoke.test.cjs': "const test = require('node:test'); const assert = require('node:assert/strict'); test('v2 agy tag', () => assert.equal(require('./agy-accounts.cjs').versionTag, 'v2'));\n"
  });

  let advertisedVersion = v1Version;
  let updateDownloadCount = 0;
  let lastAuthSeen = null;

  const server = await startMockUpdateServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/ingest') {
      req.resume();
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          deviceId: 'dev-e2e',
          capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1, clientVersion: advertisedVersion }
        }));
      });
      return;
    }
    if (req.method === 'GET' && req.url === '/api/client-update') {
      updateDownloadCount += 1;
      lastAuthSeen = req.headers.authorization;
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify(v2Payload), 'utf8'));
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-encoding': 'gzip',
        etag: `W/"${v2Payload.version}"`
      });
      res.end(gz);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  t.after(() => server.close());

  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  const baseEnv = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
    CODEX_HOME: path.join(home, '.codex'),
    GEMINI_CLI_HOME: path.join(home, '.gemini'),
    TEST_HUB_ORIGIN: server.origin
  };
  delete baseEnv.TOKEN_MONITOR_AUTO_UPDATE;
  delete baseEnv.TOKEN_MONITOR_STARTUP_JITTER_MS;

  // 1. Matching clientVersion -> 0 requests to /api/client-update
  const run1 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], {
    cwd: root,
    env: { ...baseEnv, TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS: '50' },
    timeout: 15_000
  });
  assert.equal(run1.status, 0, run1.stderr);
  const out1 = JSON.parse(run1.stdout.trim());
  assert.equal(out1.ok, true);
  assert.equal(out1.respawnEnvCleared, true, 'respawn delay env var must be cleared before agent.js runs');
  assert.equal(updateDownloadCount, 0, 'matching clientVersion must not fetch /api/client-update');

  // 2. Hub advertises v2 -> --once awaits update inside fetch ACK even though agent.js calls process.exit(0)!
  advertisedVersion = v2Payload.version;
  const run2 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], {
    cwd: root,
    env: baseEnv,
    timeout: 20_000
  });
  assert.equal(run2.status, 0, run2.stderr);
  assert.equal(updateDownloadCount, 1);
  assert.equal(lastAuthSeen, 'Bearer e2e-secret');
  assert.equal(updater.computeLocalClientVersion(root), v2Payload.version, 'v2 must be atomically swapped before --once exits');
  assert.equal(updater.readUpdateState(path.join(root, 'state')).pendingVerify, true);

  // 3. Next run boots v2 -> gets 200 ACK -> clears pendingVerify to false with 0 update downloads
  const run3 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], {
    cwd: root,
    env: baseEnv,
    timeout: 15_000
  });
  assert.equal(run3.status, 0, run3.stderr);
  assert.equal(updateDownloadCount, 1);
  const finalState = updater.readUpdateState(path.join(root, 'state'));
  assert.equal(finalState.pendingVerify, false);
  assert.equal(finalState.bootAttempts, 0);
  assert.ok(Number.isFinite(finalState.verifiedAt));
});

test('run.cjs triggers crash-loop auto-rollback BEFORE loading broken agy-accounts.cjs', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-e2e-rollback-'));
  const stateDir = path.join(root, 'state');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const mockDotenv = path.join(root, 'node_modules/dotenv');
  const mockTm = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(mockDotenv, { recursive: true });
  fs.mkdirSync(path.join(mockTm, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(mockTm, 'src/agent'), { recursive: true });
  fs.writeFileSync(path.join(mockDotenv, 'package.json'), '{"name":"dotenv","main":"index.js"}\n');
  fs.writeFileSync(path.join(mockDotenv, 'index.js'), 'module.exports = { config: () => ({ parsed: {} }) };\n');
  fs.writeFileSync(path.join(mockTm, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockTm, 'scripts/ensure-vendored-tokscale.js'), 'module.exports = { ensureVendoredTokscale: async () => ({ status: "ok" }) };\n');
  fs.writeFileSync(path.join(mockTm, 'src/agent/agent.js'), `
    'use strict';
    const agy = require(${JSON.stringify(path.join(root, 'agy-accounts.cjs'))});
    console.log(JSON.stringify({ agyVer: agy.ver }));
  `);

  const realRun = fs.readFileSync(path.join(__dirname, 'run.cjs'), 'utf8');
  const realUpdater = fs.readFileSync(path.join(__dirname, 'updater.cjs'), 'utf8');
  const goodAgy = "'use strict'; module.exports = { ver: 'good-v1', startAuthWatcher() {}, enrichIngestPayload(p) { return p; } };\n";
  // Broken agy-accounts.cjs terminates process immediately when loaded during applyPreloadPatches!
  const crashingAgy = "'use strict'; process.exit(42);\n";

  // Seed live dir with crashing v2, and backup dir with good v1 + pendingVerify=true
  seedClientDir(root, {
    'run.cjs': realRun,
    'updater.cjs': realUpdater,
    'agy-accounts.cjs': crashingAgy
  });
  const backupDir = path.join(stateDir, 'update-backup');
  seedClientDir(backupDir, {
    'run.cjs': realRun,
    'updater.cjs': realUpdater,
    'agy-accounts.cjs': goodAgy
  });
  const v1Version = updater.computeLocalClientVersion(backupDir);
  const v2Version = updater.computeLocalClientVersion(root);

  updater.writeUpdateState(stateDir, {
    pendingVerify: true,
    bootAttempts: 0,
    previousVersion: v1Version,
    targetVersion: v2Version,
    appliedFiles: ['agy-accounts.cjs', 'run.cjs', 'updater.cjs'],
    backupFiles: ['agy-accounts.cjs', 'run.cjs', 'updater.cjs'],
    appliedAt: Date.now()
  });

  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  const baseEnv = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
    CODEX_HOME: path.join(home, '.codex'),
    GEMINI_CLI_HOME: path.join(home, '.gemini')
  };
  delete baseEnv.TOKEN_MONITOR_AUTO_UPDATE;
  delete baseEnv.TOKEN_MONITOR_STARTUP_JITTER_MS;

  // Boot 1 -> crashes in agy-accounts.cjs with exit code 42 (bootAttempts becomes 1)
  const b1 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], { cwd: root, env: baseEnv, timeout: 10_000 });
  assert.equal(b1.status, 42);
  assert.equal(updater.readUpdateState(stateDir).bootAttempts, 1);

  // Boot 2 -> crashes in agy-accounts.cjs with exit code 42 (bootAttempts becomes 2)
  const b2 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], { cwd: root, env: baseEnv, timeout: 10_000 });
  assert.equal(b2.status, 42);
  assert.equal(updater.readUpdateState(stateDir).bootAttempts, 2);

  // Boot 3 -> rolls back BEFORE loading agy-accounts.cjs, re-runs restored good-v1, exits 0!
  const b3 = await spawnAsync(process.execPath, [path.join(root, 'run.cjs'), '--once'], { cwd: root, env: baseEnv, timeout: 15_000 });
  assert.equal(b3.status, 0, b3.stderr);
  const parsed = JSON.parse(b3.stdout.trim());
  assert.equal(parsed.agyVer, 'good-v1');
  assert.equal(updater.computeLocalClientVersion(root), v1Version);
  const st = updater.readUpdateState(stateDir);
  assert.equal(st.pendingVerify, false);
  assert.equal(st.failedVersions[v2Version]?.reason, 'crash_rollback');
});

test('staged test runner scrubs live TOKEN_MONITOR_* secrets & opts (including AGY_ACCOUNTS_ENABLED=0) and slices failure tail', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-env-scrub-'));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    updater.resetMemoryState(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  const realAgy = fs.readFileSync(path.join(__dirname, 'agy-accounts.cjs'), 'utf8');
  const realAgyTest = fs.readFileSync(path.join(__dirname, 'agy-accounts.test.cjs'), 'utf8');
  seedClientDir(root, {
    'run.cjs': "'use strict'; module.exports = { v: 1 };\n",
    'agy-accounts.cjs': "'use strict'; module.exports = { v: 1 };\n"
  });
  const v1Version = updater.computeLocalClientVersion(root);

  const envCheckTest = [
    "'use strict';",
    "const test = require('node:test');",
    "const assert = require('node:assert/strict');",
    "test('no live .env secrets or TOKEN_MONITOR_* vars leak into staged tests', () => {",
    "  assert.equal(process.env.TOKEN_MONITOR_SECRET, undefined);",
    "  assert.equal(process.env.TOKEN_MONITOR_HUB_URL, undefined);",
    "  assert.equal(process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED, undefined);",
    "  assert.equal(process.env.RAYON_NUM_THREADS, undefined);",
    "  assert.equal(process.env.TOKSCALE_CONFIG_DIR, undefined);",
    "  assert.equal(process.env.TZ, 'Asia/Shanghai');",
    '});'
  ].join('\n') + '\n';

  const v2Payload = makeReleasePayload({
    'run.cjs': "'use strict'; module.exports = { v: 2 };\n",
    'agy-accounts.cjs': realAgy,
    'agy-accounts.test.cjs': realAgyTest,
    'env-scrub.test.cjs': envCheckTest
  });

  const failingPayload = makeReleasePayload({
    'run.cjs': "'use strict'; module.exports = { v: 3 };\n",
    'agy-accounts.cjs': "'use strict';\n",
    'tail.test.cjs': [
      "'use strict';",
      "const test = require('node:test');",
      "const assert = require('node:assert/strict');",
      "console.error('leading-warning-'.repeat(40));",
      "test('tail diagnostic check', () => { assert.fail('UNIQUE_TAIL_FAILURE_MARKER_9876'); });"
    ].join('\n') + '\n'
  });

  let activePayload = v2Payload;
  const server = await startMockUpdateServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(activePayload));
  });
  t.after(() => server.close());

  const pollutedEnv = {
    ...process.env,
    TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED: '0',
    TOKEN_MONITOR_SECRET: 'synthetic-live-secret-must-not-leak',
    TOKEN_MONITOR_HUB_URL: 'http://127.0.0.1:17320',
    RAYON_NUM_THREADS: '1',
    TOKSCALE_CONFIG_DIR: '/tmp/polluted-tokscale-cfg'
  };
  delete pollutedEnv.NODE_TEST_CONTEXT;

  // Real agy-accounts.test.cjs + env-scrub.test.cjs must pass even when caller env has AGY_ACCOUNTS_ENABLED=0 & secrets
  const res = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    ackVersion: v2Payload.version,
    localVersion: v1Version,
    isOnce: true,
    env: pollutedEnv,
    argv: [],
    log: () => {}
  });
  assert.equal(res.status, 'updated', `expected updated, got ${JSON.stringify(res)}`);
  assert.equal(updater.computeLocalClientVersion(root), v2Payload.version);

  // Failing staged test with long leading stderr must preserve the tail failure marker in detail
  activePayload = failingPayload;
  const failRes = await updater.maybeUpdate({
    root,
    stateDir,
    hubOrigin: server.origin,
    ackVersion: failingPayload.version,
    localVersion: v2Payload.version,
    isOnce: true,
    env: pollutedEnv,
    argv: [],
    log: () => {}
  });
  assert.equal(failRes.status, 'rejected');
  assert.equal(failRes.reason, 'staged_tests_failed');
  assert.match(failRes.detail || '', /UNIQUE_TAIL_FAILURE_MARKER_9876/);
});
