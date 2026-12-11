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

function createConvDb(filePath, steps, gens) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  const insStep = db.prepare('INSERT INTO steps (idx, metadata) VALUES (?, ?)');
  for (const [idx, tsSec] of steps) insStep.run(idx, pbStepMetadata(tsSec));
  const insGen = db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)');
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
