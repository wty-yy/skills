'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const qw = require('./quota-windows.cjs');
const agy = require('./agy-accounts.cjs');

function makeJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.sig`;
}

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
function createConvDb(filePath, steps, gens) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  const insStep = db.prepare('INSERT OR REPLACE INTO steps (idx, metadata) VALUES (?, ?)');
  for (const [idx, tsSec] of steps) insStep.run(idx, pbBytes(1, pbVarint(1, tsSec)));
  const insGen = db.prepare('INSERT OR REPLACE INTO gen_metadata (idx, data) VALUES (?, ?)');
  gens.forEach((g, i) => {
    const usage = Buffer.concat([
      pbVarint(2, g.input),
      pbVarint(3, g.output),
      pbVarint(4, g.cacheWrite || 0),
      pbVarint(5, g.cacheRead || 0),
      pbBytes(11, g.responseId)
    ]);
    const kv = (k, v) => pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, v)]));
    const modelParts = [
      pbBytes(4, usage),
      pbBytes(19, g.modelId),
      kv('trajectory_source', 'CORTEX_TRAJECTORY_SOURCE_CLI'),
      kv('last_step_index', String(g.stepIndex))
    ];
    insGen.run(i, Buffer.concat([pbBytes(1, Buffer.concat(modelParts)), pbVarint(2, g.stepIndex)]));
  });
  db.close();
}

function makeIsolatedEnv(home, extra = {}) {
  return {
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
    CODEX_HOME: path.join(home, '.codex'),
    GEMINI_CLI_HOME: path.join(home, '.gemini'),
    ...extra
  };
}

test('Codex window classification, pool normalization, deterministic hashing, and point thinning', () => {
  // Classify strictly by window_minutes (including DST 10081 and 7d-only primary)
  assert.deepEqual(qw.classifyCodexWindowMin(300), { kind: '5h', windowMin: 300 });
  assert.deepEqual(qw.classifyCodexWindowMin(299), { kind: '5h', windowMin: 300 });
  assert.deepEqual(qw.classifyCodexWindowMin(10080), { kind: '7d', windowMin: 10080 });
  assert.deepEqual(qw.classifyCodexWindowMin(10081), { kind: '7d', windowMin: 10080 });
  assert.equal(qw.classifyCodexWindowMin(null), null);
  assert.equal(qw.classifyCodexWindowMin(60), null);

  // Pool slug normalization
  assert.deepEqual(qw.normalizeCodexPool('codex', null), { pool: 'codex', poolLabel: 'Codex' });
  assert.deepEqual(qw.normalizeCodexPool('codex_bengalfox', 'GPT-5.3 Codex Spark'), {
    pool: 'codex_bengalfox',
    poolLabel: 'GPT-5.3 Codex Spark'
  });
  assert.deepEqual(qw.normalizeAgyPool('Gemini 5-hour'), { pool: 'gemini', poolLabel: 'Gemini' });
  assert.deepEqual(qw.normalizeAgyPool('Claude/GPT weekly'), { pool: 'claude_gpt', poolLabel: 'Claude / GPT' });
  assert.deepEqual(qw.normalizeAgyPool('Gemini 4 Argon 5-hour'), { pool: 'gemini_argon', poolLabel: 'Gemini 4 Argon' });

  // Deterministic account keys (never raw UUID/email)
  const k1 = qw.codexAccountKey('AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE');
  const k2 = qw.codexAccountKey('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.equal(k1, k2);
  assert.match(k1, /^codex_[0-9a-f]{12}$/);

  // Monotonic upper envelope + thinning <= 20 for 5h and <= 36 for 7d
  const dense5h = [];
  for (let m = 0; m <= 300; m += 5) {
    // Inject a stale regression dip at m=100
    const u = m === 100 ? 120 : Math.min(1000, m * 4);
    dense5h.push([m, u]);
  }
  const thinned5h = qw.normalizePoints(dense5h, 300, 20);
  assert.ok(thinned5h.length <= 20, `expected <= 20 pts, got ${thinned5h.length}`);
  assert.equal(thinned5h[0][0], 0);
  assert.equal(thinned5h.at(-1)[1], 1000);
  for (let i = 1; i < thinned5h.length; i += 1) {
    assert.ok(thinned5h[i][0] > thinned5h[i - 1][0], 'dtMin must be strictly increasing');
    assert.ok(thinned5h[i][1] >= thinned5h[i - 1][1], 'usedTenths must be monotonic non-decreasing');
  }

  const dense7d = [];
  for (let m = 0; m <= 10080; m += 60) {
    dense7d.push([m, Math.min(1000, Math.round((m / 10080) * 1000))]);
  }
  const thinned7d = qw.normalizePoints(dense7d, 10080, 36);
  assert.ok(thinned7d.length <= 36, `expected <= 36 pts, got ${thinned7d.length}`);
});

test('Codex incremental scanner handles 5h+7d, 7d-only, DST 10081, jitter clustering, stale-session drops, byteOffset resume, and cost scaling', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-codex-test-')));
  const stateDir = path.join(home, 'state');
  const codexHome = path.join(home, '.codex');
  const sessDir = path.join(codexHome, 'sessions', '2026', '12');
  fs.mkdirSync(sessDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const acctMainUuid = '12345678-1234-4123-8123-123456789abc';
  const acctOldUuid = '99999999-8888-4777-8666-555555555555';
  const mainEmail = 'codex.owner@example.com';
  const mainKey = qw.codexAccountKey(acctMainUuid);
  const oldKey = qw.codexAccountKey(acctOldUuid);

  // auth.json provides fallback accountKey + masked hint ONLY for acctMainUuid
  fs.writeFileSync(path.join(codexHome, 'auth.json'), JSON.stringify({
    auth_mode: 'chatgpt',
    tokens: {
      account_id: acctMainUuid,
      id_token: makeJwt({
        email: mainEmail,
        'https://api.openai.com/auth': {
          chatgpt_account_id: acctMainUuid,
          chatgpt_plan_type: 'pro'
        }
      })
    }
  }));

  const nowSec = Math.floor(Date.UTC(2026, 11, 11, 12, 0, 0) / 1000);
  const nowMs = nowSec * 1000;
  const reset7d = nowSec + 2 * 86400; // active 7d window
  const reset5h = nowSec + 2 * 3600;  // active 5h window
  const ev1Sec = nowSec - 7200;
  const ev2Sec = nowSec - 3600;
  const ev3Sec = nowSec - 1800;

  // File 1: active session with oversized 80KB blob line (must be skipped cleanly), duplicate total_token_usage,
  // 5h + DST 10081 7d slots, and null 'premium' slot (ignored)
  const f1 = path.join(sessDir, 'rollout-1.jsonl');
  const hugeLine = JSON.stringify({ type: 'response_item', payload: { image: 'A'.repeat(80000) } });
  fs.writeFileSync(f1, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(ev1Sec * 1000).toISOString(), payload: { creator_account_id: acctMainUuid } }),
    hugeLine,
    JSON.stringify({ type: 'turn_context', timestamp: new Date(ev1Sec * 1000).toISOString(), payload: { model: 'gpt-6-astra' } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(ev1Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 40000, cached_input_tokens: 20000, output_tokens: 1000, total_tokens: 41000 },
          last_token_usage: { input_tokens: 40000, cached_input_tokens: 20000, output_tokens: 1000, total_tokens: 41000 }
        },
        rate_limits: {
          limit_id: 'codex',
          limit_name: null,
          primary: { used_percent: 30, window_minutes: 300, resets_at: reset5h },
          secondary: { used_percent: 60, window_minutes: 10081, resets_at: reset7d },
          plan_type: 'pro'
        }
      }
    }),
    // Exact duplicate total_token_usage (tokens must NOT double-count!)
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date((ev1Sec + 5) * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 40000, cached_input_tokens: 20000, output_tokens: 1000, total_tokens: 41000 },
          last_token_usage: { input_tokens: 40000, cached_input_tokens: 20000, output_tokens: 1000, total_tokens: 41000 }
        },
        rate_limits: {
          limit_id: 'premium',
          limit_name: null,
          primary: null,
          secondary: null,
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');

  // File 2: resumed stale session emitting stale 12% AFTER File 1's 60%, with +55s resets_at jitter!
  // Also tests 7d-only schema (primary: 10080, secondary: null)
  const f2 = path.join(sessDir, 'rollout-2-stale.jsonl');
  fs.writeFileSync(f2, [
    // No session_meta -> must fall back to auth.json account_id!
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(ev2Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 9000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 10000 },
          last_token_usage: { input_tokens: 9000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 10000 }
        },
        rate_limits: {
          limit_id: 'codex',
          limit_name: null,
          primary: { used_percent: 12, window_minutes: 10080, resets_at: reset7d + 55 },
          secondary: null,
          plan_type: 'prolite'
        }
      }
    })
  ].join('\n') + '\n');

  // File 3: historical different account (must NOT inherit auth.json's hint!)
  const f3 = path.join(sessDir, 'rollout-3-old-acct.jsonl');
  fs.writeFileSync(f3, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(ev1Sec * 1000).toISOString(), payload: { creator_account_id: acctOldUuid } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(ev1Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 5000, cached_input_tokens: 0, output_tokens: 500, total_tokens: 5500 },
          last_token_usage: { input_tokens: 5000, cached_input_tokens: 0, output_tokens: 500, total_tokens: 5500 }
        },
        rate_limits: {
          limit_id: 'codex',
          limit_name: null,
          primary: { used_percent: 88.5, window_minutes: 10080, resets_at: reset7d - 7 * 86400 },
          secondary: null,
          plan_type: 'prolite'
        }
      }
    })
  ].join('\n') + '\n');

  const dayStr = qw.readCodexAuth ? '2026-12-11' : '2026-12-11';
  const historyDaily = [{
    date: dayStr,
    tokens: 56500,
    cost: 11.3,
    perClient: { codex: { tokens: 56500, cost: 11.3 } }
  }];

  const res1 = qw.scanCodexQuotaWindows({
    homeDir: home,
    codexHome,
    stateDir,
    env: makeIsolatedEnv(home),
    nowMs,
    timeZone: 'Asia/Shanghai',
    historyDaily
  });

  // Zero raw email/UUID anywhere!
  const serialized = JSON.stringify(res1);
  assert.equal(serialized.includes(acctMainUuid), false);
  assert.equal(serialized.includes(acctOldUuid), false);
  assert.equal(serialized.includes(mainEmail), false);
  assert.equal(serialized.includes('example.com'), false);

  assert.equal(res1.accounts[mainKey].hint, 'c***r@e***');
  assert.equal(res1.accounts[oldKey].hint, '', 'historical account must NOT inherit current auth.json hint');
  assert.equal(res1.accounts[oldKey].plan, 'Pro Lite');

  const win5h = res1.windows.find((w) => w.accountKey === mainKey && w.kind === '5h');
  const win7d = res1.windows.find((w) => w.accountKey === mainKey && w.kind === '7d');
  const winOld = res1.windows.find((w) => w.accountKey === oldKey && w.kind === '7d');
  assert.ok(win5h && win7d && winOld);

  // Jitter clustering merged File 1 (reset7d) and File 2 (reset7d + 55) into ONE 7d window,
  // and monotonic running-max eliminated the stale 12% drop (stays at 600)!
  assert.equal(res1.windows.filter((w) => w.accountKey === mainKey && w.kind === '7d').length, 1);
  assert.equal(win7d.tokens, 51000, '41000 (deduped) + 10000');
  assert.equal(win7d.messages, 2);
  assert.ok(win7d.pts.every(([, u]) => u >= 600), `stale 12% drop must be clamped to >= 600, got ${JSON.stringify(win7d.pts)}`);
  assert.equal(Math.round(win7d.cost * 100) / 100, 10.2); // 51000 / 56500 * 11.3 = 10.2
  assert.equal(Math.round(winOld.cost * 100) / 100, 1.1);  // 5500 / 56500 * 11.3 = 1.1

  // Verify incremental byteOffset resume: append a new turn + a mid-write partial line (no \n, invalid JSON)
  const partialTail = '{"type":"event_msg","timestamp":"2026-12-11T11:50:00Z","payload":{"trun';
  fs.appendFileSync(f1, JSON.stringify({
    type: 'event_msg',
    timestamp: new Date(ev3Sec * 1000).toISOString(),
    payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 55000, cached_input_tokens: 30000, output_tokens: 2000, total_tokens: 57000 },
        last_token_usage: { input_tokens: 15000, cached_input_tokens: 10000, output_tokens: 1000, total_tokens: 16000 }
      },
      rate_limits: {
        limit_id: 'codex',
        limit_name: null,
        primary: { used_percent: 48, window_minutes: 300, resets_at: reset5h + 12 },
        secondary: { used_percent: 74, window_minutes: 10080, resets_at: reset7d + 10 },
        plan_type: 'pro'
      }
    }
  }) + '\n' + partialTail);
  const futureMtime = (Date.now() + 5000) / 1000;
  fs.utimesSync(f1, futureMtime, futureMtime);

  const res2 = qw.scanCodexQuotaWindows({
    homeDir: home,
    codexHome,
    stateDir,
    env: makeIsolatedEnv(home),
    nowMs: nowMs + 60_000,
    timeZone: 'Asia/Shanghai',
    historyDaily
  });
  const win7dAfter = res2.windows.find((w) => w.accountKey === mainKey && w.kind === '7d');
  const win5hAfter = res2.windows.find((w) => w.accountKey === mainKey && w.kind === '5h');
  assert.equal(win7dAfter.tokens, 67000, '51000 + 16000 incremental delta only');
  assert.equal(win7dAfter.pts.at(-1)[1], 740);
  assert.equal(win5hAfter.pts.at(-1)[1], 480);

  // Verify byteOffset stopped BEFORE partialTail
  const diskCache = JSON.parse(fs.readFileSync(path.join(stateDir, 'quota-codex-cache.json'), 'utf8'));
  assert.equal(diskCache.files[f1].byteOffset, fs.statSync(f1).size - Buffer.byteLength(partialTail, 'utf8'));
});

test('AGY Tier 1 OAuth + Tier 2 RPC dedup, multi-tick curve + idle plateau deferral, log429 anchors, and per-pool token/cost attribution', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-agy-test-')));
  const stateDir = path.join(home, 'state');
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const email1 = 'desktop.one@gmail.com';
  const email2 = 'oauth.two@gmail.com';
  const key1 = qw.agyAccountKey(email1);
  const key2 = qw.agyAccountKey(email2);

  // Create OAuth token file for email2 (and verify it is NEVER mutated on disk!)
  const oauthDir = path.join(home, '.agy2-home', '.gemini', 'antigravity-cli');
  const oauthLogDir = path.join(oauthDir, 'log');
  const convDir = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
  const mainLogDir = path.join(home, '.gemini', 'antigravity-cli', 'log');
  fs.mkdirSync(oauthLogDir, { recursive: true });
  fs.mkdirSync(mainLogDir, { recursive: true });
  fs.mkdirSync(convDir, { recursive: true });

  const oauthFile = path.join(oauthDir, 'antigravity-oauth-token');
  const originalOauthContent = JSON.stringify({
    token: { access_token: 'secret-access-tok', refresh_token: 'secret-refresh-tok', expiry: '2026-12-10T00:00:00Z' },
    id_token_email: email2
  });
  fs.writeFileSync(oauthFile, originalOauthContent);

  // Seed historical 429 exhaustion log anchor (two retry lines -> deduplicated to 1 anchor)
  fs.writeFileSync(path.join(oauthLogDir, 'cli-20261205_180000.log'), [
    `I1205 18:00:01.000 1 auth.go:1] applyAuthResult: email=${email2}`,
    'E1205 18:09:40.022 1 err.go:1] transport error (ResourceExhausted, HTTP 429): Third-party quota reached. Please switch to Gemini models. Resets in 142h58m27s.',
    'E1205 18:09:40.099 1 err.go:1] transport error (ResourceExhausted, HTTP 429): Third-party quota reached. Please switch to Gemini models. Resets in 142h58m27s.',
    'E1205 18:10:00.000 1 err.go:1] transport error (ResourceExhausted, HTTP 429): Gemini model quota reached. Resets in 2h15m0s.'
  ].join('\n'));

  // Seed AGY conversation DB + CLI log for exact per-window token & cost attribution
  const nowSec = Math.floor(Date.UTC(2026, 11, 11, 10, 0, 0) / 1000); // 18:00 CST
  const reset5hSec = nowSec + 3 * 3600; // start = nowSec - 2h
  const genTsSec = nowSec - 1800; // inside [start, reset5hSec]
  const convId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  fs.writeFileSync(path.join(mainLogDir, 'cli-20261211_170000.log'), [
    `I1211 17:00:00.000 1 a.go:1] applyAuthResult: email=${email2}`,
    `I1211 17:00:01.000 1 a.go:2] Resuming conversation ${convId}`
  ].join('\n'));
  createConvDb(path.join(convDir, `${convId}.db`), [[1, genTsSec], [2, genTsSec + 60]], [
    { stepIndex: 1, responseId: 'agy-gem-1', modelId: 'gemini-4-neon', input: 10000, output: 2000, cacheRead: 88000, cacheWrite: 0 },
    { stepIndex: 2, responseId: 'agy-cl-1', modelId: 'claude-sonnet-5-5-medium', input: 20000, output: 4000, cacheRead: 176000, cacheWrite: 0 }
  ]);

  const env = makeIsolatedEnv(home);
  // Warm agy-accounts v2 cache first (just like run.cjs does)
  agy.scanAgyAccounts({ homeDir: home, stateDir, env, platform: 'linux', timeZone: 'Asia/Shanghai', nowMs: nowSec * 1000 });

  let oauthUsedFrac = 0.80; // 20% used
  const mockOauthMod = {
    _officialOAuthClient: () => ({ clientId: 'cid', clientSecret: 'csec' }),
    async fetchRemoteSnapshot(account, deps) {
      // Simulate in-memory token renewal callback
      await deps.onCredentialRenewed?.(account, { ...account.credential, accessToken: 'new-in-mem-tok' }, account.credential);
      return {
        accountEmail: account.accountEmail,
        accountPlan: 'Google AI Ultra',
        windows: [
          { kind: 'session', name: 'Gemini 5-hour', remainingFraction: oauthUsedFrac, resetTime: new Date(reset5hSec * 1000).toISOString() },
          { kind: 'session', name: 'Claude/GPT 5-hour', remainingFraction: 0.50, resetTime: new Date(reset5hSec * 1000).toISOString() }
        ]
      };
    }
  };
  const mockProbeMod = {
    async probe() {
      return {
        accountEmail: email1,
        accountPlan: 'Google AI Ultra',
        windows: [
          { kind: 'session', name: 'Gemini 5-hour', remainingFraction: 0.65, resetTime: new Date(reset5hSec * 1000).toISOString() }
        ]
      };
    }
  };

  const historyDaily = [{
    date: '2026-12-11',
    tokens: 300000,
    cost: 6.0,
    perClient: { antigravity: { tokens: 300000, cost: 6.0 } },
    perModel: {
      'gemini-4-neon': { tokens: 100000, cost: 1.5 },
      'claude-sonnet-5-5-medium': { tokens: 200000, cost: 4.5 }
    }
  }];

  // Tick 1: collects Tier 1 OAuth (email2), Tier 2 RPC (email1), and 2 log429 anchors!
  const tick1Hashes = new Map();
  const p1 = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    historyDaily,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod,
    collectWindowHashes: tick1Hashes
  });

  // OAuth token file on disk must NEVER be mutated!
  assert.equal(fs.readFileSync(oauthFile, 'utf8'), originalOauthContent);
  // Zero raw emails or tokens in payload!
  const p1Json = JSON.stringify(p1);
  assert.equal(p1Json.includes(email1), false);
  assert.equal(p1Json.includes(email2), false);
  assert.equal(p1Json.includes('secret-access-tok'), false);
  assert.equal(p1Json.includes('secret-refresh-tok'), false);

  // Verify pool separation in token/cost attribution!
  const gem2 = p1.windows.find((w) => w.accountKey === key2 && w.pool === 'gemini' && w.kind === '5h' && w.source === 'oauth');
  const cl2 = p1.windows.find((w) => w.accountKey === key2 && w.pool === 'claude_gpt' && w.kind === '5h' && w.source === 'oauth');
  const gem1 = p1.windows.find((w) => w.accountKey === key1 && w.pool === 'gemini' && w.kind === '5h' && w.source === 'rpc');
  const log429_7d = p1.windows.find((w) => w.accountKey === key2 && w.pool === 'claude_gpt' && w.kind === '7d' && w.source === 'log429');
  const log429_5h = p1.windows.find((w) => w.accountKey === key2 && w.pool === 'gemini' && w.kind === '5h' && w.source === 'log429');
  assert.ok(gem2 && cl2 && gem1 && log429_7d && log429_5h);

  assert.equal(gem2.tokens, 100000);
  assert.equal(gem2.cost, 1.5);
  assert.equal(gem2.messages, 1);
  assert.equal(gem2.pts[0][1], 200);

  assert.equal(cl2.tokens, 200000);
  assert.equal(cl2.cost, 4.5);
  assert.equal(cl2.messages, 1);
  assert.equal(cl2.pts[0][1], 500);

  assert.equal(gem1.pts[0][1], 350);
  assert.equal(log429_7d.pts[0][1], 1000);
  assert.equal(log429_5h.pts[0][1], 1000);

  // Tick 2 (+30 min): SAME usage %, NO new local tokens -> idle plateau deferred, delta returns null!
  const p2 = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 1800) * 1000,
    historyDaily,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod,
    ackedWindowHashes: tick1Hashes
  });
  assert.equal(p2, null, 'unchanged usage % and tokens must return null to preserve idle heartbeat');

  // Tick 3 (+60 min): usage jumps from 20% -> 55% (remaining 0.45) -> emits ONLY changed gem2 window WITH plateau corner!
  oauthUsedFrac = 0.45;
  const tick3Hashes = new Map();
  const p3 = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 3600) * 1000,
    historyDaily,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod,
    ackedWindowHashes: tick1Hashes,
    collectWindowHashes: tick3Hashes
  });
  assert.ok(p3);
  assert.equal(p3.windows.length, 1, 'only the changed Gemini 5h window should be emitted on delta');
  assert.equal(p3.windows[0].accountKey, key2);
  assert.equal(p3.windows[0].pool, 'gemini');
  // pts should contain [120, 200], plateau corner [150, 200], and jump [180, 550]!
  assert.deepEqual(p3.windows[0].pts, [[120, 200], [150, 200], [180, 550]]);

  // Verify persistence across memory cache reset
  qw.resetMemoryCaches(stateDir);
  const reloaded = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 3600) * 1000,
    historyDaily,
    skipLiveProbes: true
  });
  const reloadedGem2 = reloaded.windows.find((w) => w.accountKey === key2 && w.pool === 'gemini' && w.source === 'oauth');
  assert.deepEqual(reloadedGem2.pts, [[120, 200], [150, 200], [180, 550]]);
});

test('TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED=0 disables collector and maxBytes/128-cap trims oldest windows cleanly', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-budget-test-')));
  const stateDir = path.join(home, 'state');
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  // Opt-out returns null immediately
  const disabled = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    stateDir,
    env: makeIsolatedEnv(home, { TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED: '0' }),
    skipLiveProbes: true
  });
  assert.equal(disabled, null);

  // Build 140 synthetic windows -> >128 cap keeps 128 newest; tight maxBytes trims oldest and deletes dropped hashes
  const nowSec = Math.floor(Date.now() / 1000);
  const acctKey = qw.codexAccountKey('budget-acct');
  const windows = [];
  const collectHashes = new Map();
  for (let i = 0; i < 140; i += 1) {
    const resetSec = nowSec - (140 - i) * 3600;
    const w = {
      provider: 'codex',
      accountKey: acctKey,
      pool: 'codex',
      poolLabel: 'Codex',
      kind: '5h',
      windowMin: 300,
      startSec: resetSec - 18000,
      resetSec,
      plan: 'Pro',
      source: 'codex_jsonl',
      observedAtSec: resetSec - 60,
      pts: [[10, 100], [100, 500]],
      tokens: 1000 * i,
      cost: 0.1 * i,
      messages: i
    };
    windows.push(w);
    collectHashes.set(qw.windowIdentityKey(w), qw.hashWindowEntry(w));
  }
  const accounts = { [acctKey]: { provider: 'codex', hint: 'b***t@e***', plan: 'Pro' } };

  // Test 128 hard cap
  const hashesCap = new Map(collectHashes);
  const capped = qw.trimQuotaWindowsToBudget({ version: 1, accounts, windows }, 512 * 1024, hashesCap);
  assert.equal(capped.windows.length, 128);
  assert.equal(capped.windows[0].resetSec, windows[12].resetSec, 'oldest 12 windows must be dropped');
  assert.equal(hashesCap.size, 128, 'dropped windows must be removed from collectWindowHashes');

  // Test tight byte budget
  const hashesTight = new Map(collectHashes);
  const tightBudget = 1200;
  const trimmed = qw.trimQuotaWindowsToBudget({ version: 1, accounts, windows }, tightBudget, hashesTight);
  assert.ok(trimmed && trimmed.windows.length > 0 && trimmed.windows.length < 10);
  assert.ok(Buffer.byteLength(JSON.stringify(trimmed), 'utf8') <= tightBudget);
  assert.equal(trimmed.windows.at(-1).resetSec, windows.at(-1).resetSec, 'newest window must always be kept');
  assert.equal(hashesTight.size, trimmed.windows.length);
});
