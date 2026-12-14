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

test('normalizes emails deterministically and masks hints safely across all prefix lengths', () => {
  const k1 = agy.accountKeyForEmail('Alice.One@GoogleMail.COM ');
  const k2 = agy.accountKeyForEmail('alice.one@gmail.com');
  assert.equal(k1, k2);
  assert.match(k1, /^agy_[0-9a-f]{12}$/);

  const cases = [
    ['x@example.com', '***@example.com'],
    ['ab@example.com', 'a***@example.com'],
    ['abc@example.com', 'ab***@example.com'],
    ['abcd@example.com', 'ab***@example.com'],
    ['john@example.com', 'jo***@example.com'],
    ['alice@example.com', 'al***e@example.com'],
    ['abcde@example.com', 'ab***e@example.com'],
    ['abcdef@example.com', 'ab***ef@example.com'],
    ['alice.smith@example.com', 'al***th@example.com'],
    ['Alice.One@GoogleMail.COM ', 'al***ne@gmail.com'],
    ['', ''],
    ['not-an-email', '']
  ];
  for (const [input, expected] of cases) {
    const hint = agy.maskEmailHint(input);
    assert.equal(hint, expected, `maskEmailHint(${JSON.stringify(input)})`);
  }
  const sampleHint = agy.maskEmailHint('alice.one@gmail.com');
  assert.equal(sampleHint.includes('alice'), false);
  assert.equal(sampleHint.includes('alice.one'), false);

  // preferBetterHint: full-domain > legacy, more prefix chars > fewer, tied prefix prefers more total local chars
  assert.equal(agy.preferBetterHint('al***th@gmail.com', 'a***h@g***'), 'al***th@gmail.com');
  assert.equal(agy.preferBetterHint('a***h@g***', 'al***th@gmail.com'), 'al***th@gmail.com');
  assert.equal(agy.preferBetterHint('ab***e@gmail.com', 'a***e@gmail.com'), 'ab***e@gmail.com');
  assert.equal(agy.preferBetterHint('a***e@gmail.com', 'ab***e@gmail.com'), 'ab***e@gmail.com');
  assert.equal(agy.preferBetterHint('jo***@gmail.com', 'j***n@gmail.com'), 'jo***@gmail.com');
  assert.equal(agy.preferBetterHint('j***n@gmail.com', 'jo***@gmail.com'), 'jo***@gmail.com');
  assert.equal(agy.preferBetterHint('ab***@gmail.com', 'a***@gmail.com'), 'ab***@gmail.com');
  assert.equal(agy.preferBetterHint('a***@gmail.com', 'ab***@gmail.com'), 'ab***@gmail.com');
  assert.equal(agy.preferBetterHint('ab***ef@gmail.com', 'ab***e@gmail.com'), 'ab***ef@gmail.com');
  assert.equal(agy.preferBetterHint('ab***e@gmail.com', 'ab***ef@gmail.com'), 'ab***ef@gmail.com');
  assert.equal(agy.preferBetterHint('co***wo@example.org', 'co***ne@example.com'), 'co***wo@example.org');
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
  assert.equal(enriched.agyAccounts.accounts[keyA].hint, 'fa***ha@gmail.com');
  assert.equal(enriched.agyAccounts.accounts[keyB].hint, 'pe***ta@gmail.com');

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

test('auto-upgrades legacy ***-domain hints in timeline and log cache without source file changes', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-hint-upgrade-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const oauthEmail = 'oauth.alpha@gmail.com';
  const ideEmail = 'ide.beta@example.com';
  const cliEmail = 'cli.gamma@example.com';
  const oauthKey = agy.accountKeyForEmail(oauthEmail);
  const ideKey = agy.accountKeyForEmail(ideEmail);
  const cliKey = agy.accountKeyForEmail(cliEmail);

  const oauthFile = path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
  fs.mkdirSync(path.dirname(oauthFile), { recursive: true });
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: oauthEmail, access_token: 'tok-1' }));

  const stateDb = path.join(home, '.config', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
  createIdeStateDb(stateDb, ideEmail);

  const logDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'cli-20261210_120000.log');
  fs.writeFileSync(logFile, [
    `I1210 12:00:00.000 1 a.go:1] applyAuthResult: email=${cliEmail}`
  ].join('\n'));

  const oauthStat = fs.statSync(oauthFile);
  const ideStat = fs.statSync(stateDb);
  const logStat = fs.statSync(logFile);
  const t0 = Date.UTC(2026, 11, 10, 4, 0, 0);

  // Seed legacy timeline + v2 log cache with IDENTICAL file stamps and old ***-domain hints
  fs.mkdirSync(stateDir, { recursive: true });
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  fs.writeFileSync(timelineFile, JSON.stringify({
    version: 1,
    trackingSinceMs: t0,
    sources: {
      [oauthFile]: {
        kind: 'cli',
        mtimeMs: oauthStat.mtimeMs,
        size: oauthStat.size,
        stamp: `${oauthStat.size}:${oauthStat.mtimeMs}`,
        accountKey: oauthKey,
        hint: 'o***a@g***',
        observedAtMs: t0
      },
      [stateDb]: {
        kind: 'ide',
        mtimeMs: ideStat.mtimeMs,
        size: ideStat.size,
        stamp: `${ideStat.size}:${ideStat.mtimeMs}`,
        accountKey: ideKey,
        hint: 'i***a@e***',
        observedAtMs: t0
      }
    },
    events: [
      { tsMs: t0, kind: 'cli', source: 'antigravity-oauth-token', accountKey: oauthKey, hint: 'o***a@g***' },
      { tsMs: t0, kind: 'ide', source: 'state.vscdb', accountKey: ideKey, hint: 'i***a@e***' }
    ]
  }));

  const cacheFile = path.join(stateDir, 'agy-account-cache.json');
  fs.writeFileSync(cacheFile, JSON.stringify({
    version: 2,
    models: [],
    logs: {
      [logFile]: {
        mtimeMs: logStat.mtimeMs,
        size: logStat.size,
        windows: [],
        accounts: { [cliKey]: { hint: 'c***a@e***', lastSeenMs: t0 } }
      }
    },
    dbs: {},
    ide: {}
  }));

  const legacyAccountsKey = JSON.stringify([
    [cliKey, 'c***a@e***'],
    [ideKey, 'i***a@e***'],
    [oauthKey, 'o***a@g***']
  ].sort((a, b) => a[0].localeCompare(b[0])));

  let nextAccountsKey = '';
  const upgraded = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: t0 + 60_000,
    ackedDayHashes: new Map(),
    ackedAccountsKey: legacyAccountsKey,
    onAccountsKey: (k) => { nextAccountsKey = k; }
  });

  assert.ok(upgraded.agyAccounts, 'upgraded hints must trigger agyAccounts emission even with unchanged files');
  assert.equal(upgraded.agyAccounts.accounts[oauthKey].hint, 'oa***ha@gmail.com');
  assert.equal(upgraded.agyAccounts.accounts[ideKey].hint, 'id***ta@example.com');
  assert.equal(upgraded.agyAccounts.accounts[cliKey].hint, 'cl***ma@example.com');
  assert.notEqual(nextAccountsKey, legacyAccountsKey);

  // Verify upgraded hints were persisted to BOTH timeline (sources + events) and v2 log cache
  const persistedTl = JSON.parse(fs.readFileSync(timelineFile, 'utf8'));
  assert.equal(persistedTl.sources[oauthFile].hint, 'oa***ha@gmail.com');
  assert.equal(persistedTl.sources[stateDb].hint, 'id***ta@example.com');
  assert.equal(persistedTl.events.find((e) => e.accountKey === oauthKey).hint, 'oa***ha@gmail.com');
  assert.equal(persistedTl.events.find((e) => e.accountKey === ideKey).hint, 'id***ta@example.com');

  const persistedCache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  assert.equal(persistedCache.logs[logFile].accounts[cliKey].hint, 'cl***ma@example.com');

  // Subsequent sampleAuthSources must NOT rewrite timeline once upgraded
  const fixedMtime = new Date(t0 - 5000);
  fs.utimesSync(timelineFile, fixedMtime, fixedMtime);
  const mtimeBefore = fs.statSync(timelineFile).mtimeMs;
  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + 120_000 });
  assert.equal(fs.statSync(timelineFile).mtimeMs, mtimeBefore, 'upgraded timeline must not rewrite on idle ticks');

  // Subsequent delta with upgraded ackedAccountsKey must skip agyAccounts
  const idle = agy.enrichIngestPayload({ deviceId: 'dev1', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: t0 + 180_000,
    ackedDayHashes: new Map(),
    ackedAccountsKey: nextAccountsKey
  });
  assert.equal(Object.hasOwn(idle, 'agyAccounts'), false);

  // Switching an OAuth file from a long email to a 2-char email must emit the new short hint (never keep prior account's hint)
  const shortEmail = 'ab@example.com';
  const shortKey = agy.accountKeyForEmail(shortEmail);
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: shortEmail, access_token: 'tok-short-2' }));
  const switchedTl = agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + 240_000 });
  assert.equal(switchedTl.sources[oauthFile].accountKey, shortKey);
  assert.equal(switchedTl.sources[oauthFile].hint, 'a***@example.com');

  // Persisted 1-char-prefix 5-char hint (a***e@example.com) auto-upgrades to 2-char-prefix (al***e@example.com) without file changes
  const fiveEmail = 'alice@example.com';
  const fiveKey = agy.accountKeyForEmail(fiveEmail);
  fs.writeFileSync(oauthFile, JSON.stringify({ id_token_email: fiveEmail, access_token: 'tok-five' }));
  const fiveStat = fs.statSync(oauthFile);
  agy.resetMemoryCaches(stateDir);
  fs.writeFileSync(timelineFile, JSON.stringify({
    version: 1,
    trackingSinceMs: t0,
    sources: {
      [oauthFile]: {
        kind: 'cli',
        mtimeMs: fiveStat.mtimeMs,
        size: fiveStat.size,
        stamp: `${fiveStat.size}:${fiveStat.mtimeMs}`,
        accountKey: fiveKey,
        hint: 'a***e@example.com',
        observedAtMs: t0
      }
    },
    events: [
      { tsMs: t0, kind: 'cli', source: 'antigravity-oauth-token', accountKey: fiveKey, hint: 'a***e@example.com' }
    ]
  }));
  const fiveUpgraded = agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + 300_000 });
  assert.equal(fiveUpgraded.sources[oauthFile].hint, 'al***e@example.com');
  assert.equal(fiveUpgraded.events[0].hint, 'al***e@example.com');
});

