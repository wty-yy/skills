'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const DOTENV_NODE_PATH = path.dirname(path.dirname(require.resolve('dotenv/package.json')));

function cleanTokenMonitorEnv(extra = {}) {
  const env = { ...process.env, NODE_PATH: DOTENV_NODE_PATH };
  for (const key of Object.keys(env)) {
    if (key.startsWith('TOKEN_MONITOR_') || key === 'RAYON_NUM_THREADS' || key === 'TOKSCALE_CONFIG_DIR') {
      delete env[key];
    }
  }
  return { ...env, ...extra };
}

function isolatedHomeEnv(home, extra = {}) {
  return cleanTokenMonitorEnv({
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
    CODEX_HOME: path.join(home, '.codex'),
    GEMINI_CLI_HOME: path.join(home, '.gemini'),
    ...extra
  });
}

test('the preload adds the configured display name only to usage uploads', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-name-test-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  const name = 'yy 的电脑 #1 "测试"';
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN_MONITOR_DEVICE_NAME=' + JSON.stringify(name) + '\n', { mode: 0o600 });
  const script = `
    const http = require('node:http');
    const assert = require('node:assert/strict');
    const server = http.createServer((req,res)=>{
      let raw='';req.on('data',chunk=>raw+=chunk);req.on('end',()=>{res.setHeader('content-type','application/json');res.end(raw);});
    });
    server.listen(0,'127.0.0.1',async()=>{
      const base='http://127.0.0.1:'+server.address().port;
      try {
        const options={method:'POST',body:JSON.stringify({deviceId:'stable-id',value:7})};
        const uploaded=await(await fetch(base+'/api/ingest',options)).json();
        assert.equal(uploaded.displayName,${JSON.stringify(name)});
        assert.equal(uploaded.deviceId,'stable-id');assert.equal(uploaded.value,7);
        const other=await(await fetch(base+'/unrelated',options)).json();
        assert.equal(Object.hasOwn(other,'displayName'),false);
        console.log('name injection verified');
      }catch(e){console.error(e);process.exitCode=1;}finally{server.close();}
    });`;
  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    env: isolatedHomeEnv(home),
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /verified/);
  fs.rmSync(root, { recursive: true });
});

test('the preload forces initial cursor cache read before revision 1', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-cursor-guard-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared/providers/cursor'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/cursor/usageSource.js'), `
    module.exports = {
      createCursorUsageSource() {
        let rev = 0;
        const calls = [];
        return {
          getSnapshot: () => ({ revision: rev }),
          contextMatches: () => true,
          readCache: async (ctx) => { calls.push(['readCache', ctx]); rev = 1; },
          ensureContext: async (ctx) => { calls.push(['ensureContext', ctx]); },
          calls
        };
      }
    };
  `);
  const script = `
    const assert = require('node:assert/strict');
    const { createCursorUsageSource } = require('token-monitor/src/shared/providers/cursor/usageSource');
    (async () => {
      const src = createCursorUsageSource();
      assert.equal(src.contextMatches({ day: '2026-12-08' }), false);
      await src.ensureContext({ day: '2026-12-08' });
      assert.equal(src.contextMatches({ day: '2026-12-08' }), true);
      await src.ensureContext({ day: '2026-12-09' });
      assert.deepEqual(src.calls.map(c => c[0]), ['readCache', 'ensureContext']);
      console.log('cursor guard verified');
    })().catch(e => { console.error(e); process.exitCode = 1; });
  `;
  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home),
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /cursor guard verified/);
});

test('run.cjs sets safe headless env defaults, preserves explicit overrides, and guards malformed display names', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-defaults-test-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.writeFileSync(path.join(root, '.env'), [
    'TOKEN_MONITOR_DEVICE_NAME="unterminated-json',
    'TOKEN_MONITOR_INTERVAL_MS=  ',
    'TOKEN_MONITOR_PROJECTS_ENABLED=1'
  ].join('\n') + '\n');

  const script = `
    const assert = require('node:assert/strict');
    assert.equal(process.env.TOKEN_MONITOR_WATCH, '0');
    assert.equal(process.env.TOKEN_MONITOR_INTERVAL_MS, '3600000');
    assert.equal(process.env.TOKEN_MONITOR_LIMITS_ENABLED, '0');
    assert.equal(process.env.TOKEN_MONITOR_PROJECTS_ENABLED, '1');
    assert.equal(process.env.TOKEN_MONITOR_SYNC_SESSION_TITLES, '0');
    assert.match(process.env.RAYON_NUM_THREADS, /^[12]$/);
    console.log('defaults verified');
  `;
  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    env: isolatedHomeEnv(home),
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /defaults verified/);
});

test('single-process run.cjs chdirs to token-monitor root and routes ensureVendoredTokscale logs to stderr only', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-single-proc-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(mockPkg, 'src/agent'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'scripts/ensure-vendored-tokscale.js'), `
    module.exports = {
      async ensureVendoredTokscale({ log = console.log } = {}) {
        log('ensuring tokscale from cwd=' + process.cwd());
        return { status: 'matched' };
      }
    };
  `);
  fs.writeFileSync(path.join(mockPkg, 'src/agent/agent.js'), `
    console.log(JSON.stringify({ pid: process.pid, cwd: process.cwd(), watch: process.env.TOKEN_MONITOR_WATCH }));
  `);

  const result = spawnSync(process.execPath, [path.join(root, 'run.cjs'), '--once', '--dry-run'], {
    cwd: root,
    env: isolatedHomeEnv(home),
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /ensuring tokscale from cwd=/);
  // stdout must remain pure JSON with zero ensureVendoredTokscale pollution!
  const parsed = JSON.parse(result.stdout.trim());
  assert.equal(fs.realpathSync(parsed.cwd), fs.realpathSync(mockPkg));
  assert.equal(parsed.watch, '0');
});

