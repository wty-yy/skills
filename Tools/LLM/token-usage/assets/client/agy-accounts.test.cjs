'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const agy = require('./agy-accounts.cjs');

// Tiny protobuf encoder for synthetic Antigravity .db tests
function encodeVarint(val) {
  let v = BigInt(val);
  const out = [];
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  out.push(Number(v));
  return Buffer.from(out);
}
function pbVarint(fn, val) { return Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]); }
function pbBytes(fn, buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8');
  return Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(b.length), b]);
}
function pbStepMetadata(tsSec) {
  return pbBytes(1, pbVarint(1, tsSec));
}
function pbGenMetadata({ stepIndex, responseId, modelId, rootCascadeId, input, output, cacheRead, cacheWrite, source = 'CORTEX_TRAJECTORY_SOURCE_CLI' }) {
  const usage = Buffer.concat([
    pbVarint(2, input),
    pbVarint(3, output),
    pbVarint(4, cacheWrite),
    pbVarint(5, cacheRead),
    pbBytes(11, responseId)
  ]);
  const kv = (k, v) => pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, v)]));
  const modelParts = [
    pbBytes(4, usage),
    pbBytes(19, modelId),
    kv('trajectory_source', source),
    kv('last_step_index', String(stepIndex))
  ];
  if (rootCascadeId) modelParts.push(kv('root_cascade_id', rootCascadeId));
  return Buffer.concat([
    pbBytes(1, Buffer.concat(modelParts)),
    pbVarint(2, stepIndex)
  ]);
}

function createConvDb(filePath, steps, gens, { wal = false } = {}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  if (wal) db.exec('PRAGMA journal_mode=WAL;');
  db.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  const insStep = db.prepare('INSERT OR REPLACE INTO steps (idx, metadata) VALUES (?, ?)');
  for (const [idx, tsSec] of steps) insStep.run(idx, pbStepMetadata(tsSec));
  const insGen = db.prepare('INSERT OR REPLACE INTO gen_metadata (idx, data) VALUES (?, ?)');
  gens.forEach((g, i) => insGen.run(i, pbGenMetadata(g)));
  db.close();
}

function createIdeStateDb(filePath, email) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec('CREATE TABLE IF NOT EXISTS ItemTable (key TEXT PRIMARY KEY, value TEXT);');
  db.prepare("INSERT OR REPLACE INTO ItemTable (key, value) VALUES ('antigravityAuthStatus', ?)")
    .run(JSON.stringify({ name: 'Test User', email }));
  db.close();
}

test('normalizes emails deterministically and never leaks raw email in hints', () => {
  const k1 = agy.accountKeyForEmail('Alice.One@GoogleMail.COM ');
  const k2 = agy.accountKeyForEmail('alice.one@gmail.com');
  assert.equal(k1, k2);
  assert.match(k1, /^agy_[0-9a-f]{12}$/);
  const hint = agy.maskEmailHint('alice.one@gmail.com');
  assert.equal(hint, 'a***e@g***');
  assert.equal(hint.includes('gmail'), false);
  assert.equal(hint.includes('alice'), false);
});