test('discovers and attributes pure Antigravity 2.0 app_storage.json across win32, linux, and darwin with account switching', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-v2-storage-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const cases = [
    {
      name: 'win32',
      platform: 'win32',
      home: path.join(root, 'win-home'),
      env: (h) => ({ APPDATA: path.join(h, 'CustomRoaming') }),
      storageRel: (h) => path.join(h, 'CustomRoaming', 'Antigravity', 'app_storage.json'),
      cacheRel: (h) => path.join(h, 'CustomRoaming', 'tokscale', 'antigravity-cache', 'sessions'),
      email1: 'desktop.win.one@example.com',
      email2: 'desktop.win.two@example.org',
      expectedHint1: 'de***ne@example.com',
      expectedHint2: 'de***wo@example.org'
    },
    {
      name: 'linux',
      platform: 'linux',
      home: path.join(root, 'linux-home'),
      env: (h) => ({ XDG_CONFIG_HOME: path.join(h, 'xdg-cfg') }),
      storageRel: (h) => path.join(h, 'xdg-cfg', 'Antigravity', 'app_storage.json'),
      cacheRel: (h) => path.join(h, 'xdg-cfg', 'tokscale', 'antigravity-cache', 'sessions'),
      email1: 'desktop.lin.one@example.com',
      email2: 'desktop.lin.two@example.org',
      expectedHint1: 'de***ne@example.com',
      expectedHint2: 'de***wo@example.org'
    },
    {
      name: 'darwin',
      platform: 'darwin',
      home: path.join(root, 'mac-home'),
      env: () => ({}),
      storageRel: (h) => path.join(h, 'Library', 'Application Support', 'Antigravity', 'app_storage.json'),
      cacheRel: (h) => path.join(h, 'Library', 'Application Support', 'tokscale', 'antigravity-cache', 'sessions'),
      email1: 'desktop.mac.one@example.com',
      email2: 'desktop.mac.two@example.org',
      expectedHint1: 'de***ne@example.com',
      expectedHint2: 'de***wo@example.org'
    }
  ];

  const t0 = Date.UTC(2026, 11, 12, 2, 0, 0);
  const tAfter1 = t0 + 10 * 60 * 1000;
  const tSwitch = t0 + 60 * 60 * 1000;
  const tAfter2 = tSwitch + 10 * 60 * 1000;

  for (const tc of cases) {
    const stateDir = path.join(tc.home, 'agent-state');
    t.after(() => agy.resetMemoryCaches(stateDir));
    const storagePath = tc.storageRel(tc.home);
    const cacheDir = tc.cacheRel(tc.home);
    fs.mkdirSync(path.dirname(storagePath), { recursive: true });
    fs.mkdirSync(cacheDir, { recursive: true });

    fs.writeFileSync(storagePath, JSON.stringify({
      'agy.onboarding.lastLoginUsername': tc.email1,
      'agy.windowBounds': { width: 1200, height: 800 }
    }));
    fs.utimesSync(storagePath, t0 / 1000, t0 / 1000);

    const env = tc.env(tc.home);
    const discovered = agy.discoverAgySources({ homeDir: tc.home, env, platform: tc.platform });
    assert.deepEqual(discovered.ideStates, [fs.realpathSync(storagePath)], `${tc.name}: must discover app_storage.json`);
    assert.equal(agy.readIdeStateEmail(storagePath), tc.email1);

    // JSON state files must NOT inspect -wal sidecars
    fs.writeFileSync(`${storagePath}-wal`, Buffer.from('synthetic-non-empty-wal'));
    const jsonInfo = agy.sourceStatWithWal('ide', storagePath);
    assert.equal(jsonInfo.stamp.includes('|'), false, `${tc.name}: app_storage.json stamp must ignore -wal`);
    fs.unlinkSync(`${storagePath}-wal`);

    const tl1 = agy.sampleAuthSources({ homeDir: tc.home, stateDir, env, platform: tc.platform, nowMs: t0 });
    const key1 = agy.accountKeyForEmail(tc.email1);
    const key2 = agy.accountKeyForEmail(tc.email2);
    assert.equal(tl1.events.length, 1);
    assert.equal(tl1.events[0].kind, 'ide');
    assert.equal(tl1.events[0].source, 'app_storage.json');
    assert.equal(tl1.events[0].accountKey, key1);
    assert.equal(tl1.events[0].hint, tc.expectedHint1);

    // Switch account in app_storage.json
    fs.writeFileSync(storagePath, JSON.stringify({
      'agy.onboarding.lastLoginUsername': tc.email2,
      'agy.windowBounds': { width: 1400, height: 900 }
    }));
    fs.utimesSync(storagePath, tSwitch / 1000, tSwitch / 1000);
    const tl2 = agy.sampleAuthSources({ homeDir: tc.home, stateDir, env, platform: tc.platform, nowMs: tSwitch + 5000 });
    assert.equal(tl2.events.length, 2);
    assert.equal(tl2.events[1].accountKey, key2);
    assert.equal(tl2.events[1].hint, tc.expectedHint2);

    fs.writeFileSync(path.join(cacheDir, '99999999-9999-4999-8999-999999999999-v2.jsonl'), [
      JSON.stringify({ responseId: `${tc.name}-r1`, modelId: 'gemini-4-neon', input: 3000, output: 1000, cacheRead: 0, cacheWrite: 0, timestamp: new Date(tAfter1).toISOString() }),
      JSON.stringify({ responseId: `${tc.name}-r2`, modelId: 'gemini-4-neon', input: 7000, output: 2000, cacheRead: 0, cacheWrite: 0, timestamp: new Date(tAfter2).toISOString() })
    ].join('\n'));

    const scanned = agy.scanAgyAccounts({ homeDir: tc.home, stateDir, env, platform: tc.platform, timeZone: 'Asia/Shanghai', nowMs: tAfter2 + 1000 });
    assert.equal(scanned.accountsMeta[key1].hint, tc.expectedHint1);
    assert.equal(scanned.accountsMeta[key2].hint, tc.expectedHint2);
    const dayMap = scanned.dailyMap.get('2026-12-12');
    assert.ok(dayMap, `${tc.name}: expected 2026-12-12 bucket`);
    assert.equal(dayMap.get(key1).tokens, 4000);
    assert.equal(dayMap.get(key2).tokens, 9000);
  }

  // Fallback JSON field parsing & corrupt JSON safety
  const fallbackFile = path.join(root, 'fallback.json');
  fs.writeFileSync(fallbackFile, JSON.stringify({ antigravityAuthStatus: { email: 'Fallback.One@GoogleMail.COM' } }));
  assert.equal(agy.readIdeStateEmail(fallbackFile), 'fallback.one@gmail.com');
  fs.writeFileSync(fallbackFile, JSON.stringify({ email: 'direct.user@example.net' }));
  assert.equal(agy.readIdeStateEmail(fallbackFile), 'direct.user@example.net');
  fs.writeFileSync(fallbackFile, '{not valid json');
  assert.equal(agy.readIdeStateEmail(fallbackFile), '');
});