test('runtime patches silence cursor storm, stat-check pricing catalog, disable nativeRanges, and cache opencode.db', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-patches-test-'));
  const emptyHome = path.join(root, 'empty-home');
  fs.mkdirSync(emptyHome, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared/providers/cursor'), { recursive: true });
  fs.mkdirSync(path.join(mockPkg, 'src/shared/providers/opencode'), { recursive: true });
  fs.mkdirSync(path.join(mockPkg, 'src/shared/usage'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');

  // Mock cursor usageSource that fires onChange synchronously during readCache + calls sync
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/cursor/usageSource.js'), `
    module.exports = {
      createCursorUsageSource(options = {}) {
        let rev = 0;
        return {
          getSnapshot: () => ({ revision: rev }),
          contextMatches: () => true,
          readCache: async () => { rev = 1; options.onChange?.({ changed: true }); },
          ensureContext: async () => {},
          triggerFalseChange: () => options.onChange?.({ changed: false }),
          triggerTrueChange: () => options.onChange?.({ changed: true }),
          runSync: () => options.sync?.({ minIntervalMs: 0 })
        };
      }
    };
  `);
  // Mock pricingCatalog + tokscaleConfig
  fs.writeFileSync(path.join(mockPkg, 'src/shared/tokscaleConfig.js'), `
    const path = require('node:path');
    module.exports = { tokscaleConfigDir: (opts) => opts?.cfgDir || path.join(${JSON.stringify(root)}, 'tokscale') };
  `);
  fs.writeFileSync(path.join(mockPkg, 'src/shared/pricingCatalog.js'), `
    module.exports = {
      catalogsFresh: () => false,
      createPricingCatalogRefresher: () => ({ start() {}, stop() {}, whenIdle: () => Promise.resolve() })
    };
  `);
  // Mock usageRuntime
  fs.writeFileSync(path.join(mockPkg, 'src/shared/usage/usageRuntime.js'), `
    module.exports = { createUsageRuntime: (options) => ({ captured: options }) };
  `);
  // Mock opencode session + goLimits
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/opencode/goLimits.js'), `
    module.exports = { discoverDbPaths: () => [${JSON.stringify(path.join(root, 'opencode.db'))}] };
  `);
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/opencode/session.js'), `
    let calls = 0;
    const queried = [];
    module.exports = {
      getStats: () => ({ calls, queried }),
      resolveSessionMetadata(sessionIds) {
        calls += 1;
        const arr = [...sessionIds];
        queried.push(arr);
        const m = new Map();
        for (const id of arr) if (id !== 'missing') m.set(id, { title: 't-' + id });
        return m;
      }
    };
  `);

  // Create fake pricing catalog files containing non-JSON content (size > 16) -> proves statSync-only (zero JSON.parse!)
  const cacheDir = path.join(root, 'tokscale/cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const f of ['pricing-litellm.json', 'pricing-openrouter.json', 'pricing-models-dev.json']) {
    fs.writeFileSync(path.join(cacheDir, f), 'NOT_JSON_BUT_SIZE_OVER_16_BYTES_FRESH');
  }
  // Create a dummy opencode.db
  fs.writeFileSync(path.join(root, 'opencode.db'), 'dummy-db-v1');

  const script = `
    const fs = require('node:fs');
    const path = require('node:path');
    const assert = require('node:assert/strict');
    const { createCursorUsageSource } = require('token-monitor/src/shared/providers/cursor/usageSource');
    const pricing = require('token-monitor/src/shared/pricingCatalog');
    const { createUsageRuntime } = require('token-monitor/src/shared/usage/usageRuntime');
    const opencode = require('token-monitor/src/shared/providers/opencode/session');

    (async () => {
      // 1. Cursor patch checks
      let onChangeCalls = 0, syncCalls = 0;
      const csrc = createCursorUsageSource({
        onChange: () => { onChangeCalls += 1; },
        sync: async () => { syncCalls += 1; return true; }
      });
      await csrc.ensureContext({ day: '2026-12-10' });
      assert.equal(onChangeCalls, 0, 'duplicate onChange during rev 0 ensureContext must be suppressed');
      csrc.triggerFalseChange();
      assert.equal(onChangeCalls, 0, 'onChange({ changed: false }) must be ignored');
      csrc.triggerTrueChange();
      assert.equal(onChangeCalls, 1, 'real changed: true after init must fire');
      assert.equal(await csrc.runSync(), false, 'sync must short-circuit to false when no Cursor files exist');
      assert.equal(syncCalls, 0);

      // 2. Pricing catalog refresher checks (stat-only, hourly poll, suppresses onUpdate)
      assert.equal(pricing.catalogsFresh({}, Date.now()), true);
      const delays = [];
      let refreshCount = 0, updateCount = 0;
      const refresher = pricing.createPricingCatalogRefresher({
        refresh: async () => { refreshCount += 1; },
        onUpdate: async () => { updateCount += 1; }
      }, {
        setTimeout: (fn, delay) => { delays.push(delay); if (delays.length === 1) fn(); return { unref() {} }; },
        clearTimeout: () => {}
      });
      refresher.start();
      await refresher.whenIdle();
      assert.equal(refreshCount, 0, 'fresh statSync catalogs must skip refresh');
      assert.equal(delays[1], 3600000, 'fresh poll interval must be 1h (not 60s)');
      // Now make one file stale -> refresh runs, but onUpdate is suppressed!
      const staleTime = (Date.now() - 25 * 3600 * 1000) / 1000;
      fs.utimesSync(path.join(${JSON.stringify(cacheDir)}, 'pricing-litellm.json'), staleTime, staleTime);
      const refresher2 = pricing.createPricingCatalogRefresher({
        refresh: async () => { refreshCount += 1; },
        onUpdate: async () => { updateCount += 1; }
      }, {
        setTimeout: (fn, delay) => { if (delay === 0) fn(); return { unref() {} }; },
        clearTimeout: () => {}
      });
      refresher2.start();
      await refresher2.whenIdle();
      assert.equal(refreshCount, 1);
      assert.equal(updateCount, 0, 'out-of-band onUpdate full scan must be suppressed');

      // 3. usageRuntime disables nativeRanges & dailySessionSync by default
      const rt = createUsageRuntime({ nativeRangesEnabled: true, dailySessionSyncEnabled: true });
      assert.equal(rt.captured.nativeRangesEnabled, false);
      assert.equal(rt.captured.dailySessionSyncEnabled, false);

      // 4. opencode.db session metadata cache by (scope, dbStamp(main + -wal))
      const r1 = opencode.resolveSessionMetadata(new Set(['s1', 'missing']), { home: '/h', resolveProjects: false, deps: {} });
      assert.equal(r1.get('s1').title, 't-s1');
      assert.equal(r1.has('missing'), false);
      assert.equal(opencode.getStats().calls, 1);
      // Same IDs + unchanged DB -> 0 SQLite queries!
      const r2 = opencode.resolveSessionMetadata(new Set(['s1', 'missing']), { home: '/h', resolveProjects: false, deps: {} });
      assert.equal(r2.get('s1').title, 't-s1');
      assert.equal(opencode.getStats().calls, 1);
      // Add 1 unseen ID -> queries ONLY the unseen ID 's2'!
      const r3 = opencode.resolveSessionMetadata(new Set(['s1', 's2']), { home: '/h', resolveProjects: false, deps: {} });
      assert.equal(r3.get('s2').title, 't-s2');
      assert.equal(opencode.getStats().calls, 2);
      assert.deepEqual(opencode.getStats().queried[1], ['s2']);
      // Non-empty -wal write invalidates stamp -> re-queries!
      fs.writeFileSync(path.join(${JSON.stringify(root)}, 'opencode.db-wal'), 'wal-frame-bytes');
      opencode.resolveSessionMetadata(new Set(['s1']), { home: '/h', resolveProjects: false, deps: {} });
      assert.equal(opencode.getStats().calls, 3);
      console.log('runtime patches verified');
    })().catch((e) => { console.error(e); process.exitCode = 1; });
  `;

  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(emptyHome),
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /runtime patches verified/);
});

test('fetch interceptor preserves AGY costs on delta via latestHistoryDaily, converts idle deltas to heartbeats, and handles gzip + 415 fallback', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-wire-test-'));
  const home = path.join(root, 'home');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.copyFileSync(path.join(__dirname, 'agy-accounts.cjs'), path.join(root, 'agy-accounts.cjs'));
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN_MONITOR_DEVICE_NAME="Test Host"\n', { mode: 0o600 });

  // Mock token-monitor/src/shared/syncPayload so run.cjs wraps createSyncPayloadUploader
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/syncPayload.js'), `
    module.exports = {
      createSyncPayloadUploader() {
        return async (fetchFn, url, options) => {
          const response = await fetchFn(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(options.headers || {}) },
            body: JSON.stringify(options.wireBody)
          });
          return { response };
        };
      }
    };
  `);

  // Seed AGY CLI log + conversation DB under synthetic home
  const email = 'wire.cost@gmail.com';
  const convId = '99999999-9999-4999-8999-999999999999';
  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(convDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261210_100000.log'), [
    `I1210 10:00:00.000 1 a.go:1] applyAuthResult: email=${email}`,
    `I1210 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));

  const encodeVarint = (val) => {
    let v = BigInt(val); const out = [];
    while (v >= 0x80n) { out.push(Number((v & 0x7fn) | 0x80n)); v >>= 7n; }
    out.push(Number(v)); return Buffer.from(out);
  };
  const pbVarint = (fn, val) => Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);
  const pbBytes = (fn, buf) => { const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8'); return Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(b.length), b]); };
  const t1 = Math.floor(new Date(2026, 11, 10, 10, 5, 0).getTime() / 1000);
  const dbPath = path.join(convDir, `${convId}.db`);
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  db.prepare('INSERT INTO steps VALUES (?, ?)').run(1, pbBytes(1, pbVarint(1, t1)));
  const makeGen = (stepIndex, responseId, input, output) => {
    const usage = Buffer.concat([pbVarint(2, input), pbVarint(3, output), pbBytes(11, responseId)]);
    const kv = (k, v) => pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, v)]));
    return Buffer.concat([
      pbBytes(1, Buffer.concat([pbBytes(4, usage), pbBytes(19, 'gemini-4-neon'), kv('trajectory_source', 'CORTEX_TRAJECTORY_SOURCE_CLI'), kv('last_step_index', String(stepIndex))])),
      pbVarint(2, stepIndex)
    ]);
  };
  db.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(0, makeGen(1, 'r1', 10000, 2000));
  db.close();

  const script = `
    const http = require('node:http');
    const zlib = require('node:zlib');
    const assert = require('node:assert/strict');
    const { DatabaseSync } = require('node:sqlite');
    const { createSyncPayloadUploader } = require('token-monitor/src/shared/syncPayload');

    const received = [];
    let rejectGzipWith415 = false;
    let force409Once = false;
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const rawBuf = Buffer.concat(chunks);
        const enc = req.headers['content-encoding'] || '';
        if (rejectGzipWith415 && enc === 'gzip') {
          res.writeHead(415, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: 'unsupported_media_type' }));
        }
        const jsonBuf = enc === 'gzip' ? zlib.gunzipSync(rawBuf) : rawBuf;
        const body = JSON.parse(jsonBuf.toString('utf8'));
        received.push({
          url: req.url,
          enc,
          agyDeltaHeader: req.headers['x-token-usage-agy-delta'],
          rawBytes: rawBuf.length,
          body
        });
        if (force409Once) {
          force409Once = false;
          res.writeHead(409, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: 'upload_baseline_mismatch' }));
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          deviceId: body.deviceId || 'dev-1',
          upload: { version: 1, revision: 'rev-1' },
          capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1 }
        }));
      });
    });

    server.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      try {
        const upload = createSyncPayloadUploader();
        const historyDaily1 = [{
          date: '2026-12-10',
          tokens: 12000,
          cost: 2.4,
          perClient: { antigravity: { tokens: 12000, cost: 2.4 } },
          perModel: { 'gemini-4-neon': { tokens: 12000, cost: 2.4 } }
        }];

        // 1. Initial full /api/ingest (uncompressed; advertises capabilities)
        const r1 = await upload(fetch, base + '/api/ingest', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily1 } },
          wireBody: { deviceId: 'dev-1', history: { daily: historyDaily1 } }
        });
        const ack1 = await r1.response.json();
        assert.equal(ack1.ok, true, 'response body must not be consumed by capability inspection');
        assert.equal(received[0].url, '/api/ingest');
        assert.equal(received[0].enc, '');
        assert.equal(received[0].agyDeltaHeader, '1');
        assert.equal(received[0].body.displayName, 'Test Host');
        assert.equal(received[0].body.agyAccounts.daily.length, 1);
        const acctKey = Object.keys(received[0].body.agyAccounts.accounts)[0];
        assert.equal(received[0].body.agyAccounts.daily[0].accounts[acctKey].cost, 2.4);

        // 2. Idle delta (/updatedAt-only, no AGY/displayName change) -> converted to 64 B /api/ingest/heartbeat!
        const r2 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily1 } },
          wireBody: { deviceId: 'dev-1', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/updatedAt', value: '2026-12-10T10:10:00Z' }] }
        });
        assert.equal(r2.response.status, 200);
        assert.equal(received[1].url, '/api/ingest/heartbeat');
        assert.deepEqual(received[1].body, { deviceId: 'dev-1', baseRevision: 'rev-1' });
        assert.ok(received[1].rawBytes < 100, 'heartbeat body must be tiny');

        // 3. New AGY turn arrives -> delta attaches incremental agyAccounts with REAL cost scaled from latestHistoryDaily!
        const encodeVarint = (val) => {
          let v = BigInt(val); const out = [];
          while (v >= 0x80n) { out.push(Number((v & 0x7fn) | 0x80n)); v >>= 7n; }
          out.push(Number(v)); return Buffer.from(out);
        };
        const pbVarint = (fn, val) => Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);
        const pbBytes = (fn, buf) => { const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8'); return Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(b.length), b]); };
        const usage2 = Buffer.concat([pbVarint(2, 10000), pbVarint(3, 2000), pbBytes(11, 'r2')]);
        const kv = (k, v) => pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, v)]));
        const gen2 = Buffer.concat([
          pbBytes(1, Buffer.concat([pbBytes(4, usage2), pbBytes(19, 'gemini-4-neon'), kv('trajectory_source', 'CORTEX_TRAJECTORY_SOURCE_CLI'), kv('last_step_index', '2')])),
          pbVarint(2, 2)
        ]);
        const db2 = new DatabaseSync(${JSON.stringify(dbPath)});
        db2.prepare('INSERT INTO steps VALUES (?, ?)').run(2, pbBytes(1, pbVarint(1, ${t1} + 60)));
        db2.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(1, gen2);
        db2.close();
        const bumped = (Date.now() + 5000) / 1000;
        require('node:fs').utimesSync(${JSON.stringify(dbPath)}, bumped, bumped);

        const historyDaily2 = [{
          date: '2026-12-10',
          tokens: 24000,
          cost: 4.8,
          perClient: { antigravity: { tokens: 24000, cost: 4.8 } },
          perModel: { 'gemini-4-neon': { tokens: 24000, cost: 4.8 } }
        }];
        const r3 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily2 } },
          wireBody: {
            deviceId: 'dev-1',
            baseRevision: 'rev-1',
            patch: [{ op: 'replace', path: '/today/totalTokens', value: 24000, pad: 'x'.repeat(1400) }]
          }
        });
        assert.equal(r3.response.status, 200);
        assert.equal(received[2].url, '/api/ingest/delta');
        assert.equal(received[2].enc, 'gzip', 'delta >= 1024 B must be gzip-compressed once hubCaps.gzip === 1');
        assert.equal(Object.hasOwn(received[2].body, 'displayName'), false, 'unchanged displayName must be omitted on delta');
        assert.ok(received[2].body.agyAccounts, 'changed AGY day must attach sidecar agyAccounts on delta');
        assert.equal(received[2].body.agyAccounts.daily[0].accounts[acctKey].tokens, 24000);
        assert.equal(received[2].body.agyAccounts.daily[0].accounts[acctKey].cost, 4.8, 'delta AGY cost must scale from latestHistoryDaily, NOT 0!');

        // 4. Server rejects gzip with 415 -> automatic uncompressed retry & sticky fallback!
        rejectGzipWith415 = true;
        const r4 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily2 } },
          wireBody: { deviceId: 'dev-1', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/today/totalTokens', value: 25000, pad: 'y'.repeat(1400) }] }
        });
        assert.equal(r4.response.status, 200);
        assert.equal(received[3].enc, '', '415 must trigger automatic uncompressed retry');
        // Subsequent large delta must stay uncompressed without hitting 415 again (even though ACK still listed gzip: 1)
        const r5 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily2 } },
          wireBody: { deviceId: 'dev-1', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/today/totalTokens', value: 26000, pad: 'z'.repeat(1400) }] }
        });
        assert.equal(r5.response.status, 200);
        assert.equal(received[4].enc, '', 'sticky gzip fallback must stay uncompressed');

        // 5. 409 resets hubCaps, ackedAgyDayHashes & lastSentDisplayName so recovery full ingest resends everything
        force409Once = true;
        const r6 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily2 } },
          wireBody: { deviceId: 'dev-1', baseRevision: 'rev-1', patch: [] }
        });
        assert.equal(r6.response.status, 409);
        assert.equal(received[5].url, '/api/ingest/heartbeat');
        // Next delta after 409 (if hubCaps cleared, must NOT convert to heartbeat and MUST resend displayName & agyAccounts!)
        const r7 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-1', history: { daily: historyDaily2 } },
          wireBody: { deviceId: 'dev-1', baseRevision: 'rev-1', patch: [] }
        });
        assert.equal(r7.response.status, 200);
        assert.equal(received[6].url, '/api/ingest/delta', '409 must clear hubCaps.heartbeat');
        assert.equal(received[6].body.displayName, 'Test Host', '409 must clear lastSentDisplayName');
        assert.equal(received[6].body.agyAccounts.daily.length, 1, '409 must clear ackedAgyDayHashes');

        console.log('wire protocol verified');
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;

  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home, { TZ: 'Asia/Shanghai' }),
    encoding: 'utf8', timeout: 15000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /wire protocol verified/);
});

test('fetch interceptor attaches quotaWindows on /api/ingest and capability-gated /api/ingest/delta while preserving idle heartbeats', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-quota-wire-test-'));
  const home = path.join(root, 'home');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.copyFileSync(path.join(__dirname, 'agy-accounts.cjs'), path.join(root, 'agy-accounts.cjs'));
  fs.copyFileSync(path.join(__dirname, 'quota-windows.cjs'), path.join(root, 'quota-windows.cjs'));

  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/syncPayload.js'), `
    module.exports = {
      createSyncPayloadUploader() {
        return async (fetchFn, url, options) => {
          const response = await fetchFn(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(options.headers || {}) },
            body: JSON.stringify(options.wireBody)
          });
          return { response };
        };
      }
    };
  `);

  // Seed Codex session under isolated home
  const nowSec = Math.floor(Date.now() / 1000);
  const resetSec = nowSec + 3 * 86400;
  const ev1Iso = new Date((nowSec - 600) * 1000).toISOString();
  const ev2Iso = new Date((nowSec - 60) * 1000).toISOString();
  const codexSessDir = path.join(home, '.codex', 'sessions', '2026', '12');
  fs.mkdirSync(codexSessDir, { recursive: true });
  const codexFile = path.join(codexSessDir, 'rollout-wire.jsonl');
  fs.writeFileSync(codexFile, [
    JSON.stringify({ type: 'session_meta', timestamp: ev1Iso, payload: { creator_account_id: '11111111-2222-3333-4444-555555555555' } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: ev1Iso,
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 10000, cached_input_tokens: 5000, output_tokens: 500, total_tokens: 10500 },
          last_token_usage: { input_tokens: 10000, cached_input_tokens: 5000, output_tokens: 500, total_tokens: 10500 }
        },
        rate_limits: {
          limit_id: 'codex',
          limit_name: null,
          primary: { used_percent: 25, window_minutes: 10080, resets_at: resetSec },
          secondary: null,
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');

  const script = `
    const fs = require('node:fs');
    const http = require('node:http');
    const zlib = require('node:zlib');
    const assert = require('node:assert/strict');
    const { createSyncPayloadUploader } = require('token-monitor/src/shared/syncPayload');

    const received = [];
    let advertiseQuotaCap = 1;
    let force409Once = false;
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const rawBuf = Buffer.concat(chunks);
        const enc = req.headers['content-encoding'] || '';
        const jsonBuf = enc === 'gzip' ? zlib.gunzipSync(rawBuf) : rawBuf;
        const body = JSON.parse(jsonBuf.toString('utf8'));
        received.push({ url: req.url, body });
        if (force409Once) {
          force409Once = false;
          res.writeHead(409, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: 'upload_baseline_mismatch' }));
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          deviceId: body.deviceId || 'dev-q',
          upload: { version: 1, revision: 'rev-1' },
          capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: advertiseQuotaCap }
        }));
      });
    });

    server.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      try {
        const upload = createSyncPayloadUploader();
        const today = new Date().toISOString().slice(0, 10);
        const daily1 = [{ date: today, tokens: 10500, cost: 1.5, perClient: { codex: { tokens: 10500, cost: 1.5 } } }];

        // 1. Initial /api/ingest attaches quotaWindows immediately (important for --once!)
        const r1 = await upload(fetch, base + '/api/ingest', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', history: { daily: daily1 } }
        });
        assert.equal(r1.response.status, 200);
        assert.ok(received[0].body.quotaWindows, 'initial /api/ingest must attach quotaWindows');
        assert.equal(received[0].body.quotaWindows.windows.length, 1);
        assert.equal(received[0].body.quotaWindows.windows[0].pts[0][1], 250);
        assert.equal(JSON.stringify(received[0].body.quotaWindows).includes('11111111-2222'), false);

        // 2. Idle delta with unchanged Codex file -> zero quotaWindows, converted to /api/ingest/heartbeat!
        const r2 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/updatedAt', value: new Date().toISOString() }] }
        });
        assert.equal(r2.response.status, 200);
        assert.equal(received[1].url, '/api/ingest/heartbeat', 'idle delta with unchanged quota window must convert to heartbeat');

        // 3. Append new Codex turn -> /api/ingest/delta attaches updated quotaWindows!
        fs.appendFileSync(${JSON.stringify(codexFile)}, JSON.stringify({
          type: 'event_msg',
          timestamp: ${JSON.stringify(ev2Iso)},
          payload: {
            type: 'token_count',
            info: {
              total_token_usage: { input_tokens: 20000, cached_input_tokens: 10000, output_tokens: 1000, total_tokens: 21000 },
              last_token_usage: { input_tokens: 10000, cached_input_tokens: 5000, output_tokens: 500, total_tokens: 10500 }
            },
            rate_limits: {
              limit_id: 'codex',
              limit_name: null,
              primary: { used_percent: 42, window_minutes: 10080, resets_at: ${resetSec} },
              secondary: null,
              plan_type: 'pro'
            }
          }
        }) + '\\n');
        const bumped = (Date.now() + 5000) / 1000;
        fs.utimesSync(${JSON.stringify(codexFile)}, bumped, bumped);

        const r3 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/updatedAt', value: new Date().toISOString() }] }
        });
        assert.equal(r3.response.status, 200);
        assert.equal(received[2].url, '/api/ingest/delta', 'changed quota window must send delta (not heartbeat)');
        assert.ok(received[2].body.quotaWindows);
        assert.equal(received[2].body.quotaWindows.windows[0].pts.at(-1)[1], 420);
        assert.equal(received[2].body.quotaWindows.windows[0].tokens, 21000);

        // 4. Next idle delta after ACK -> back to /api/ingest/heartbeat!
        const r4 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', baseRevision: 'rev-1', patch: [] }
        });
        assert.equal(r4.response.status, 200);
        assert.equal(received[3].url, '/api/ingest/heartbeat');

        // 5. 409 resets hubCaps.quotaWindows & ackedQuotaWindowHashes; recovery /api/ingest resends quotaWindows
        force409Once = true;
        const r5 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', baseRevision: 'rev-1', patch: [] }
        });
        assert.equal(r5.response.status, 409);

        // Delta while hubCaps.quotaWindows === 0 must NOT attach quotaWindows
        advertiseQuotaCap = 0;
        const r6 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', baseRevision: 'rev-1', patch: [] }
        });
        assert.equal(r6.response.status, 200);
        assert.equal(Object.hasOwn(received[5].body, 'quotaWindows'), false, 'delta without hubCaps.quotaWindows must omit quotaWindows');

        // Full recovery /api/ingest resends quotaWindows
        const r7 = await upload(fetch, base + '/api/ingest', {
          summary: { deviceId: 'dev-q', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-q', history: { daily: daily1 } }
        });
        assert.equal(r7.response.status, 200);
        assert.ok(received[6].body.quotaWindows);

        console.log('quota wire verified');
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;

  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home, { TZ: 'Asia/Shanghai', TOKEN_MONITOR_QUOTA_LIVE_PROBES: '0' }),
    encoding: 'utf8', timeout: 15000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /quota wire verified/);
});