test('splits concurrent agy + agy2 profiles, same-conversation switches, and subagent root_cascade_id', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-multi-test-'));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));

  const emailA = 'family.alpha@gmail.com';
  const emailB = 'personal.beta@gmail.com';
  const keyA = agy.accountKeyForEmail(emailA);
  const keyB = agy.accountKeyForEmail(emailB);

  const convShared = '11111111-1111-4111-8111-111111111111';
  const convSubagent = '22222222-2222-4222-8222-222222222222';

  // agy1 log: runs convShared on 2026-12-10 10:00..10:10 under emailA
  const logDir1 = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir1, { recursive: true });
  fs.writeFileSync(path.join(logDir1, 'cli-20261210_100000.log'), [
    `I1210 10:00:01.100 1 common.go:529] Resuming conversation ${convShared}`,
    `I1210 10:00:01.200 1 server_oauth.go:303] applyAuthResult: email=${emailA}, authMethod=consumer, quotaProject=`,
    `I1210 10:05:00.000 1 server.go:2016] Sending user message to conversation ${convShared} (items=1)`
  ].join('\n'));

  // agy2 (~/.agy2-home) log: resumes THE SAME convShared on 2026-12-10 14:00..14:10 under emailB
  const logDir2 = path.join(home, '.agy2-home', '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir2, { recursive: true });
  fs.writeFileSync(path.join(logDir2, 'cli-20261210_140000.log'), [
    `I1210 14:00:01.100 1 common.go:529] Resuming conversation ${convShared}`,
    `I1210 14:00:01.200 1 server_oauth.go:303] applyAuthResult: email=${emailB}, authMethod=consumer, quotaProject=`,
    `I1210 14:05:00.000 1 server.go:2016] Sending user message to conversation ${convShared} (items=1)`
  ].join('\n'));

  // Conversation DBs live in shared ~/.gemini/antigravity-cli/conversations/
  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  const t1 = Math.floor(new Date(2026, 11, 10, 10, 3, 0).getTime() / 1000);
  const t2 = Math.floor(new Date(2026, 11, 10, 14, 3, 0).getTime() / 1000);
  createConvDb(path.join(convDir, `${convShared}.db`), [[1, t1], [2, t2]], [
    { stepIndex: 1, responseId: 'resp-a1', modelId: 'gemini-4-neon', input: 10000, output: 2000, cacheRead: 88000, cacheWrite: 0 },
    { stepIndex: 2, responseId: 'resp-b1', modelId: 'gemini-4-neon', input: 20000, output: 4000, cacheRead: 176000, cacheWrite: 0 }
  ]);
  // Subagent conversation NOT directly in CLI logs, but links root_cascade_id -> convShared at t2 (Account B)
  createConvDb(path.join(convDir, `${convSubagent}.db`), [[1, t2 + 10]], [
    { stepIndex: 1, responseId: 'resp-b2', modelId: 'gemini-4-carbon', rootCascadeId: convShared, input: 5000, output: 1000, cacheRead: 44000, cacheWrite: 0 }
  ]);

  const ingestPayload = {
    deviceId: 'test-dev',
    history: {
      daily: [{
        date: '2026-12-10',
        tokens: 350000,
        cost: 3.5,
        perClient: { antigravity: { tokens: 350000, cost: 3.5 } },
        perModel: {
          'gemini-4-neon': { tokens: 300000, cost: 3.0 },
          'gemini-4-carbon': { tokens: 50000, cost: 0.5 }
        }
      }]
    }
  };

  const enriched = agy.enrichIngestPayload(ingestPayload, { homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai' });
  const serialized = JSON.stringify(enriched);
  assert.equal(serialized.includes(emailA), false, 'raw emailA must never appear in payload');
  assert.equal(serialized.includes(emailB), false, 'raw emailB must never appear in payload');

  assert.ok(enriched.agyAccounts, 'agyAccounts should be attached');
  assert.equal(enriched.agyAccounts.accounts[keyA].hint, 'f***a@g***');
  assert.equal(enriched.agyAccounts.accounts[keyB].hint, 'p***a@g***');

  const day = enriched.agyAccounts.daily.find((d) => d.date === '2026-12-10');
  assert.ok(day);
  assert.equal(day.accounts[keyA].tokens, 100000);
  assert.equal(day.accounts[keyB].tokens, 250000); // 200k + 50k subagent
  assert.equal(Math.round((day.accounts[keyA].cost + day.accounts[keyB].cost) * 100) / 100, 3.5);
  assert.equal(Math.round(day.accounts[keyA].cost * 100) / 100, 1.0);
  assert.equal(Math.round(day.accounts[keyB].cost * 100) / 100, 2.5);
});

test('tracks Antigravity IDE state.vscdb account switches across time without misattributing legacy sessions', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ide-test-'));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));

  const email1 = 'ide.first@gmail.com';
  const email2 = 'ide.second@gmail.com';
  const key1 = agy.accountKeyForEmail(email1);
  const key2 = agy.accountKeyForEmail(email2);

  const stateDb = path.join(home, '.config', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
  const cacheDir = path.join(home, '.config', 'tokscale', 'antigravity-cache', 'sessions');
  fs.mkdirSync(cacheDir, { recursive: true });

  const t0 = Date.UTC(2026, 11, 10, 2, 0, 0); // 10:00 CST (tracking starts)
  const tLegacy = Date.UTC(2026, 11, 8, 2, 0, 0); // 2 days earlier -> must stay unattributed
  const tAfter1 = t0 + 10 * 60 * 1000;
  const tSwitch = t0 + 60 * 60 * 1000;
  const tAfter2 = tSwitch + 10 * 60 * 1000;

  // Initial IDE login: email1 at t0
  createIdeStateDb(stateDb, email1);
  fs.utimesSync(stateDb, t0 / 1000, t0 / 1000);
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 });

  // Switch IDE login to email2 at tSwitch
  createIdeStateDb(stateDb, email2);
  fs.utimesSync(stateDb, tSwitch / 1000, tSwitch / 1000);
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: tSwitch + 5000 });

  // Write IDE session jsonl with legacy, email1, and email2 generations
  fs.writeFileSync(path.join(cacheDir, '33333333-3333-4333-8333-333333333333-abc.jsonl'), [
    JSON.stringify({ responseId: 'ide-old', modelId: 'gemini-4-neon', input: 1000, output: 200, cacheRead: 0, cacheWrite: 0, timestamp: new Date(tLegacy).toISOString() }),
    JSON.stringify({ responseId: 'ide-1', modelId: 'gemini-4-neon', input: 4000, output: 1000, cacheRead: 5000, cacheWrite: 0, timestamp: new Date(tAfter1).toISOString() }),
    JSON.stringify({ responseId: 'ide-2', modelId: 'gemini-4-neon', input: 8000, output: 2000, cacheRead: 10000, cacheWrite: 0, timestamp: new Date(tAfter2).toISOString() })
  ].join('\n'));

  const result = agy.buildAgyAccountsPayload({ history: { daily: [] } }, { homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai', nowMs: tAfter2 + 1000 });
  const dec8 = result.daily.find((d) => d.date === '2026-12-08');
  const dec10 = result.daily.find((d) => d.date === '2026-12-10');
  assert.equal(dec8.accounts.unattributed.tokens, 1200);
  assert.equal(dec10.accounts[key1].tokens, 10000);
  assert.equal(dec10.accounts[key2].tokens, 20000);
});