test('suppresses disk writes and duplicate events on noisy app_storage.json updates when email is unchanged', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-noisy-json-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email = 'steady.desktop@example.com';
  const key = agy.accountKeyForEmail(email);
  const storagePath = path.join(home, '.config', 'Antigravity', 'app_storage.json');
  fs.mkdirSync(path.dirname(storagePath), { recursive: true });
  const t0 = Date.UTC(2026, 11, 12, 5, 0, 0);

  fs.writeFileSync(storagePath, JSON.stringify({
    'agy.onboarding.lastLoginUsername': email,
    'window.bounds': { x: 10, y: 20, width: 1280, height: 720 }
  }));
  fs.utimesSync(storagePath, t0 / 1000, t0 / 1000);

  agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 });
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const pinnedTime = new Date(t0 - 15_000);
  fs.utimesSync(timelineFile, pinnedTime, pinnedTime);
  const statBefore = fs.statSync(timelineFile);

  // Repeated noisy writes changing window bounds & unrelated keys while email stays unchanged
  for (let i = 1; i <= 3; i += 1) {
    fs.writeFileSync(storagePath, JSON.stringify({
      'agy.onboarding.lastLoginUsername': email,
      'window.bounds': { x: 10 + i * 50, y: 20 + i * 30, width: 1280 + i * 100, height: 720 + i * 40 },
      'agy.recentComments': `comment-${'x'.repeat(i * 40)}`
    }));
    const nextSec = (t0 + i * 30_000) / 1000;
    fs.utimesSync(storagePath, nextSec, nextSec);
    const tl = agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: t0 + i * 30_000 });
    assert.equal(tl.events.length, 1, `noisy write #${i} must not append duplicate timeline events`);
    assert.equal(tl.events[0].accountKey, key);
  }

  const statAfter = fs.statSync(timelineFile);
  assert.equal(statAfter.mtimeMs, statBefore.mtimeMs, 'timeline mtimeMs must stay untouched on noisy app_storage.json updates');
  assert.equal(statAfter.size, statBefore.size, 'timeline size must stay untouched on noisy app_storage.json updates');
});