test('fetch interceptor attaches x-token-usage-client-version on /api/ingest, /api/ingest/delta, and /api/ingest/heartbeat', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-client-ver-test-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.copyFileSync(path.join(__dirname, 'agy-accounts.cjs'), path.join(root, 'agy-accounts.cjs'));
  fs.copyFileSync(path.join(__dirname, 'updater.cjs'), path.join(root, 'updater.cjs'));

  const updater = require(path.join(root, 'updater.cjs'));
  const expectedVersion = updater.computeLocalClientVersion(root);
  assert.match(expectedVersion, /^[0-9a-f]{16}$/);

  const script = `
    const http = require('node:http');
    const zlib = require('node:zlib');
    const assert = require('node:assert/strict');
    const expected = ${JSON.stringify(expectedVersion)};
    const received = [];
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        const enc = req.headers['content-encoding'] || '';
        const body = JSON.parse((enc === 'gzip' ? zlib.gunzipSync(raw) : raw).toString('utf8'));
        received.push({
          url: req.url,
          enc,
          clientVersion: req.headers['x-token-usage-client-version']
        });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          deviceId: body.deviceId || 'dev-ver',
          upload: { version: 1, revision: 'rev-1' },
          capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1 }
        }));
      });
    });
    server.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      try {
        // 1. POST /api/ingest
        const r1 = await fetch(base + '/api/ingest', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ deviceId: 'dev-ver', total: 100 })
        });
        assert.equal(r1.status, 200);
        await r1.json();

        // 2. Non-idle POST /api/ingest/delta (large enough to also exercise gzip header preservation)
        const r2 = await fetch(base + '/api/ingest/delta', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            deviceId: 'dev-ver',
            baseRevision: 'rev-1',
            patch: [{ op: 'replace', path: '/today/totalTokens', value: 200, pad: 'p'.repeat(1400) }]
          })
        });
        assert.equal(r2.status, 200);
        await r2.json();

        // 3. Idle POST /api/ingest/delta -> converted to /api/ingest/heartbeat
        const r3 = await fetch(base + '/api/ingest/delta', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            deviceId: 'dev-ver',
            baseRevision: 'rev-1',
            patch: [{ op: 'replace', path: '/updatedAt', value: '2026-12-14T00:00:00Z' }]
          })
        });
        assert.equal(r3.status, 200);
        await r3.json();

        // 4. Direct POST /api/ingest/heartbeat
        const r4 = await fetch(base + '/api/ingest/heartbeat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ deviceId: 'dev-ver', baseRevision: 'rev-1' })
        });
        assert.equal(r4.status, 200);
        await r4.json();

        // 5. Unrelated endpoint must NOT receive client version header
        const r5 = await fetch(base + '/unrelated', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ hello: 'world' })
        });
        assert.equal(r5.status, 200);
        await r5.json();

        assert.equal(received.length, 5);
        assert.equal(received[0].url, '/api/ingest');
        assert.equal(received[0].clientVersion, expected);
        assert.equal(received[1].url, '/api/ingest/delta');
        assert.equal(received[1].enc, 'gzip');
        assert.equal(received[1].clientVersion, expected);
        assert.equal(received[2].url, '/api/ingest/heartbeat');
        assert.equal(received[2].clientVersion, expected);
        assert.equal(received[3].url, '/api/ingest/heartbeat');
        assert.equal(received[3].clientVersion, expected);
        assert.equal(received[4].url, '/unrelated');
        assert.equal(received[4].clientVersion, undefined);
        console.log('client version header verified');
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;

  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home, { TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED: '0', TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED: '0' }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /client version header verified/);

  // Also verify single-process run.cjs --once sends the version header even when TOKEN_MONITOR_AUTO_UPDATE=0
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(mockPkg, 'src/agent'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'scripts/ensure-vendored-tokscale.js'), 'module.exports = { ensureVendoredTokscale: async () => ({ status: "ok" }) };\n');
  fs.writeFileSync(path.join(mockPkg, 'src/agent/agent.js'), `
    const http = require('node:http');
    const assert = require('node:assert/strict');
    const seen = [];
    const srv = http.createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        seen.push({ url: req.url, ver: req.headers['x-token-usage-client-version'] });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, deviceId: 'sp-dev', upload: { version: 1, revision: 'r1' }, capabilities: { heartbeat: 1 } }));
      });
    });
    srv.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + srv.address().port;
      try {
        await (await fetch(base + '/api/ingest', { method: 'POST', body: JSON.stringify({ deviceId: 'sp-dev' }) })).json();
        await (await fetch(base + '/api/ingest/delta', { method: 'POST', body: JSON.stringify({ deviceId: 'sp-dev', baseRevision: 'r1', patch: [] }) })).json();
        console.log(JSON.stringify(seen));
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        srv.close();
      }
    });
  `);

  const spRes = spawnSync(process.execPath, [path.join(root, 'run.cjs'), '--once'], {
    cwd: root,
    env: isolatedHomeEnv(home, {
      TOKEN_MONITOR_AUTO_UPDATE: '0',
      TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED: '0',
      TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED: '0'
    }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.equal(spRes.status, 0, spRes.stderr);
  const spSeen = JSON.parse(spRes.stdout.trim());
  assert.deepEqual(spSeen, [
    { url: '/api/ingest', ver: expectedVersion },
    { url: '/api/ingest/heartbeat', ver: expectedVersion }
  ]);
});

test('run.cjs wires Codex daily attribution + AGY plans into /api/ingest, /api/ingest/delta, and --accounts without duplicate scans', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-codex-agy-wire-'));
  const home = path.join(root, 'home');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.copyFileSync(path.join(__dirname, 'agy-accounts.cjs'), path.join(root, 'agy-accounts.cjs'));
  fs.copyFileSync(path.join(__dirname, 'quota-windows.cjs'), path.join(root, 'quota-windows.cjs'));

  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/syncPayload.js'), `
    module.exports = {
      createSyncPayloadUploader() {
        return async (fetchFn, url, options) => {
          const response = await fetchFn(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(options.headers || {}) },
            body: JSON.stringify(options.wireBody)
          });
          return { response };
        };
      }
    };
  `);

  const qw = require(path.join(root, 'quota-windows.cjs'));
  const agy = require(path.join(root, 'agy-accounts.cjs'));

  // Seed AGY CLI log + DB + pre-existing quota-windows-state.json with known AGY plan
  const agyEmail = 'wire.ultra@gmail.com';
  const agyKey = agy.accountKeyForEmail(agyEmail);
  const convId = 'cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd';
  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(convDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261214_100000.log'), [
    `I1214 10:00:00.000 1 a.go:1] applyAuthResult: email=${agyEmail}`,
    `I1214 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));
  const encodeVarint = (val) => {
    let v = BigInt(val); const out = [];
    while (v >= 0x80n) { out.push(Number((v & 0x7fn) | 0x80n)); v >>= 7n; }
    out.push(Number(v)); return Buffer.from(out);
  };
  const pbVarint = (fn, val) => Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);
  const pbBytes = (fn, buf) => { const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8'); return Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(b.length), b]); };
  const tDaySec = Math.floor(new Date(2026, 11, 14, 10, 5, 0).getTime() / 1000);
  const db = new DatabaseSync(path.join(convDir, `${convId}.db`));
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  db.prepare('INSERT INTO steps VALUES (?, ?)').run(1, pbBytes(1, pbVarint(1, tDaySec)));
  const usage = Buffer.concat([pbVarint(2, 8000), pbVarint(3, 2000), pbBytes(11, 'wire-agy-1')]);
  const kv = (k, v) => pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, v)]));
  db.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(0, Buffer.concat([
    pbBytes(1, Buffer.concat([pbBytes(4, usage), pbBytes(19, 'gemini-4-neon'), kv('trajectory_source', 'CORTEX_TRAJECTORY_SOURCE_CLI'), kv('last_step_index', '1')])),
    pbVarint(2, 1)
  ]));
  db.close();

  const stateDir = path.join(root, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'quota-windows-state.json'), JSON.stringify({
    version: 1,
    accounts: { [agyKey]: { provider: 'antigravity', hint: 'wi***ra@gmail.com', plan: 'Google AI Ultra', lastSeenSec: tDaySec } },
    windows: [],
    log429Cache: {}
  }));

  // Seed Codex auth.json + session JSONL on 2026-12-14
  const codexUuid = 'eeeeeeee-ffff-4eee-8fff-eeeeeeeeeeee';
  const codexKey = qw.codexAccountKey(codexUuid);
  const codexHome = path.join(home, '.codex');
  const codexSessDir = path.join(codexHome, 'sessions', '2026', '12');
  fs.mkdirSync(codexSessDir, { recursive: true });
  const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({
    email: 'wire.codex@example.com',
    'https://api.openai.com/auth': { chatgpt_account_id: codexUuid, chatgpt_plan_type: 'pro' }
  })).toString('base64url');
  fs.writeFileSync(path.join(codexHome, 'auth.json'), JSON.stringify({
    auth_mode: 'chatgpt',
    tokens: { account_id: codexUuid, id_token: `${h}.${p}.sig` }
  }));
  const codexFile = path.join(codexSessDir, 'rollout-codex-day.jsonl');
  fs.writeFileSync(codexFile, [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-12-14T02:00:00Z', payload: { creator_account_id: codexUuid } }),
    JSON.stringify({ type: 'event_msg', timestamp: '2026-12-14T02:00:01Z', payload: { type: 'thread_settings_applied', thread_settings: { model: 'gpt-6.2-sol' } } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: '2026-12-14T02:05:00Z',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 9000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 10000 },
          last_token_usage: { input_tokens: 9000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 10000 }
        },
        rate_limits: null
      }
    })
  ].join('\n') + '\n');

  const script = `
    const fs = require('node:fs');
    const http = require('node:http');
    const zlib = require('node:zlib');
    const assert = require('node:assert/strict');
    const { createSyncPayloadUploader } = require('token-monitor/src/shared/syncPayload');

    const received = [];
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        const enc = req.headers['content-encoding'] || '';
        const body = JSON.parse((enc === 'gzip' ? zlib.gunzipSync(raw) : raw).toString('utf8'));
        received.push({ url: req.url, body });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          deviceId: body.deviceId || 'dev-mix',
          upload: { version: 1, revision: 'rev-1' },
          capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1 }
        }));
      });
    });

    server.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      try {
        const upload = createSyncPayloadUploader();
        const daily1 = [{
          date: '2026-12-14',
          tokens: 20000,
          cost: 5.5,
          perClient: { antigravity: { tokens: 10000, cost: 3.0 }, codex: { tokens: 10000, cost: 2.5 } },
          perModel: { 'gemini-4-neon': { tokens: 10000, cost: 3.0 }, 'gpt-6.2-sol': { tokens: 10000, cost: 2.5 } }
        }];

        // 1. Full /api/ingest merges AGY (with plan) + Codex (with plan, hint, cost)
        const r1 = await upload(fetch, base + '/api/ingest', {
          summary: { deviceId: 'dev-mix', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-mix', history: { daily: daily1 } }
        });
        assert.equal(r1.response.status, 200);
        const aa1 = received[0].body.agyAccounts;
        assert.ok(aa1);
        assert.equal(aa1.accounts[${JSON.stringify(agyKey)}].provider, 'antigravity');
        assert.equal(aa1.accounts[${JSON.stringify(agyKey)}].plan, 'Google AI Ultra');
        assert.equal(aa1.accounts[${JSON.stringify(codexKey)}].provider, 'codex');
        assert.equal(aa1.accounts[${JSON.stringify(codexKey)}].plan, 'Pro');
        assert.equal(aa1.accounts[${JSON.stringify(codexKey)}].hint, 'wi***ex@example.com');
        const d1 = aa1.daily.find((d) => d.date === '2026-12-14');
        assert.equal(d1.accounts[${JSON.stringify(agyKey)}].cost, 3.0);
        assert.equal(d1.accounts[${JSON.stringify(codexKey)}].tokens, 10000);
        assert.equal(d1.accounts[${JSON.stringify(codexKey)}].cost, 2.5);

        // 2. Idle delta converts to /api/ingest/heartbeat
        const r2 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-mix', history: { daily: daily1 } },
          wireBody: { deviceId: 'dev-mix', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/updatedAt', value: '2026-12-14T03:00:00Z' }] }
        });
        assert.equal(r2.response.status, 200);
        assert.equal(received[1].url, '/api/ingest/heartbeat');

        // 3. Append new Codex turn (rate_limits: null) -> delta emits updated agyAccounts with scaled Codex cost!
        fs.appendFileSync(${JSON.stringify(codexFile)}, JSON.stringify({
          type: 'event_msg',
          timestamp: '2026-12-14T02:30:00Z',
          payload: {
            type: 'token_count',
            info: {
              total_token_usage: { input_tokens: 18000, cached_input_tokens: 0, output_tokens: 2000, total_tokens: 20000 },
              last_token_usage: { input_tokens: 9000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 10000 }
            },
            rate_limits: null
          }
        }) + '\\n');
        const bumped = (Date.now() + 5000) / 1000;
        fs.utimesSync(${JSON.stringify(codexFile)}, bumped, bumped);

        const daily2 = [{
          date: '2026-12-14',
          tokens: 30000,
          cost: 8.0,
          perClient: { antigravity: { tokens: 10000, cost: 3.0 }, codex: { tokens: 20000, cost: 5.0 } },
          perModel: { 'gemini-4-neon': { tokens: 10000, cost: 3.0 }, 'gpt-6.2-sol': { tokens: 20000, cost: 5.0 } }
        }];
        const r3 = await upload(fetch, base + '/api/ingest/delta', {
          summary: { deviceId: 'dev-mix', history: { daily: daily2 } },
          wireBody: { deviceId: 'dev-mix', baseRevision: 'rev-1', patch: [{ op: 'replace', path: '/updatedAt', value: '2026-12-14T03:10:00Z' }] }
        });
        assert.equal(r3.response.status, 200);
        assert.equal(received[2].url, '/api/ingest/delta');
        const d3 = received[2].body.agyAccounts.daily[0];
        assert.equal(d3.accounts[${JSON.stringify(codexKey)}].tokens, 20000);
        assert.equal(d3.accounts[${JSON.stringify(codexKey)}].cost, 5.0);
        assert.equal(d3.accounts[${JSON.stringify(agyKey)}].tokens, 10000);

        console.log('codex+agy wire verified');
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;

  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home, { TZ: 'Asia/Shanghai', TOKEN_MONITOR_QUOTA_LIVE_PROBES: '0' }),
    encoding: 'utf8',
    timeout: 15000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /codex\+agy wire verified/);

  // Verify --accounts --json lists both AGY and Codex accounts with provider, hint, and plan
  const acctRes = spawnSync(process.execPath, [path.join(root, 'run.cjs'), '--accounts', '--json'], {
    cwd: root,
    env: isolatedHomeEnv(home, { TZ: 'Asia/Shanghai' }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.equal(acctRes.status, 0, acctRes.stderr);
  const rows = JSON.parse(acctRes.stdout.trim());
  const agyRow = rows.find((r) => r.accountKey === agyKey);
  const codexRow = rows.find((r) => r.accountKey === codexKey);
  assert.ok(agyRow && codexRow);
  assert.equal(agyRow.provider, 'antigravity');
  assert.equal(agyRow.plan, 'Google AI Ultra');
  assert.equal(codexRow.provider, 'codex');
  assert.equal(codexRow.plan, 'Pro');
  assert.equal(codexRow.hint, 'wi***ex@example.com');
  assert.equal(codexRow.tokens, 20000);
});

test('run.cjs runs collectQuotaWindowsPayload before agy.enrichIngestPayload so freshly probed AGY plans attach on first /api/ingest', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-qw-order-'));
  const home = path.join(root, 'home');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.copyFileSync(path.join(__dirname, 'agy-accounts.cjs'), path.join(root, 'agy-accounts.cjs'));
  fs.copyFileSync(path.join(__dirname, 'quota-windows.cjs'), path.join(root, 'quota-windows.cjs'));

  const agyEmail = 'first.probe.pro@gmail.com';
  const agy = require(path.join(root, 'agy-accounts.cjs'));
  const agyKey = agy.accountKeyForEmail(agyEmail);

  const oauthDir = path.join(home, '.gemini', 'antigravity-cli');
  fs.mkdirSync(oauthDir, { recursive: true });
  fs.writeFileSync(path.join(oauthDir, 'antigravity-oauth-token'), JSON.stringify({
    token: { access_token: 'tok-order', refresh_token: 'ref-order', expiry: '2026-12-20T00:00:00Z' },
    id_token_email: agyEmail
  }));

  // Mock token-monitor oauth & probe helpers: OAuth returns Pro with resetTime: null (0 windows)
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared/providers/antigravity'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/antigravity/oauth.js'), `
    module.exports = {
      _officialOAuthClient: () => ({ clientId: 'cid', clientSecret: 'csec' }),
      async fetchRemoteSnapshot(account) {
        return {
          accountEmail: account.accountEmail,
          accountPlan: 'Pro',
          windows: [{ kind: 'session', name: 'Gemini 5-hour', remainingFraction: 1.0, resetTime: null }]
        };
      }
    };
  `);
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/antigravity/probe.js'), `
    module.exports = { async probe() { return null; } };
  `);

  const script = `
    const http = require('node:http');
    const assert = require('node:assert/strict');
    const received = [];
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        received.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, deviceId: 'dev-order', upload: { version: 1, revision: 'r1' }, capabilities: { quotaWindows: 1 } }));
      });
    });
    server.listen(0, '127.0.0.1', async () => {
      try {
        const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/ingest', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ deviceId: 'dev-order', history: { daily: [] } })
        });
        assert.equal(res.status, 200);
        const body = received[0];
        assert.ok(body.agyAccounts, 'agyAccounts must be attached on first /api/ingest');
        assert.equal(body.agyAccounts.accounts[${JSON.stringify(agyKey)}].plan, 'Pro');
        assert.ok(body.agyAccounts.accounts[${JSON.stringify(agyKey)}].planUpdatedAt);
        assert.equal(Object.hasOwn(body, 'quotaWindows'), false, '0 extractable windows omits quotaWindows');
        console.log('first-upload plan order verified');
      } catch (e) {
        console.error(e);
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;

  const res = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: isolatedHomeEnv(home, { TZ: 'Asia/Shanghai' }),
    encoding: 'utf8',
    timeout: 15000
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /first-upload plan order verified/);
});