test('Lossless v2 cache round-trip, WAL stamp detection, and SQLite error non-poisoning', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-v2-test-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email = 'cache.v2@gmail.com';
  const key = agy.accountKeyForEmail(email);
  const convId = '44444444-4444-4444-8444-444444444444';
  const subId = '55555555-5555-4555-8555-555555555555';
  const brokenId = '66666666-6666-4666-8666-666666666666';

  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261210_110000.log'), [
    `I1210 11:00:01.000 1 server.go:10] applyAuthResult: email=${email}`,
    `I1210 11:00:02.000 1 server.go:20] Resuming conversation ${convId}`
  ].join('\n'));

  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  const t1 = Math.floor(new Date(2026, 11, 10, 11, 1, 0).getTime() / 1000);
  const mainDbPath = path.join(convDir, `${convId}.db`);
  const subDbPath = path.join(convDir, `${subId}.db`);
  const brokenDbPath = path.join(convDir, `${brokenId}.db`);

  createConvDb(mainDbPath, [[1, t1]], [
    { stepIndex: 1, responseId: 'very-long-response-id-for-v2-hashing', modelId: 'gemini-4-neon', input: 1000, output: 500, cacheRead: 2500, cacheWrite: 0 }
  ], { wal: true });
  createConvDb(subDbPath, [[1, t1 + 5]], [
    { stepIndex: 1, responseId: 'subagent-response-id', modelId: 'gemini-4-neon', rootCascadeId: convId, input: 400, output: 100, cacheRead: 500, cacheWrite: 0 }
  ]);
  // Corrupt/unreadable DB file -> parseConversationDb must return null and NEVER poison cache with []
  fs.writeFileSync(brokenDbPath, 'not-a-valid-sqlite-database-file');
  assert.equal(agy.parseConversationDb(brokenDbPath), null);

  const opts = { homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai' };
  const first = agy.buildAgyAccountsPayload({ history: { daily: [] } }, opts);
  assert.equal(first.daily.length, 1);
  assert.equal(first.daily[0].accounts[key].tokens, 5000);

  // Verify v2 cache structure on disk
  const cacheFile = path.join(stateDir, 'agy-account-cache.json');
  const rawCache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  assert.equal(rawCache.version, 2);
  assert.deepEqual(rawCache.models, ['gemini-4-neon']);
  assert.equal(rawCache.dbs[subDbPath].rootId, convId, 'rootCascadeId must be hoisted per DB');
  assert.equal(rawCache.dbs[mainDbPath].records[0][0].length, 10, 'respId must be hashed to 10-char base64url');
  assert.equal(rawCache.dbs[mainDbPath].records[0][1], t1, 'timestamp must be stored in integer epoch seconds');
  assert.equal(rawCache.dbs[mainDbPath].records[0][2], 0, 'model must reference shared string table index');
  assert.equal(Object.hasOwn(rawCache.dbs, brokenDbPath), false, 'failed SQLite read must NOT be cached as []');

  // Replace broken DB with a valid DB while preserving exact same mtime -> must now be picked up (never poisoned!)
  const oldStat = fs.statSync(brokenDbPath);
  fs.unlinkSync(brokenDbPath);
  createConvDb(brokenDbPath, [[1, t1 + 10]], [
    { stepIndex: 1, responseId: 'recovered-response', modelId: 'gemini-4-carbon', rootCascadeId: convId, input: 200, output: 300, cacheRead: 0, cacheWrite: 0 }
  ]);
  fs.utimesSync(brokenDbPath, oldStat.atimeMs / 1000, oldStat.mtimeMs / 1000);
  const recovered = agy.buildAgyAccountsPayload({ history: { daily: [] } }, { ...opts, nowMs: Date.now() + 20_000 });
  assert.equal(recovered.daily[0].accounts[key].tokens, 5500);

  // Verify WAL-only write (without modifying main .db mtime/size) triggers cache refresh via databaseStamp
  const walDb = new DatabaseSync(mainDbPath);
  walDb.exec('PRAGMA wal_autocheckpoint = 0;');
  const mainStatBefore = fs.statSync(mainDbPath);
  walDb.prepare('INSERT INTO steps (idx, metadata) VALUES (?, ?)').run(2, pbStepMetadata(t1 + 20));
  walDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(1, pbGenMetadata({
    stepIndex: 2, responseId: 'wal-live-turn', modelId: 'gemini-4-neon', input: 700, output: 300, cacheRead: 0, cacheWrite: 0
  }));
  const walStampDuring = agy.databaseStamp(mainDbPath);
  assert.match(walStampDuring, /\|/, 'non-empty -wal must appear in databaseStamp');
  assert.equal(fs.statSync(mainDbPath).size, mainStatBefore.size);
  const afterWal = agy.buildAgyAccountsPayload({ history: { daily: [] } }, { ...opts, nowMs: Date.now() + 40_000 });
  assert.equal(afterWal.daily[0].accounts[key].tokens, 6500);
  walDb.close();

  // Verify fresh disk reload (reset memory caches) yields identical v2 round-trip output
  agy.resetMemoryCaches(stateDir);
  const reloaded = agy.buildAgyAccountsPayload({ history: { daily: [] } }, { ...opts, nowMs: Date.now() + 60_000 });
  assert.deepEqual(reloaded, afterWal);

  // Verify 0-byte -wal file is ignored by databaseStamp (prevents readOnly sidecar churn)
  const zeroWalDb = path.join(convDir, '77777777-7777-4777-8777-777777777777.db');
  createConvDb(zeroWalDb, [[1, t1]], [], { wal: true });
  const baseStamp = agy.databaseStamp(zeroWalDb);
  fs.writeFileSync(`${zeroWalDb}-wal`, Buffer.alloc(0));
  assert.equal(agy.databaseStamp(zeroWalDb), baseStamp);
});