test('prioritizes newer Antigravity 2.0 app_storage.json over stale legacy state.vscdb without polluting timeline', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-coexist-test-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const oldEmail = 'legacy.v1@example.com';
  const newEmail = 'modern.v2@example.org';
  const oldKey = agy.accountKeyForEmail(oldEmail);
  const newKey = agy.accountKeyForEmail(newEmail);

  const stateDb = path.join(home, '.config', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
  const appStorage = path.join(home, '.config', 'Antigravity', 'app_storage.json');
  const cacheDir = path.join(home, '.config', 'tokscale', 'antigravity-cache', 'sessions');
  fs.mkdirSync(cacheDir, { recursive: true });

  const tOld = Date.UTC(2026, 3, 10, 9, 20, 0);
  const tNew = Date.UTC(2026, 11, 13, 9, 10, 0);
  const tNow = Date.UTC(2026, 11, 13, 10, 0, 0);

  createIdeStateDb(stateDb, oldEmail);
  fs.utimesSync(stateDb, tOld / 1000, tOld / 1000);
  fs.writeFileSync(appStorage, JSON.stringify({ 'agy.onboarding.lastLoginUsername': newEmail }));
  fs.utimesSync(appStorage, tNew / 1000, tNew / 1000);

  const discovered = agy.discoverAgySources({ homeDir: home, env: {}, platform: 'linux' });
  assert.equal(discovered.ideStates.length, 2);

  const tl = agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: tNow });
  assert.equal(tl.events.length, 1, 'only the freshest IDE state file must emit a timeline event');
  assert.equal(tl.events[0].accountKey, newKey);
  assert.equal(tl.events[0].source, 'app_storage.json');
  assert.equal(tl.events[0].hint, 'mo***v2@example.org');
  assert.equal(tl.events.some((e) => e.accountKey === oldKey), false, 'stale state.vscdb must never pollute timeline.events');
  assert.equal(Object.hasOwn(tl.sources, fs.realpathSync(stateDb)), false, 'stale state.vscdb must not be tracked when newer app_storage.json is readable');

  // Even on transient corrupt mid-write of app_storage.json, stale state.vscdb must NOT overwrite newKey
  fs.writeFileSync(appStorage, '{"agy.onboarding.lastLoginUsername":');
  fs.utimesSync(appStorage, (tNow + 10_000) / 1000, (tNow + 10_000) / 1000);
  const tlMidWrite = agy.sampleAuthSources({ homeDir: home, stateDir, env: {}, platform: 'linux', nowMs: tNow + 10_000 });
  assert.equal(tlMidWrite.events.length, 1);
  assert.equal(tlMidWrite.events[0].accountKey, newKey);

  // Restore valid app_storage.json and verify IDE session attribution goes to newKey
  fs.writeFileSync(appStorage, JSON.stringify({ 'agy.onboarding.lastLoginUsername': newEmail }));
  fs.utimesSync(appStorage, (tNow + 20_000) / 1000, (tNow + 20_000) / 1000);
  fs.writeFileSync(path.join(cacheDir, '12121212-1212-4121-8121-121212121212-coexist.jsonl'), [
    JSON.stringify({ responseId: 'coexist-1', modelId: 'gemini-4-neon', input: 5000, output: 1500, cacheRead: 500, cacheWrite: 0, timestamp: new Date(tNow + 60_000).toISOString() })
  ].join('\n'));

  const payload = agy.buildAgyAccountsPayload({ history: { daily: [] } }, {
    homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai', nowMs: tNow + 120_000
  });
  assert.equal(Object.hasOwn(payload.accounts, newKey), true);
  assert.equal(Object.hasOwn(payload.accounts, oldKey), false);
  assert.equal(payload.daily[0].accounts[newKey].tokens, 7000);
});

test('recordObservedIdeAccount attributes IDE sessions without any IDE state file and avoids disk churn on steady ticks', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rpc-fallback-')));
  const stateDir = path.join(home, 'agent-state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email1 = 'rpc.primary@example.com';
  const email2 = 'rpc.switched@example.org';
  const key1 = agy.accountKeyForEmail(email1);
  const key2 = agy.accountKeyForEmail(email2);

  // Invalid email is ignored cleanly without creating stateDir
  assert.equal(agy.recordObservedIdeAccount({ email: 'not-an-email', stateDir }), null);
  assert.equal(fs.existsSync(stateDir), false);

  const t0 = Date.UTC(2026, 11, 13, 4, 0, 0);
  const first = agy.recordObservedIdeAccount({ email: email1, stateDir, source: 'rpc', nowMs: t0 });
  assert.ok(first);
  assert.equal(first.accountKey, key1);
  assert.equal(first.hint, 'rp***ry@example.com');
  assert.equal(first.changed, true);
  assert.equal(first.persisted, true);

  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const tl1 = JSON.parse(fs.readFileSync(timelineFile, 'utf8'));
  assert.equal(tl1.sources['rpc:antigravity'].accountKey, key1);
  assert.equal(tl1.sources['rpc:antigravity'].hint, 'rp***ry@example.com');
  assert.equal(tl1.events.length, 1);
  assert.equal(tl1.events[0].kind, 'ide');
  assert.equal(tl1.events[0].source, 'rpc');
  assert.equal(tl1.events[0].accountKey, key1);

  // Repeat call with same email -> ZERO disk writes (both warm and after cold memory reset)
  const pinnedTime = new Date(t0 - 10_000);
  fs.utimesSync(timelineFile, pinnedTime, pinnedTime);
  const mtimeBefore = fs.statSync(timelineFile).mtimeMs;

  const steadyWarm = agy.recordObservedIdeAccount({ email: email1, stateDir, source: 'rpc', nowMs: t0 + 30_000 });
  assert.equal(steadyWarm.changed, false);
  assert.equal(steadyWarm.persisted, false);
  assert.equal(fs.statSync(timelineFile).mtimeMs, mtimeBefore, 'steady warm RPC observation must not rewrite timeline');

  agy.resetMemoryCaches(stateDir);
  const steadyCold = agy.recordObservedIdeAccount({ email: email1, stateDir, source: 'rpc', nowMs: t0 + 60_000 });
  assert.equal(steadyCold.changed, false);
  assert.equal(steadyCold.persisted, false);
  assert.equal(fs.statSync(timelineFile).mtimeMs, mtimeBefore, 'steady cold RPC observation must not rewrite timeline');

  // Verify IDE session (with ZERO state.vscdb / app_storage.json on disk) attributes to key1 and tracks RPC switch to key2
  const tSwitch = t0 + 1800_000;
  const switched = agy.recordObservedIdeAccount({ email: email2, stateDir, source: 'rpc', nowMs: tSwitch });
  assert.equal(switched.changed, true);
  assert.equal(switched.persisted, true);

  const cacheDir = path.join(home, '.config', 'tokscale', 'antigravity-cache', 'sessions');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(path.join(cacheDir, '34343434-3434-4343-8343-343434343434-rpc.jsonl'), [
    JSON.stringify({ responseId: 'rpc-gen-1', modelId: 'gemini-4-neon', input: 2000, output: 500, cacheRead: 0, cacheWrite: 0, timestamp: new Date(t0 + 600_000).toISOString() }),
    JSON.stringify({ responseId: 'rpc-gen-2', modelId: 'gemini-4-neon', input: 4000, output: 1000, cacheRead: 0, cacheWrite: 0, timestamp: new Date(tSwitch + 600_000).toISOString() })
  ].join('\n'));

  const payload = agy.buildAgyAccountsPayload({ history: { daily: [] } }, {
    homeDir: home, stateDir, env: {}, platform: 'linux', timeZone: 'Asia/Shanghai', nowMs: tSwitch + 900_000
  });
  assert.equal(payload.accounts[key1].hint, 'rp***ry@example.com');
  assert.equal(payload.accounts[key2].hint, 'rp***ed@example.org');
  assert.equal(payload.daily[0].accounts[key1].tokens, 2500);
  assert.equal(payload.daily[0].accounts[key2].tokens, 5000);
});