test('incremental ackedDayHashes filter emits only changed days and single-pass maxBytes trims oldest days', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-incr-test-'));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email = 'delta.user@gmail.com';
  const key = agy.accountKeyForEmail(email);
  const convId = '88888888-8888-4888-8888-888888888888';

  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261209_100000.log'), [
    `I1209 10:00:00.000 1 a.go:1] applyAuthResult: email=${email}`,
    `I1209 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`,
    `I1210 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));

  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  const tDay1 = Math.floor(new Date(2026, 11, 9, 10, 5, 0).getTime() / 1000);
  const tDay2 = Math.floor(new Date(2026, 11, 10, 10, 5, 0).getTime() / 1000);
  const dbPath = path.join(convDir, `${convId}.db`);
  createConvDb(dbPath, [[1, tDay1], [2, tDay2]], [
    { stepIndex: 1, responseId: 'd1-r1', modelId: 'gemini-4-neon', input: 1000, output: 500, cacheRead: 0, cacheWrite: 0 },
    { stepIndex: 2, responseId: 'd2-r1', modelId: 'gemini-4-neon', input: 2000, output: 500, cacheRead: 0, cacheWrite: 0 }
  ]);

  const baseOpts = { homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai' };
  const ackedDayHashes = new Map();
  let ackedAccountsKey = '';

  // 1. Full build (no ackedDayHashes) returns both days and collects hashes
  const full = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    ...baseOpts,
    collectDayHashes: ackedDayHashes,
    onAccountsKey: (k) => { ackedAccountsKey = k; }
  });
  assert.deepEqual(full.agyAccounts.daily.map((d) => d.date), ['2026-12-09', '2026-12-10']);
  assert.equal(ackedDayHashes.size, 2);

  // 2. Next build with ackedDayHashes + unchanged files returns payload untouched (zero agyAccounts!)
  const idle = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    ...baseOpts,
    ackedDayHashes,
    ackedAccountsKey
  });
  assert.equal(Object.hasOwn(idle, 'agyAccounts'), false, 'unchanged days + accounts must omit agyAccounts');

  // 3. Add a new turn on day 2 only -> only 2026-12-10 is emitted
  const db = new DatabaseSync(dbPath);
  db.prepare('INSERT INTO steps (idx, metadata) VALUES (?, ?)').run(3, pbStepMetadata(tDay2 + 60));
  db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(2, pbGenMetadata({
    stepIndex: 3, responseId: 'd2-r2', modelId: 'gemini-4-neon', input: 3000, output: 500, cacheRead: 0, cacheWrite: 0
  }));
  db.close();
  const bumped = (Date.now() + 5000) / 1000;
  fs.utimesSync(dbPath, bumped, bumped);
  const nextHashes = new Map();
  const incr = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    ...baseOpts,
    nowMs: Date.now() + 20_000,
    ackedDayHashes,
    ackedAccountsKey,
    collectDayHashes: nextHashes
  });
  assert.deepEqual(incr.agyAccounts.daily.map((d) => d.date), ['2026-12-10']);
  assert.equal(incr.agyAccounts.daily[0].accounts[key].tokens, 6000);
  assert.equal(nextHashes.has('2026-12-10'), true);
  assert.equal(nextHashes.has('2026-12-09'), false);

  // 4. Single-pass maxBytes trim keeps newest day only and removes trimmed dates from collectDayHashes
  const fullBytes = Buffer.byteLength(JSON.stringify(full.agyAccounts), 'utf8');
  const oneDayBudget = Math.floor(fullBytes * 0.72);
  const trimHashes = new Map();
  const trimmed = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    ...baseOpts,
    nowMs: Date.now() + 40_000,
    maxBytes: oneDayBudget,
    collectDayHashes: trimHashes
  });
  assert.ok(trimmed.agyAccounts);
  assert.equal(trimmed.agyAccounts.daily.length, 1);
  assert.equal(trimmed.agyAccounts.daily[0].date, '2026-12-10');
  assert.ok(Buffer.byteLength(JSON.stringify(trimmed.agyAccounts), 'utf8') <= oneDayBudget);
  assert.equal(trimHashes.has('2026-12-09'), false, 'trimmed day must not be marked acked');
  assert.equal(trimHashes.has('2026-12-10'), true);
});

test('deduplicates --isolated TOKSCALE_CONFIG_DIR IDE sessions and avoids no-op auth timeline rewrites', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-iso-test-'));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const defaultIdeDir = path.join(home, '.config', 'tokscale', 'antigravity-cache', 'sessions');
  const customTokscaleDir = path.join(home, 'isolated', 'tokscale-cfg');
  const customIdeDir = path.join(customTokscaleDir, 'antigravity-cache', 'sessions');
  fs.mkdirSync(defaultIdeDir, { recursive: true });
  fs.mkdirSync(customIdeDir, { recursive: true });
  fs.writeFileSync(path.join(defaultIdeDir, 'default.jsonl'), '{}\n');

  // Empty custom dir falls back to default dir too
  const beforePopulated = agy.discoverAgySources({
    homeDir: home,
    platform: 'linux',
    env: { TOKSCALE_CONFIG_DIR: customTokscaleDir }
  });
  assert.equal(beforePopulated.ideCacheDirs.length, 2);

  // Non-empty custom dir uses ONLY TOKSCALE_CONFIG_DIR (no double IDE scan!)
  fs.writeFileSync(path.join(customIdeDir, 'isolated.jsonl'), '{}\n');
  const afterPopulated = agy.discoverAgySources({
    homeDir: home,
    platform: 'linux',
    env: { TOKSCALE_CONFIG_DIR: customTokscaleDir }
  });
  assert.deepEqual(afterPopulated.ideCacheDirs, [fs.realpathSync(customIdeDir)]);

  // Auth-watcher no-op write suppression when token file refreshes with same email
  const oauthFile = path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
  fs.mkdirSync(path.dirname(oauthFile), { recursive: true });
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: 'same.user@gmail.com', access_token: 'tok-1' }));

  const t0 = Date.UTC(2026, 11, 10, 1, 0, 0);
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 });
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const fixedMtime = new Date(t0 - 10_000);
  fs.utimesSync(timelineFile, fixedMtime, fixedMtime);
  const mtimeBefore = fs.statSync(timelineFile).mtimeMs;

  // Refresh OAuth token with SAME email (changes size & mtime of oauth file)
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: 'same.user@gmail.com', access_token: 'tok-2-refreshed-longer' }));
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + 60_000 });
  assert.equal(fs.statSync(timelineFile).mtimeMs, mtimeBefore, 'timeline file must NOT be rewritten when accountKey is unchanged');

  // Switch to a different email -> MUST persist to disk
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: 'other.user@gmail.com', access_token: 'tok-3' }));
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + 120_000 });
  const tl = JSON.parse(fs.readFileSync(timelineFile, 'utf8'));
  assert.equal(tl.events.length, 2);
});

test('getCachedGenerations returns read-only attributed generations with time filtering and zero disk mutations', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gens-test-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email = 'gen.helper@gmail.com';
  const key = agy.accountKeyForEmail(email);
  const convId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261210_100000.log'), [
    `I1210 10:00:00.000 1 a.go:1] applyAuthResult: email=${email}`,
    `I1210 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));

  const t1 = Math.floor(new Date(2026, 11, 10, 10, 1, 0).getTime() / 1000);
  const t2 = t1 + 3600;
  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  createConvDb(path.join(convDir, `${convId}.db`), [[1, t1], [2, t2]], [
    { stepIndex: 1, responseId: 'g-r1', modelId: 'gemini-4-neon', input: 1000, output: 200, cacheRead: 800, cacheWrite: 0 },
    { stepIndex: 2, responseId: 'g-r2', modelId: 'claude-sonnet-5-5-medium', input: 2000, output: 500, cacheRead: 500, cacheWrite: 100 }
  ]);

  // Empty stateDir with no cache file returns [] without creating any files
  assert.deepEqual(agy.getCachedGenerations({ stateDir }), []);
  assert.equal(fs.existsSync(stateDir), false);

  // Populate cache via scanAgyAccounts, then read from hot memory & cold disk
  agy.scanAgyAccounts({ homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai' });
  const allGens = agy.getCachedGenerations({ stateDir });
  assert.equal(allGens.length, 2);
  assert.equal(allGens[0].accountKey, key);
  assert.equal(allGens[0].tokens, 2000);
  assert.equal(allGens[1].model, 'claude-sonnet-5-5-medium');
  assert.equal(allGens[1].tokens, 3100);

  // Time-range filtering
  const filtered = agy.getCachedGenerations({ stateDir, minTsSec: t2 - 10, maxTsSec: t2 + 10 });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].model, 'claude-sonnet-5-5-medium');

  // Works cleanly after resetting memory cache (reads v2 cache from disk read-only)
  agy.resetMemoryCaches(stateDir);
  const reloaded = agy.getCachedGenerations({ stateDir });
  assert.equal(reloaded.length, 2);
});