test('merges AGY + Codex accounts with plans, supports Codex-only machines, delta ackedDayHashes, and budget trimming', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codex-merge-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const codexKey1 = 'codex_111122223333';
  const codexKey2 = 'codex_444455556666';

  // 1. Codex-only machine (0 AGY files/sources) MUST still emit agyAccounts!
  const codexOnlyHome = path.join(root, 'codex-only');
  const codexOnlyState = path.join(codexOnlyHome, 'state');
  fs.mkdirSync(codexOnlyHome, { recursive: true });
  t.after(() => agy.resetMemoryCaches(codexOnlyState));

  const extraAccountsOnly = {
    [codexKey1]: {
      hint: 'co***01@example.com',
      provider: 'codex',
      plan: 'Pro',
      firstSeen: '2026-12-10T01:00:00.000Z',
      lastSeen: '2026-12-11T05:00:00.000Z'
    }
  };
  const extraDailyOnly = new Map([
    ['2026-12-10', {
      [codexKey1]: {
        tokens: 15000, cost: 1.5, messages: 2, cacheReadTokens: 5000, cacheWriteTokens: 0, outputTokens: 1000, unclassifiedTokens: 0,
        perModel: { 'gpt-6.2-sol': { tokens: 15000, cost: 1.5, cacheReadTokens: 5000, cacheWriteTokens: 0, outputTokens: 1000, unclassifiedTokens: 0 } }
      },
      // Any rogue unattributed entry in extraDailyByDate must be ignored
      unattributed: { tokens: 99999, cost: 99, messages: 1, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0, perModel: {} }
    }],
    ['2026-12-11', {
      [codexKey1]: {
        tokens: 25000, cost: 2.5, messages: 3, cacheReadTokens: 8000, cacheWriteTokens: 0, outputTokens: 2000, unclassifiedTokens: 0,
        perModel: { 'gpt-6.2-sol': { tokens: 25000, cost: 2.5, cacheReadTokens: 8000, cacheWriteTokens: 0, outputTokens: 2000, unclassifiedTokens: 0 } }
      }
    }]
  ]);

  const onlyAckedHashes = new Map();
  let onlyAccountsKey = '';
  const onlyEnriched = agy.enrichIngestPayload({ deviceId: 'codex-only-dev', history: { daily: [] } }, {
    homeDir: codexOnlyHome,
    stateDir: codexOnlyState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: extraAccountsOnly,
    extraDailyByDate: extraDailyOnly,
    collectDayHashes: onlyAckedHashes,
    onAccountsKey: (k) => { onlyAccountsKey = k; }
  });
  assert.ok(onlyEnriched.agyAccounts, 'Codex-only machine must emit agyAccounts');
  assert.deepEqual(onlyEnriched.agyAccounts.accounts[codexKey1], {
    provider: 'codex',
    hint: 'co***01@example.com',
    plan: 'Pro',
    firstSeen: '2026-12-10T01:00:00.000Z',
    lastSeen: '2026-12-11T05:00:00.000Z'
  });
  assert.deepEqual(onlyEnriched.agyAccounts.daily.map((d) => d.date), ['2026-12-10', '2026-12-11']);
  assert.equal(Object.hasOwn(onlyEnriched.agyAccounts.daily[0].accounts, 'unattributed'), false);
  assert.equal(onlyEnriched.agyAccounts.daily[0].accounts[codexKey1].tokens, 15000);
  assert.equal(onlyAckedHashes.size, 2);

  // Idle delta with unchanged Codex days + accountsKey omits agyAccounts
  const onlyIdle = agy.enrichIngestPayload({ deviceId: 'codex-only-dev', history: { daily: [] } }, {
    homeDir: codexOnlyHome,
    stateDir: codexOnlyState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: extraAccountsOnly,
    extraDailyByDate: extraDailyOnly,
    ackedDayHashes: onlyAckedHashes,
    ackedAccountsKey: onlyAccountsKey
  });
  assert.equal(Object.hasOwn(onlyIdle, 'agyAccounts'), false, 'unchanged Codex-only delta must omit agyAccounts');

  // 2. Coexisting AGY + Codex on the same date + agyPlans + delta + budget trim
  const mixHome = path.join(root, 'mix-home');
  const mixState = path.join(mixHome, 'state');
  t.after(() => agy.resetMemoryCaches(mixState));

  const agyEmail = 'mix.agy@gmail.com';
  const agyKey = agy.accountKeyForEmail(agyEmail);
  const convId = 'abababab-abab-4aba-8aba-abababababab';
  const logDir = path.join(mixHome, '.gemini', 'antigravity-cli', 'log');
  const convDir = path.join(mixHome, '.gemini', 'antigravity-cli', 'conversations');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, 'cli-20261210_100000.log'), [
    `I1210 10:00:00.000 1 a.go:1] applyAuthResult: email=${agyEmail}`,
    `I1210 10:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));

  const t10 = Math.floor(new Date(2026, 11, 10, 10, 5, 0).getTime() / 1000);
  const t11 = Math.floor(new Date(2026, 11, 11, 10, 5, 0).getTime() / 1000);
  createConvDb(path.join(convDir, `${convId}.db`), [[1, t10], [2, t11]], [
    { stepIndex: 1, responseId: 'mix-r1', modelId: 'gemini-4-neon', input: 8000, output: 2000, cacheRead: 0, cacheWrite: 0 },
    { stepIndex: 2, responseId: 'mix-r2', modelId: 'gemini-4-neon', input: 16000, output: 4000, cacheRead: 0, cacheWrite: 0 }
  ]);

  const ingestPayload = {
    deviceId: 'mix-dev',
    history: {
      daily: [
        { date: '2026-12-10', tokens: 25000, cost: 5.5, perClient: { antigravity: { tokens: 10000, cost: 4.0 }, codex: { tokens: 15000, cost: 1.5 } }, perModel: { 'gemini-4-neon': { tokens: 10000, cost: 4.0 } } },
        { date: '2026-12-11', tokens: 45000, cost: 10.5, perClient: { antigravity: { tokens: 20000, cost: 8.0 }, codex: { tokens: 25000, cost: 2.5 } }, perModel: { 'gemini-4-neon': { tokens: 20000, cost: 8.0 } } }
      ]
    }
  };

  const mixExtraAccounts = {
    [codexKey1]: { hint: 'co***01@example.com', provider: 'codex', plan: 'Pro', firstSeen: '2026-12-10T01:00:00.000Z', lastSeen: '2026-12-11T05:00:00.000Z' },
    [codexKey2]: { hint: 'co***02@example.org', provider: 'codex', plan: 'Plus', firstSeen: '2026-12-11T02:00:00.000Z', lastSeen: '2026-12-11T06:00:00.000Z' }
  };
  const mixExtraDaily = {
    '2026-12-10': {
      [codexKey1]: { tokens: 15000, cost: 1.5, messages: 2, cacheReadTokens: 5000, cacheWriteTokens: 0, outputTokens: 1000, unclassifiedTokens: 0, perModel: { 'gpt-6.2-sol': { tokens: 15000, cost: 1.5, cacheReadTokens: 5000, cacheWriteTokens: 0, outputTokens: 1000, unclassifiedTokens: 0 } } }
    },
    '2026-12-11': {
      [codexKey2]: { tokens: 25000, cost: 2.5, messages: 3, cacheReadTokens: 8000, cacheWriteTokens: 0, outputTokens: 2000, unclassifiedTokens: 0, perModel: { 'gpt-6-astra': { tokens: 25000, cost: 2.5, cacheReadTokens: 8000, cacheWriteTokens: 0, outputTokens: 2000, unclassifiedTokens: 0 } } }
    }
  };

  const mixHashes = new Map();
  let mixAcctKey = '';
  const mixRes = agy.enrichIngestPayload(ingestPayload, {
    homeDir: mixHome,
    stateDir: mixState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: mixExtraAccounts,
    extraDailyByDate: mixExtraDaily,
    agyPlans: { [agyKey]: 'Google AI Ultra' },
    collectDayHashes: mixHashes,
    onAccountsKey: (k) => { mixAcctKey = k; }
  });

  assert.equal(mixRes.agyAccounts.accounts[agyKey].provider, 'antigravity');
  assert.equal(mixRes.agyAccounts.accounts[agyKey].plan, 'Google AI Ultra');
  assert.equal(mixRes.agyAccounts.accounts[codexKey1].provider, 'codex');
  assert.equal(mixRes.agyAccounts.accounts[codexKey1].plan, 'Pro');
  assert.equal(mixRes.agyAccounts.accounts[codexKey2].plan, 'Plus');

  // Same date 2026-12-10 has BOTH AGY (cost=4.0, unpolluted) and Codex (cost=1.5), zero unattributed leakage!
  const day10 = mixRes.agyAccounts.daily.find((d) => d.date === '2026-12-10');
  assert.equal(day10.accounts[agyKey].tokens, 10000);
  assert.equal(day10.accounts[agyKey].cost, 4.0);
  assert.equal(day10.accounts[codexKey1].tokens, 15000);
  assert.equal(day10.accounts[codexKey1].cost, 1.5);
  assert.equal(Object.hasOwn(day10.accounts, 'unattributed'), false);

  // Delta when ONLY Codex updates on 2026-12-11 emits ONLY 2026-12-11 (with BOTH AGY and Codex on that date!)
  const updatedExtraDaily = {
    ...mixExtraDaily,
    '2026-12-11': {
      [codexKey2]: { tokens: 30000, cost: 3.0, messages: 4, cacheReadTokens: 10000, cacheWriteTokens: 0, outputTokens: 2500, unclassifiedTokens: 0, perModel: { 'gpt-6-astra': { tokens: 30000, cost: 3.0, cacheReadTokens: 10000, cacheWriteTokens: 0, outputTokens: 2500, unclassifiedTokens: 0 } } }
    }
  };
  const deltaHashes = new Map();
  const mixDelta = agy.enrichIngestPayload(ingestPayload, {
    homeDir: mixHome,
    stateDir: mixState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: mixExtraAccounts,
    extraDailyByDate: updatedExtraDaily,
    agyPlans: { [agyKey]: 'Google AI Ultra' },
    ackedDayHashes: mixHashes,
    ackedAccountsKey: mixAcctKey,
    collectDayHashes: deltaHashes
  });
  assert.deepEqual(mixDelta.agyAccounts.daily.map((d) => d.date), ['2026-12-11']);
  assert.equal(mixDelta.agyAccounts.daily[0].accounts[agyKey].tokens, 20000);
  assert.equal(mixDelta.agyAccounts.daily[0].accounts[codexKey2].tokens, 30000);
  assert.equal(deltaHashes.has('2026-12-11'), true);
  assert.equal(deltaHashes.has('2026-12-10'), false);

  // Plan change alone (0 daily changes) invalidates ackedAccountsKey so updated plan ships on delta
  const planChanged = agy.enrichIngestPayload(ingestPayload, {
    homeDir: mixHome,
    stateDir: mixState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: mixExtraAccounts,
    extraDailyByDate: mixExtraDaily,
    agyPlans: { [agyKey]: 'Google AI Pro' },
    ackedDayHashes: mixHashes,
    ackedAccountsKey: mixAcctKey
  });
  assert.ok(planChanged.agyAccounts);
  assert.equal(planChanged.agyAccounts.daily.length, 0);
  assert.equal(planChanged.agyAccounts.accounts[agyKey].plan, 'Google AI Pro');

  // Tight maxBytes trims oldest merged day and deletes dropped date from collectDayHashes
  const fullBytes = Buffer.byteLength(JSON.stringify(mixRes.agyAccounts), 'utf8');
  const tightBudget = Math.floor(fullBytes * 0.72);
  const trimHashes = new Map();
  const trimmed = agy.enrichIngestPayload(ingestPayload, {
    homeDir: mixHome,
    stateDir: mixState,
    env: {},
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: mixExtraAccounts,
    extraDailyByDate: mixExtraDaily,
    agyPlans: { [agyKey]: 'Google AI Ultra' },
    maxBytes: tightBudget,
    collectDayHashes: trimHashes
  });
  assert.ok(trimmed.agyAccounts);
  assert.deepEqual(trimmed.agyAccounts.daily.map((d) => d.date), ['2026-12-11']);
  assert.ok(Buffer.byteLength(JSON.stringify(trimmed.agyAccounts), 'utf8') <= tightBudget);
  assert.equal(trimHashes.has('2026-12-10'), false);
  assert.equal(trimHashes.has('2026-12-11'), true);
});

test('preserves planUpdatedAt on Codex and AGY accounts, accepts { plan, planUpdatedAt } agyPlans, and triggers delta on plan/timestamp change', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plan-ts-')));
  const stateDir = path.join(root, 'state');
  t.after(() => {
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(root, { recursive: true, force: true });
  });

  const codexKey = 'codex_a1b2c3d4e5f6';
  const agyKey = agy.accountKeyForEmail('pro.plan@gmail.com');

  const extraAccounts1 = {
    [codexKey]: {
      hint: 'al***01@example.com',
      provider: 'codex',
      plan: 'Pro',
      planUpdatedAt: '2026-11-25T03:25:56.000Z',
      firstSeen: '2026-11-01T00:00:00.000Z',
      lastSeen: '2026-11-25T03:25:56.000Z'
    }
  };
  const agyPlans1 = {
    [agyKey]: { plan: 'Pro', planUpdatedAt: '2026-12-14T10:00:00.000Z' }
  };

  const dayHashes = new Map();
  let acctKey1 = '';
  const first = agy.enrichIngestPayload({ deviceId: 'dev-plan', history: { daily: [] } }, {
    homeDir: root,
    stateDir,
    env: {},
    platform: 'linux',
    extraAccounts: extraAccounts1,
    agyPlans: agyPlans1,
    collectDayHashes: dayHashes,
    onAccountsKey: (k) => { acctKey1 = k; }
  });
  assert.ok(first.agyAccounts);
  assert.equal(first.agyAccounts.accounts[codexKey].plan, 'Pro');
  assert.equal(first.agyAccounts.accounts[codexKey].planUpdatedAt, '2026-11-25T03:25:56.000Z');
  assert.equal(first.agyAccounts.accounts[agyKey].provider, 'antigravity');
  assert.equal(first.agyAccounts.accounts[agyKey].plan, 'Pro');
  assert.equal(first.agyAccounts.accounts[agyKey].planUpdatedAt, '2026-12-14T10:00:00.000Z');

  // Identical plan + planUpdatedAt -> idle delta omits agyAccounts
  const idle = agy.enrichIngestPayload({ deviceId: 'dev-plan', history: { daily: [] } }, {
    homeDir: root,
    stateDir,
    env: {},
    platform: 'linux',
    extraAccounts: extraAccounts1,
    agyPlans: agyPlans1,
    ackedDayHashes: dayHashes,
    ackedAccountsKey: acctKey1
  });
  assert.equal(Object.hasOwn(idle, 'agyAccounts'), false);

  // Auth-only Codex transition Pro -> Free with empty firstSeen/lastSeen & newer planUpdatedAt triggers delta!
  const extraAccounts2 = {
    [codexKey]: {
      hint: 'al***01@example.com',
      provider: 'codex',
      plan: 'Free',
      planUpdatedAt: '2026-12-09T01:20:27.000Z',
      firstSeen: '',
      lastSeen: ''
    }
  };
  let acctKey2 = '';
  const changed = agy.enrichIngestPayload({ deviceId: 'dev-plan', history: { daily: [] } }, {
    homeDir: root,
    stateDir,
    env: {},
    platform: 'linux',
    extraAccounts: extraAccounts2,
    agyPlans: agyPlans1,
    ackedDayHashes: dayHashes,
    ackedAccountsKey: acctKey1,
    onAccountsKey: (k) => { acctKey2 = k; }
  });
  assert.ok(changed.agyAccounts);
  assert.notEqual(acctKey2, acctKey1);
  assert.deepEqual(changed.agyAccounts.accounts[codexKey], {
    provider: 'codex',
    hint: 'al***01@example.com',
    plan: 'Free',
    planUpdatedAt: '2026-12-09T01:20:27.000Z',
    firstSeen: null,
    lastSeen: null
  });

  // Changing only planUpdatedAt also invalidates hashAccountsMeta
  const tsOnly = agy.enrichIngestPayload({ deviceId: 'dev-plan', history: { daily: [] } }, {
    homeDir: root,
    stateDir,
    env: {},
    platform: 'linux',
    extraAccounts: extraAccounts2,
    agyPlans: { [agyKey]: { plan: 'Pro', planUpdatedAt: '2026-12-14T12:00:00.000Z' } },
    ackedDayHashes: dayHashes,
    ackedAccountsKey: acctKey2
  });
  assert.ok(tsOnly.agyAccounts);
  assert.equal(tsOnly.agyAccounts.accounts[agyKey].planUpdatedAt, '2026-12-14T12:00:00.000Z');
});
