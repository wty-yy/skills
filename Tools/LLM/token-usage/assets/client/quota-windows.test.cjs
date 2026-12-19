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

  // Masked email hint matches agy-accounts.cjs across every prefix length
  for (const [raw, expected] of [
    ['x@example.com', '***@example.com'],
    ['ab@example.com', 'a***@example.com'],
    ['abc@example.com', 'ab***@example.com'],
    ['abcd@example.com', 'ab***@example.com'],
    ['john@example.com', 'jo***@example.com'],
    ['alice@example.com', 'al***e@example.com'],
    ['abcde@example.com', 'ab***e@example.com'],
    ['abcdef@example.com', 'ab***ef@example.com'],
    ['alice.smith@example.com', 'al***th@example.com']
  ]) {
    assert.equal(qw.maskEmailHint(raw), expected);
    assert.equal(qw.maskEmailHint(raw), agy.maskEmailHint(raw));
  }

  // preferBetterHint matches agy-accounts.cjs and never downgrades 2-char prefix hints
  for (const [incoming, existing, expected] of [
    ['al***th@gmail.com', 'a***h@g***', 'al***th@gmail.com'],
    ['a***h@g***', 'al***th@gmail.com', 'al***th@gmail.com'],
    ['ab***e@gmail.com', 'a***e@gmail.com', 'ab***e@gmail.com'],
    ['a***e@gmail.com', 'ab***e@gmail.com', 'ab***e@gmail.com'],
    ['jo***@gmail.com', 'j***n@gmail.com', 'jo***@gmail.com'],
    ['j***n@gmail.com', 'jo***@gmail.com', 'jo***@gmail.com'],
    ['ab***@gmail.com', 'a***@gmail.com', 'ab***@gmail.com'],
    ['a***@gmail.com', 'ab***@gmail.com', 'ab***@gmail.com'],
    ['ab***ef@gmail.com', 'ab***e@gmail.com', 'ab***ef@gmail.com'],
    ['ab***e@gmail.com', 'ab***ef@gmail.com', 'ab***ef@gmail.com']
  ]) {
    assert.equal(qw.preferBetterHint(incoming, existing), expected);
    assert.equal(qw.preferBetterHint(incoming, existing), agy.preferBetterHint(incoming, existing));
  }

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

  // Zero raw email/UUID/local-part anywhere!
  const serialized = JSON.stringify(res1);
  assert.equal(serialized.includes(acctMainUuid), false);
  assert.equal(serialized.includes(acctOldUuid), false);
  assert.equal(serialized.includes(mainEmail), false);
  assert.equal(serialized.includes('codex.owner'), false);

  assert.equal(res1.accounts[mainKey].hint, 'co***er@example.com');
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
  const accounts = { [acctKey]: { provider: 'codex', hint: 'bu***ct@example.com', plan: 'Pro' } };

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

test('auto-upgrades legacy ***-domain hints in quota-windows-state.json (live, log429, offline fallback) and Codex auth', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-hint-upgrade-')));
  const stateDir = path.join(home, 'state');
  const codexHome = path.join(home, '.codex');
  const codexSessDir = path.join(codexHome, 'sessions', '2026', '12');
  const oauthDir = path.join(home, '.gemini', 'antigravity-cli');
  const logDir = path.join(oauthDir, 'log');
  fs.mkdirSync(codexSessDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const agyEmail = 'oauth.upgrade@gmail.com';
  const agyKey = qw.agyAccountKey(agyEmail);
  const logEmail = 'log429.owner@example.com';
  const logKey = qw.agyAccountKey(logEmail);
  const codexUuid = '55555555-4444-4333-8222-111111111111';
  const codexKey = qw.codexAccountKey(codexUuid);

  const oauthFile = path.join(oauthDir, 'antigravity-oauth-token');
  fs.writeFileSync(oauthFile, JSON.stringify({
    token: { access_token: 'tok-a', refresh_token: 'tok-r', expiry: '2026-12-12T00:00:00Z' },
    id_token_email: agyEmail
  }));

  const logFile = path.join(logDir, 'cli-20261210_180000.log');
  fs.writeFileSync(logFile, [
    `I1210 18:00:01.000 1 auth.go:1] applyAuthResult: email=${logEmail}`,
    'E1210 18:05:00.000 1 err.go:1] transport error (ResourceExhausted, HTTP 429): Gemini model quota reached. Resets in 2h0m0s.'
  ].join('\n'));
  const logStat = fs.statSync(logFile);

  const nowSec = Math.floor(Date.UTC(2026, 11, 11, 10, 0, 0) / 1000);
  const reset5h = nowSec + 3 * 3600;
  const start5h = reset5h - 300 * 60;
  const resetLog = Math.floor(new Date(2026, 11, 10, 20, 5, 0).getTime() / 1000);
  const startLog = resetLog - 300 * 60;

  // Seed persisted quota-windows-state.json with OLD legacy ***-domain hints & matching log429Cache stamp
  const stateFile = path.join(stateDir, 'quota-windows-state.json');
  const seedLegacyState = () => {
    fs.writeFileSync(stateFile, JSON.stringify({
      version: 1,
      accounts: {
        [agyKey]: { provider: 'antigravity', hint: 'o***e@g***', plan: 'Google AI Ultra', lastSeenSec: nowSec - 60 },
        [logKey]: { provider: 'antigravity', hint: 'l***r@e***', plan: '', lastSeenSec: resetLog - 7200 }
      },
      windows: [
        {
          provider: 'antigravity',
          accountKey: agyKey,
          pool: 'gemini',
          poolLabel: 'Gemini',
          kind: '5h',
          windowMin: 300,
          startSec: start5h,
          resetSec: reset5h,
          plan: 'Google AI Ultra',
          source: 'oauth',
          observedAtSec: nowSec - 60,
          pts: [[120, 200]],
          pendingFlatDtMin: null
        },
        {
          provider: 'antigravity',
          accountKey: logKey,
          pool: 'gemini',
          poolLabel: 'Gemini',
          kind: '5h',
          windowMin: 300,
          startSec: startLog,
          resetSec: resetLog,
          plan: '',
          source: 'log429',
          observedAtSec: resetLog - 7200,
          pts: [[180, 1000]],
          pendingFlatDtMin: null
        }
      ],
      log429Cache: {
        [logFile]: {
          mtimeMs: logStat.mtimeMs,
          size: logStat.size,
          anchors: [{
            accountKey: logKey,
            hint: 'l***r@e***',
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: startLog,
            resetSec: resetLog,
            dtMin: 180,
            usedTenths: 1000,
            observedAtSec: resetLog - 7200,
            source: 'log429'
          }]
        }
      }
    }));
  };
  seedLegacyState();

  // Seed Codex session + auth.json
  const codexAuthFile = path.join(codexHome, 'auth.json');
  fs.writeFileSync(codexAuthFile, JSON.stringify({
    auth_mode: 'chatgpt',
    tokens: {
      account_id: codexUuid,
      id_token: makeJwt({
        email: 'codex.one@example.com',
        'https://api.openai.com/auth': { chatgpt_account_id: codexUuid, chatgpt_plan_type: 'pro' }
      })
    }
  }));
  fs.writeFileSync(path.join(codexSessDir, 'rollout-upgrade.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: new Date((nowSec - 600) * 1000).toISOString(), payload: { creator_account_id: codexUuid } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date((nowSec - 600) * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: { total_token_usage: { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 } },
        rate_limits: {
          limit_id: 'codex',
          primary: { used_percent: 25, window_minutes: 300, resets_at: reset5h },
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');

  const env = makeIsolatedEnv(home);
  const mockOauthMod = {
    _officialOAuthClient: () => ({ clientId: 'cid', clientSecret: 'csec' }),
    async fetchRemoteSnapshot(account) {
      return {
        accountEmail: account.accountEmail,
        accountPlan: 'Google AI Ultra',
        windows: [{ kind: 'session', name: 'Gemini 5-hour', remainingFraction: 0.80, resetTime: new Date(reset5h * 1000).toISOString() }]
      };
    }
  };

  // Pre-seed ackedWindowHashes with the OLD legacy hint hash to verify hint upgrade busts delta filter!
  const legacyAgyWin = {
    provider: 'antigravity', accountKey: agyKey, pool: 'gemini', poolLabel: 'Gemini', kind: '5h',
    windowMin: 300, startSec: start5h, resetSec: reset5h, plan: 'Google AI Ultra', source: 'oauth',
    observedAtSec: nowSec - 60, pts: [[120, 200]], tokens: 0, cost: 0, messages: 0
  };
  const legacyLogWin = {
    provider: 'antigravity', accountKey: logKey, pool: 'gemini', poolLabel: 'Gemini', kind: '5h',
    windowMin: 300, startSec: startLog, resetSec: resetLog, plan: '', source: 'log429',
    observedAtSec: resetLog - 7200, pts: [[180, 1000]], tokens: 0, cost: 0, messages: 0
  };
  const ackedWithLegacy = new Map([
    [qw.windowIdentityKey(legacyAgyWin), qw.hashWindowEntry(legacyAgyWin, 'o***e@g***')],
    [qw.windowIdentityKey(legacyLogWin), qw.hashWindowEntry(legacyLogWin, 'l***r@e***')]
  ]);

  const collectedHashes = new Map();
  const res = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    codexHome,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    oauthMod: mockOauthMod,
    ackedWindowHashes: ackedWithLegacy,
    collectWindowHashes: collectedHashes
  });
  assert.ok(res, 'upgraded hints must emit windows even when usage points are unchanged');
  assert.equal(res.accounts[agyKey].hint, 'oa***de@gmail.com');
  assert.equal(res.accounts[logKey].hint, 'lo***er@example.com');
  assert.equal(res.accounts[codexKey].hint, 'co***ne@example.com');

  // Persisted state must now hold full-domain hints
  const persisted = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(persisted.accounts[agyKey].hint, 'oa***de@gmail.com');
  assert.equal(persisted.accounts[logKey].hint, 'lo***er@example.com');

  // Next idle tick with updated hashes returns null
  const idleRes = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    codexHome,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 120) * 1000,
    oauthMod: mockOauthMod,
    ackedWindowHashes: collectedHashes
  });
  assert.equal(idleRes, null);

  // Codex auth.json email change emits upgraded hint without modifying session JSONL
  fs.writeFileSync(codexAuthFile, JSON.stringify({
    auth_mode: 'chatgpt',
    tokens: {
      account_id: codexUuid,
      id_token: makeJwt({
        email: 'codex.two@example.org',
        'https://api.openai.com/auth': { chatgpt_account_id: codexUuid, chatgpt_plan_type: 'pro' }
      })
    }
  }));
  const codexHintChanged = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    codexHome,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 180) * 1000,
    oauthMod: mockOauthMod,
    ackedWindowHashes: collectedHashes
  });
  assert.ok(codexHintChanged);
  assert.equal(codexHintChanged.accounts[codexKey].hint, 'co***wo@example.org');

  // Offline skipLiveProbes fallback also upgrades legacy hint in quota-windows-state.json from local OAuth file
  qw.resetMemoryCaches(stateDir);
  seedLegacyState();
  const offlineRes = await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    skipLiveProbes: true
  });
  assert.equal(offlineRes.accounts[agyKey].hint, 'oa***de@gmail.com');
  assert.equal(offlineRes.accounts[logKey].hint, 'lo***er@example.com');
});

test('AGY IDE fallback prefers freshest app_storage.json over stale state.vscdb and Tier 2 RPC feeds recordObservedIdeAccount', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-agy2-test-')));
  const stateDir = path.join(home, 'state');
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const staleEmail = 'stale.v1@example.com';
  const freshEmail = 'fresh.v2@example.org';
  const staleKey = qw.agyAccountKey(staleEmail);
  const freshKey = qw.agyAccountKey(freshEmail);

  const stateDb = path.join(home, '.config', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
  const appStorage = path.join(home, '.config', 'Antigravity', 'app_storage.json');
  fs.mkdirSync(path.dirname(stateDb), { recursive: true });
  const db = new DatabaseSync(stateDb);
  db.exec('CREATE TABLE IF NOT EXISTS ItemTable (key TEXT PRIMARY KEY, value TEXT);');
  db.prepare("INSERT OR REPLACE INTO ItemTable (key, value) VALUES ('antigravityAuthStatus', ?)")
    .run(JSON.stringify({ name: 'Stale User', email: staleEmail }));
  db.close();

  const nowSec = Math.floor(Date.UTC(2026, 11, 13, 12, 0, 0) / 1000);
  const reset5hSec = nowSec + 3 * 3600;
  const tOldSec = Math.floor(Date.UTC(2026, 3, 10, 9, 0, 0) / 1000);
  const tNewSec = nowSec - 600;
  fs.utimesSync(stateDb, tOldSec, tOldSec);
  fs.writeFileSync(appStorage, JSON.stringify({ 'agy.onboarding.lastLoginUsername': freshEmail }));
  fs.utimesSync(appStorage, tNewSec, tNewSec);

  const env = makeIsolatedEnv(home);
  const sources = agy.discoverAgySources({ homeDir: home, env, platform: 'linux' });
  assert.equal(sources.ideStates.length, 2);
  assert.equal(qw.resolveIdeFallbackEmail(sources), freshEmail);

  // 1. Tier 2 RPC snapshot WITHOUT accountEmail falls back to freshest app_storage.json (NOT stale state.vscdb)
  const fallbackRes = await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    probeMod: {
      async probe() {
        return {
          accountEmail: '',
          accountPlan: 'Google AI Pro',
          windows: [
            { kind: 'session', name: 'Gemini 5-hour', remainingFraction: 0.70, resetTime: new Date(reset5hSec * 1000).toISOString() }
          ]
        };
      }
    }
  });
  assert.ok(fallbackRes.accounts[freshKey], 'freshest app_storage.json account must win in RPC fallback');
  assert.equal(fallbackRes.accounts[freshKey].hint, 'fr***v2@example.org');
  assert.equal(Object.hasOwn(fallbackRes.accounts, staleKey), false, 'stale state.vscdb must not be used');

  // 2. Tier 3 CLI fallback with coexisting state.vscdb + app_storage.json also picks freshest app_storage.json
  const cliStateDir = path.join(home, 'state-cli');
  t.after(() => qw.resetMemoryCaches(cliStateDir));
  const cliRes = await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir: cliStateDir,
    env: makeIsolatedEnv(home, { TOKEN_MONITOR_QUOTA_CLI_FALLBACK: '1' }),
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    cliQuotaMod: {
      async readAntigravityCliQuota() {
        return {
          accountPlan: 'Google AI Pro',
          windows: [
            { kind: 'session', name: 'Gemini 5-hour', remainingFraction: 0.60, resetTime: new Date(reset5hSec * 1000).toISOString() }
          ]
        };
      }
    }
  });
  assert.ok(cliRes.accounts[freshKey]);
  assert.equal(Object.hasOwn(cliRes.accounts, staleKey), false);

  // 3. Tier 2 RPC snapshot WITH valid accountEmail feeds recordObservedIdeAccount() even with ZERO IDE state files
  const rpcHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-rpc-feed-')));
  const rpcStateDir = path.join(rpcHome, 'state');
  t.after(() => {
    qw.resetMemoryCaches(rpcStateDir);
    agy.resetMemoryCaches(rpcStateDir);
    fs.rmSync(rpcHome, { recursive: true, force: true });
  });

  const rpcEmail = 'rpc.desktop@example.com';
  const rpcKey = qw.agyAccountKey(rpcEmail);
  const rpcEnv = makeIsolatedEnv(rpcHome);

  // Pre-populate tokscale IDE session cache (no state.vscdb and no app_storage.json exist!)
  const ideCacheDir = path.join(rpcHome, '.config', 'tokscale', 'antigravity-cache', 'sessions');
  fs.mkdirSync(ideCacheDir, { recursive: true });
  fs.writeFileSync(path.join(ideCacheDir, '56565656-5656-4565-8565-565656565656-rpc.jsonl'), [
    JSON.stringify({
      responseId: 'rpc-attr-1',
      modelId: 'gemini-4-neon',
      input: 12000,
      output: 3000,
      cacheRead: 5000,
      cacheWrite: 0,
      timestamp: new Date((nowSec - 120) * 1000).toISOString()
    })
  ].join('\n'));

  // Warm agy-accounts v2 cache before RPC runs (like run.cjs does when no IDE state file exists)
  agy.scanAgyAccounts({ homeDir: rpcHome, stateDir: rpcStateDir, env: rpcEnv, platform: 'linux', timeZone: 'Asia/Shanghai', nowMs: (nowSec - 60) * 1000 });

  const rpcProbeMod = {
    async probe() {
      return {
        accountEmail: rpcEmail,
        accountPlan: 'Google AI Ultra',
        windows: [
          { kind: 'session', name: 'Gemini 5-hour', remainingFraction: 0.75, resetTime: new Date(reset5hSec * 1000).toISOString() }
        ]
      };
    }
  };

  const rpcRes = await qw.collectAgyQuotaWindows({
    homeDir: rpcHome,
    stateDir: rpcStateDir,
    env: rpcEnv,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: nowSec * 1000,
    probeMod: rpcProbeMod
  });

  const timelineFile = path.join(rpcStateDir, 'agy-auth-timeline.json');
  const persistedTl = JSON.parse(fs.readFileSync(timelineFile, 'utf8'));
  assert.equal(persistedTl.sources['rpc:antigravity'].accountKey, rpcKey);
  assert.equal(persistedTl.sources['rpc:antigravity'].hint, 'rp***op@example.com');
  assert.equal(persistedTl.events.some((e) => e.kind === 'ide' && e.source === 'rpc' && e.accountKey === rpcKey), true);

  // Window usage attribution immediately picks up the RPC-recorded IDE account!
  const rpcWin = rpcRes.windows.find((w) => w.accountKey === rpcKey && w.pool === 'gemini' && w.kind === '5h');
  assert.ok(rpcWin);
  assert.equal(rpcWin.tokens, 20000);
  assert.equal(rpcWin.messages, 1);

  // Subsequent steady RPC tick causes ZERO rewrites to agy-auth-timeline.json
  const pinned = new Date((nowSec - 300) * 1000);
  fs.utimesSync(timelineFile, pinned, pinned);
  const tlMtimeBefore = fs.statSync(timelineFile).mtimeMs;
  await qw.collectAgyQuotaWindows({
    homeDir: rpcHome,
    stateDir: rpcStateDir,
    env: rpcEnv,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    nowMs: (nowSec + 120) * 1000,
    probeMod: rpcProbeMod
  });
  assert.equal(fs.statSync(timelineFile).mtimeMs, tlMtimeBefore, 'repeat RPC snapshot with same email must not rewrite agy-auth-timeline.json');
});

test('collectCodexAccountDaily handles multi-account attribution, thread_settings_applied fallback, no-rate_limits turns, 90d backfill, knownAccounts switch preservation, weighted cost scaling, and incremental appends', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-codex-daily-')));
  const stateDir = path.join(home, 'state');
  const codexHome = path.join(home, '.codex');
  const sessDir = path.join(codexHome, 'sessions', '2026', '12');
  const oldSessDir = path.join(codexHome, 'sessions', '2026', '09');
  fs.mkdirSync(sessDir, { recursive: true });
  fs.mkdirSync(oldSessDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const uuidA = 'aaaaaaaa-1111-4111-8111-111111111111';
  const uuidB = 'bbbbbbbb-2222-4222-8222-222222222222';
  const emailA = 'codex.alpha@example.com';
  const emailB = 'codex.beta@example.org';
  const keyA = qw.codexAccountKey(uuidA);
  const keyB = qw.codexAccountKey(uuidB);
  const authPath = path.join(codexHome, 'auth.json');

  const writeAuth = (uuid, email, planType) => {
    fs.writeFileSync(authPath, JSON.stringify({
      auth_mode: 'chatgpt',
      tokens: {
        account_id: uuid,
        id_token: makeJwt({
          email,
          'https://api.openai.com/auth': { chatgpt_account_id: uuid, chatgpt_plan_type: planType }
        })
      }
    }));
  };
  writeAuth(uuidA, emailA, 'pro');

  // Seed legacy v1 cache to verify bump to CODEX_CACHE_VERSION=3 forces clean one-time backfill
  fs.mkdirSync(stateDir, { recursive: true });
  const cachePath = path.join(stateDir, 'quota-codex-cache.json');
  fs.writeFileSync(cachePath, JSON.stringify({ version: 1, files: { '/stale/v1.jsonl': { mtimeMs: 1, size: 1 } } }));

  const nowSec = Math.floor(Date.UTC(2026, 11, 14, 4, 0, 0) / 1000); // 2026-12-14 12:00 CST
  const nowMs = nowSec * 1000;
  const reset5h = nowSec + 3 * 3600;
  const t1Sec = nowSec - 3600;
  const t2Sec = nowSec - 1800;
  const tOldSec = nowSec - 90 * 86400; // 90d ago: > 60d window retention, < 365d daily retention

  // File A1: explicit creator_account_id=uuidA, thread_settings_applied fallback model, turn_context override, and token_count WITHOUT rate_limits
  const fA1 = path.join(sessDir, 'rollout-a1.jsonl');
  fs.writeFileSync(fA1, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(t1Sec * 1000).toISOString(), payload: { creator_account_id: uuidA } }),
    JSON.stringify({ type: 'event_msg', timestamp: new Date(t1Sec * 1000).toISOString(), payload: { type: 'thread_settings_applied', thread_settings: { model: 'gpt-6.2-sol' } } }),
    // Token count WITHOUT rate_limits -> must still count in daily under gpt-6.2-sol!
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(t1Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 20000, cached_input_tokens: 10000, cache_write_input_tokens: 0, output_tokens: 1000, total_tokens: 21000 },
          last_token_usage: { input_tokens: 20000, cached_input_tokens: 10000, cache_write_input_tokens: 0, output_tokens: 1000, total_tokens: 21000 }
        },
        rate_limits: null
      }
    }),
    // turn_context overrides model, and subsequent thread_settings_applied must NOT clobber turn_context
    JSON.stringify({ type: 'turn_context', timestamp: new Date((t1Sec + 60) * 1000).toISOString(), payload: { model: 'gpt-6-astra' } }),
    JSON.stringify({ type: 'event_msg', timestamp: new Date((t1Sec + 61) * 1000).toISOString(), payload: { type: 'thread_settings_applied', thread_settings: { model: 'should-not-override' } } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(t2Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 30000, cached_input_tokens: 10000, cache_write_input_tokens: 0, output_tokens: 3000, total_tokens: 33000 },
          last_token_usage: { input_tokens: 10000, cached_input_tokens: 0, cache_write_input_tokens: 0, output_tokens: 2000, total_tokens: 12000 }
        },
        rate_limits: {
          limit_id: 'codex',
          primary: { used_percent: 20, window_minutes: 300, resets_at: reset5h },
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');

  // File B1: creator_account_id=uuidB, same day, higher output weight on gpt-6.2-sol, plan_type='plus'
  const fB1 = path.join(sessDir, 'rollout-b1.jsonl');
  fs.writeFileSync(fB1, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(t1Sec * 1000).toISOString(), payload: { creator_account_id: uuidB } }),
    JSON.stringify({ type: 'turn_context', timestamp: new Date(t1Sec * 1000).toISOString(), payload: { model: 'gpt-6.2-sol' } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(t1Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 20000, cached_input_tokens: 0, cache_write_input_tokens: 0, output_tokens: 6000, total_tokens: 26000 },
          last_token_usage: { input_tokens: 20000, cached_input_tokens: 0, cache_write_input_tokens: 0, output_tokens: 6000, total_tokens: 26000 }
        },
        rate_limits: {
          limit_id: 'codex',
          primary: { used_percent: 35, window_minutes: 300, resets_at: reset5h },
          plan_type: 'plus'
        }
      }
    })
  ].join('\n') + '\n');

  // File Old: 90 days ago, no model set -> codex-unknown in daily, pruned from 60d quotaWindows!
  const fOld = path.join(oldSessDir, 'rollout-old-90d.jsonl');
  fs.writeFileSync(fOld, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(tOldSec * 1000).toISOString(), payload: { creator_account_id: uuidA } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(tOldSec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 4000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 5000 },
          last_token_usage: { input_tokens: 4000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 5000 }
        },
        rate_limits: {
          limit_id: 'codex',
          primary: { used_percent: 50, window_minutes: 300, resets_at: tOldSec + 3600 },
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');
  fs.utimesSync(fOld, tOldSec, tOldSec);

  const oldDate = agy.localDateKey(tOldSec * 1000, 'Asia/Shanghai');
  const historyDaily = [
    {
      date: '2026-12-14',
      tokens: 59000,
      cost: 12.0,
      perClient: { codex: { tokens: 59000, cost: 12.0 } },
      perModel: {
        'gpt-6.2-sol': { tokens: 47000, cost: 6.6 },
        'gpt-6-astra': { tokens: 12000, cost: 5.4 }
      }
    },
    {
      date: oldDate,
      tokens: 5000,
      cost: 1.25,
      perClient: { codex: { tokens: 5000, cost: 1.25 } }
    }
  ];

  const env = makeIsolatedEnv(home);
  const res1 = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs, timeZone: 'Asia/Shanghai', historyDaily });
  const serialized1 = JSON.stringify({ accounts: res1.accounts, days: [...res1.dailyByDate.entries()] });
  assert.equal(serialized1.includes(emailA), false);
  assert.equal(serialized1.includes(emailB), false);
  assert.equal(serialized1.includes(uuidA), false);
  assert.equal(serialized1.includes(uuidB), false);

  assert.equal(res1.accounts[keyA].provider, 'codex');
  assert.equal(res1.accounts[keyA].hint, 'co***ha@example.com');
  assert.equal(res1.accounts[keyA].plan, 'Pro');
  assert.equal(res1.accounts[keyA].firstSeen, new Date(tOldSec * 1000).toISOString());
  assert.equal(res1.accounts[keyA].lastSeen, new Date(t2Sec * 1000).toISOString());
  assert.equal(res1.accounts[keyB].plan, 'Plus');
  assert.equal(res1.accounts[keyB].hint, '');

  const dec14 = res1.dailyByDate.get('2026-12-14');
  assert.ok(dec14);
  assert.equal(dec14[keyA].tokens, 33000);
  assert.equal(dec14[keyA].messages, 2);
  assert.equal(dec14[keyA].cacheReadTokens, 10000);
  assert.equal(dec14[keyA].outputTokens, 3000);
  assert.equal(dec14[keyA].unclassifiedTokens, 0);
  assert.equal(dec14[keyA].perModel['gpt-6.2-sol'].tokens, 21000);
  assert.equal(dec14[keyA].perModel['gpt-6-astra'].tokens, 12000);
  assert.equal(Object.hasOwn(dec14[keyA].perModel, 'should-not-override'), false);

  // Weighted cost split on gpt-6.2-sol: A weight = 10000*1 + 10000*0.1 + 1000*5 = 16000; B weight = 20000*1 + 6000*5 = 50000 (total 66000)
  // So A gets 6.6*(16/66) = 1.6 on gpt-6.2-sol + 5.4 on gpt-6-astra = 7.0; B gets 6.6*(50/66) = 5.0! Total = 12.0 exact!
  assert.equal(Math.round(dec14[keyA].cost * 1e6) / 1e6, 7.0);
  assert.equal(Math.round(dec14[keyB].cost * 1e6) / 1e6, 5.0);
  assert.equal(Math.round((dec14[keyA].cost + dec14[keyB].cost) * 1e6) / 1e6, 12.0);

  // 90-day-old file appears in daily (under codex-unknown) with scaled cost, but NOT in 60d quotaWindows!
  const oldRow = res1.dailyByDate.get(oldDate);
  assert.equal(oldRow[keyA].tokens, 5000);
  assert.equal(oldRow[keyA].cost, 1.25);
  assert.equal(oldRow[keyA].perModel['codex-unknown'].tokens, 5000);

  // Verify shared mem.codexCache: scanCodexQuotaWindows reuses cache with ZERO openSync calls on unchanged files
  const origOpenSync = fs.openSync;
  let openCalls = 0;
  fs.openSync = (...args) => { openCalls += 1; return origOpenSync.apply(fs, args); };
  let qwRes;
  try {
    qwRes = qw.scanCodexQuotaWindows({ homeDir: home, codexHome, stateDir, env, nowMs, timeZone: 'Asia/Shanghai', historyDaily });
  } finally {
    fs.openSync = origOpenSync;
  }
  assert.equal(openCalls, 0, 'scanCodexQuotaWindows must reuse mem.codexCache with 0 file opens');
  assert.equal(qwRes.windows.every((w) => w.resetSec >= nowSec - 60 * 86400), true, '90d-old window must be pruned from quotaWindows');

  // Verify persisted v3 cache & knownAccounts preservation across auth.json switch from A -> B!
  const diskCache1 = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  assert.equal(diskCache1.version, 3);
  assert.equal(diskCache1.knownAccounts[keyA].hint, 'co***ha@example.com');
  assert.equal(diskCache1.knownAccounts[keyA].plan, 'Pro');
  assert.ok(diskCache1.knownAccounts[keyA].planSec > 0);
  assert.equal(diskCache1.knownAccounts[keyB].plan, 'Plus');
  assert.ok(diskCache1.knownAccounts[keyB].planSec > 0);

  writeAuth(uuidB, emailB, 'team');
  const resSwitched = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: nowMs + 10_000, timeZone: 'Asia/Shanghai', historyDaily });
  assert.equal(resSwitched.accounts[keyA].hint, 'co***ha@example.com', 'switching to B must preserve A masked hint');
  assert.equal(resSwitched.accounts[keyA].plan, 'Pro', 'switching to B must preserve A plan');
  assert.equal(resSwitched.accounts[keyB].hint, 'co***ta@example.org');
  assert.equal(resSwitched.accounts[keyB].plan, 'Team');

  // Cold reload from disk preserves both knownAccounts AND incremental append does NOT double-count
  qw.resetMemoryCaches(stateDir);
  fs.appendFileSync(fA1, JSON.stringify({
    type: 'event_msg',
    timestamp: new Date((t2Sec + 120) * 1000).toISOString(),
    payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: 35000, cached_input_tokens: 12000, cache_write_input_tokens: 0, output_tokens: 4000, total_tokens: 39000 },
        last_token_usage: { input_tokens: 5000, cached_input_tokens: 2000, cache_write_input_tokens: 0, output_tokens: 1000, total_tokens: 6000 }
      },
      rate_limits: null
    }
  }) + '\n');
  const bumped = (Date.now() + 5000) / 1000;
  fs.utimesSync(fA1, bumped, bumped);

  const resIncr = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: nowMs + 120_000, timeZone: 'Asia/Shanghai', historyDaily });
  assert.equal(resIncr.accounts[keyA].hint, 'co***ha@example.com');
  assert.equal(resIncr.accounts[keyB].hint, 'co***ta@example.org');
  assert.equal(resIncr.dailyByDate.get('2026-12-14')[keyA].tokens, 39000, '33000 + 6000 incremental only, no double-counting');
  assert.equal(resIncr.dailyByDate.get('2026-12-14')[keyA].messages, 3);
  assert.equal(resIncr.dailyByDate.get('2026-12-14')[keyA].perModel['gpt-6-astra'].tokens, 18000);

  // getKnownAgyPlans reads quota-windows-state.json read-only (and returns {} on empty dir without writing)
  const emptyPlansDir = path.join(home, 'no-state');
  assert.deepEqual(qw.getKnownAgyPlans(emptyPlansDir), {});
  assert.equal(fs.existsSync(emptyPlansDir), false);

  const agyKey = qw.agyAccountKey('ultra.plan@gmail.com');
  fs.writeFileSync(path.join(stateDir, 'quota-windows-state.json'), JSON.stringify({
    version: 1,
    accounts: { [agyKey]: { provider: 'antigravity', hint: 'ul***an@gmail.com', plan: 'Google AI Ultra', lastSeenSec: nowSec } },
    windows: [],
    log429Cache: {}
  }));
  assert.deepEqual(qw.getKnownAgyPlans(stateDir), {
    [agyKey]: { plan: 'Google AI Ultra', planUpdatedAt: new Date(nowSec * 1000).toISOString() }
  });
});

test('Bug 1: Codex auth.json fresher plan (Pro -> Free) syncs with planUpdatedAt even with 0 new sessions or 0 total sessions', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-bug1-plan-')));
  const stateDir = path.join(home, 'state');
  const codexHome = path.join(home, '.codex');
  const sessDir = path.join(codexHome, 'sessions', '2026', '11');
  fs.mkdirSync(sessDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const uuidA = '11111111-aaaa-4111-8111-aaaaaaaaaaaa';
  const uuidB = '22222222-bbbb-4222-8222-bbbbbbbbbbbb';
  const keyA = qw.codexAccountKey(uuidA);
  const keyB = qw.codexAccountKey(uuidB);
  const authPath = path.join(codexHome, 'auth.json');

  const nov25Sec = Math.floor(Date.UTC(2026, 10, 25, 3, 25, 56) / 1000);
  const nov30ResetSec = Math.floor(Date.UTC(2026, 10, 30, 3, 25, 56) / 1000);
  const dec09Sec = Math.floor(Date.UTC(2026, 11, 9, 1, 20, 27) / 1000);
  const dec14Sec = Math.floor(Date.UTC(2026, 11, 14, 12, 0, 0) / 1000);
  const dec09Iso = new Date(dec09Sec * 1000).toISOString();

  const writeAuthAt = (uuid, email, planType, tsSec) => {
    fs.writeFileSync(authPath, JSON.stringify({
      auth_mode: 'chatgpt',
      tokens: {
        account_id: uuid,
        id_token: makeJwt({
          email,
          iat: tsSec,
          'https://api.openai.com/auth': { chatgpt_account_id: uuid, chatgpt_plan_type: planType }
        })
      }
    }));
    fs.utimesSync(authPath, tsSec, tsSec);
  };

  // Account A ran a Pro session on Nov 25, then auth.json stayed Pro initially
  writeAuthAt(uuidA, 'owner.alpha@example.com', 'pro', nov25Sec);
  const f1 = path.join(sessDir, 'rollout-nov25.jsonl');
  fs.writeFileSync(f1, [
    JSON.stringify({ type: 'session_meta', timestamp: new Date(nov25Sec * 1000).toISOString(), payload: { creator_account_id: uuidA } }),
    JSON.stringify({ type: 'turn_context', timestamp: new Date(nov25Sec * 1000).toISOString(), payload: { model: 'gpt-6-astra' } }),
    JSON.stringify({
      type: 'event_msg',
      timestamp: new Date(nov25Sec * 1000).toISOString(),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 10000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 11000 },
          last_token_usage: { input_tokens: 10000, cached_input_tokens: 0, output_tokens: 1000, total_tokens: 11000 }
        },
        rate_limits: {
          limit_id: 'codex',
          primary: { used_percent: 40, window_minutes: 10080, resets_at: nov30ResetSec },
          plan_type: 'pro'
        }
      }
    })
  ].join('\n') + '\n');
  fs.utimesSync(f1, nov25Sec, nov25Sec);

  const env = makeIsolatedEnv(home);
  const dailyBefore = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: dec14Sec * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(dailyBefore.accounts[keyA].plan, 'Pro');
  assert.equal(dailyBefore.accounts[keyA].planUpdatedAt, new Date(nov25Sec * 1000).toISOString());

  const ackedDayHashes = new Map();
  let ackedAccountsKey = '';
  agy.enrichIngestPayload({ deviceId: 'alpha-dev', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: dailyBefore.accounts,
    extraDailyByDate: dailyBefore.dailyByDate,
    collectDayHashes: ackedDayHashes,
    onAccountsKey: (k) => { ackedAccountsKey = k; }
  });

  const ackedWinHashes = new Map();
  const qwBefore = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    codexHome,
    stateDir,
    env,
    nowMs: dec14Sec * 1000,
    timeZone: 'Asia/Shanghai',
    skipLiveProbes: true,
    collectWindowHashes: ackedWinHashes
  });
  assert.equal(qwBefore.accounts[keyA].plan, 'Pro');

  // Now auth.json refreshes on Dec 9 to Free with ZERO new Codex sessions!
  writeAuthAt(uuidA, 'owner.alpha@example.com', 'free', dec09Sec);
  const authRead = qw.readCodexAuth(codexHome, dec14Sec);
  assert.equal(authRead.plan, 'Free');
  assert.equal(authRead.planSec, dec09Sec);

  const dailyAfter = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: dec14Sec * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(dailyAfter.accounts[keyA].plan, 'Free');
  assert.equal(dailyAfter.accounts[keyA].planUpdatedAt, dec09Iso);
  assert.equal(dailyAfter.accounts[keyA].lastSeen, new Date(nov25Sec * 1000).toISOString(), 'lastSeen must stay Nov 25');

  const scanAfter = qw.scanCodexQuotaWindows({ homeDir: home, codexHome, stateDir, env, nowMs: dec14Sec * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(scanAfter.accounts[keyA].plan, 'Free');
  assert.equal(scanAfter.accounts[keyA].planUpdatedAt, dec09Iso);
  assert.equal(scanAfter.windows[0].plan, 'Pro', 'historical Nov 25 window keeps its original plan');

  // Delta agyAccounts MUST fire because plan + planUpdatedAt changed (with 0 daily rows resent!)
  const deltaAgy = agy.enrichIngestPayload({ deviceId: 'alpha-dev', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    timeZone: 'Asia/Shanghai',
    extraAccounts: dailyAfter.accounts,
    extraDailyByDate: dailyAfter.dailyByDate,
    ackedDayHashes,
    ackedAccountsKey
  });
  assert.ok(deltaAgy.agyAccounts, 'Pro -> Free plan transition must trigger delta agyAccounts upload');
  assert.equal(deltaAgy.agyAccounts.daily.length, 0);
  assert.equal(deltaAgy.agyAccounts.accounts[keyA].plan, 'Free');
  assert.equal(deltaAgy.agyAccounts.accounts[keyA].planUpdatedAt, dec09Iso);

  // Delta quotaWindows ALSO emits updated accounts[keyA] with planUpdatedAt preserved through budget trimmer
  const qwAfter = await qw.collectQuotaWindowsPayload({
    homeDir: home,
    codexHome,
    stateDir,
    env,
    nowMs: dec14Sec * 1000,
    timeZone: 'Asia/Shanghai',
    skipLiveProbes: true,
    ackedWindowHashes: ackedWinHashes
  });
  assert.ok(qwAfter);
  assert.equal(qwAfter.accounts[keyA].plan, 'Free');
  assert.equal(qwAfter.accounts[keyA].planUpdatedAt, dec09Iso);

  // Stale auth.json (Nov 20 Pro) must NOT overwrite fresher Nov 25 session or Dec 9 Free
  const nov20Sec = Math.floor(Date.UTC(2026, 10, 20, 0, 0, 0) / 1000);
  writeAuthAt(uuidA, 'owner.alpha@example.com', 'pro', nov20Sec);
  const dailyStale = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: dec14Sec * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(dailyStale.accounts[keyA].plan, 'Free');
  assert.equal(dailyStale.accounts[keyA].planUpdatedAt, dec09Iso);

  // Switching auth.json to account B (0 sessions on this device!) preserves A's Dec 9 Free AND emits auth-only B!
  const dec12Sec = Math.floor(Date.UTC(2026, 11, 12, 8, 0, 0) / 1000);
  writeAuthAt(uuidB, 'zero.sessions@example.com', 'free', dec12Sec);
  const dailySwitch = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: dec14Sec * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(dailySwitch.accounts[keyA].plan, 'Free', 'knownAccounts must preserve A Dec 9 Free after switching to B');
  assert.equal(dailySwitch.accounts[keyA].planUpdatedAt, dec09Iso);
  assert.deepEqual(dailySwitch.accounts[keyB], {
    hint: 'ze***ns@example.com',
    provider: 'codex',
    plan: 'Free',
    planUpdatedAt: new Date(dec12Sec * 1000).toISOString(),
    firstSeen: '',
    lastSeen: ''
  });

  // Device with 0 Codex session files at all still emits auth-only account
  const emptyHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-bug1-empty-')));
  const emptyCodex = path.join(emptyHome, '.codex');
  const emptyState = path.join(emptyHome, 'state');
  fs.mkdirSync(emptyCodex, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(emptyState);
    fs.rmSync(emptyHome, { recursive: true, force: true });
  });
  const emptyAuth = path.join(emptyCodex, 'auth.json');
  fs.writeFileSync(emptyAuth, JSON.stringify({
    auth_mode: 'chatgpt',
    tokens: {
      account_id: uuidA,
      id_token: makeJwt({
        email: 'owner.alpha@example.com',
        iat: dec09Sec,
        'https://api.openai.com/auth': { chatgpt_account_id: uuidA, chatgpt_plan_type: 'free' }
      })
    }
  }));
  fs.utimesSync(emptyAuth, dec09Sec, dec09Sec);
  const zeroSessDaily = qw.collectCodexAccountDaily({
    homeDir: emptyHome,
    codexHome: emptyCodex,
    stateDir: emptyState,
    env: makeIsolatedEnv(emptyHome),
    nowMs: dec14Sec * 1000,
    timeZone: 'Asia/Shanghai'
  });
  assert.equal(zeroSessDaily.dailyByDate.size, 0);
  assert.deepEqual(zeroSessDaily.accounts[keyA], {
    hint: 'ow***ha@example.com',
    provider: 'codex',
    plan: 'Free',
    planUpdatedAt: dec09Iso,
    firstSeen: '',
    lastSeen: ''
  });
});

test('Bug 2: cross-account resumed Codex thread reattributes Nov 28-30 (7d owner) and Dec 1 (plan+switch timeline) to B without touching A', (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-bug2-resume-')));
  const stateDir = path.join(home, 'state');
  const codexHome = path.join(home, '.codex');
  const sessDir = path.join(codexHome, 'sessions', '2026', '11');
  fs.mkdirSync(sessDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const uuidA = '11111111-2222-4111-8111-111111111111';
  const uuidB = '33333333-4444-4222-8222-222222222222';
  const uuidC = 'cccccccc-3333-4333-8333-333333333333';
  const keyA = qw.codexAccountKey(uuidA);
  const keyB = qw.codexAccountKey(uuidB);
  const keyC = qw.codexAccountKey(uuidC);

  const ts = (iso) => Math.floor(Date.parse(iso) / 1000);
  const nowSec = ts('2026-12-10T12:00:00Z');
  const resetA = ts('2026-11-27T08:00:00Z');
  const resetB1 = ts('2026-11-30T11:56:00Z');
  const resetB2 = ts('2026-12-07T12:47:00Z');

  const mkTurn = (iso, tot, last, r5h, r7d, planType) => JSON.stringify({
    type: 'event_msg',
    timestamp: iso,
    payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: tot, cached_input_tokens: 0, output_tokens: 0, total_tokens: tot },
        last_token_usage: { input_tokens: last, cached_input_tokens: 0, output_tokens: 0, total_tokens: last }
      },
      rate_limits: {
        limit_id: 'codex',
        primary: r5h ? { used_percent: 25, window_minutes: 300, resets_at: r5h } : null,
        secondary: r7d ? { used_percent: 55, window_minutes: 10080, resets_at: r7d } : null,
        plan_type: planType
      }
    }
  });

  // T0: Normal non-resumed session on Account A (Nov 25, Pro) -> must remain untouched on A
  fs.writeFileSync(path.join(sessDir, 'rollout-a-normal.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-11-25T02:00:00Z', payload: { creator_account_id: uuidA } }),
    JSON.stringify({ type: 'turn_context', timestamp: '2026-11-25T02:00:01Z', payload: { model: 'gpt-6-astra' } }),
    mkTurn('2026-11-25T02:10:00Z', 4000, 4000, ts('2026-11-25T07:00:00Z'), resetA, 'pro')
  ].join('\n') + '\n');

  // T2: New thread created by Account B on Nov 26 (Plus, authoritative owner of 7d reset Nov 30 11:56!)
  fs.writeFileSync(path.join(sessDir, 'rollout-b-new.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-11-26T04:00:00Z', payload: { creator_account_id: uuidB } }),
    JSON.stringify({ type: 'turn_context', timestamp: '2026-11-26T04:00:01Z', payload: { model: 'gpt-6-astra' } }),
    mkTurn('2026-11-26T04:05:00Z', 8000, 8000, ts('2026-11-26T09:00:00Z'), resetB1, 'plus')
  ].join('\n') + '\n');

  // T1: Thread created Nov 24 under A (Pro), used Nov 24-25 under A, then RESUMED Nov 28, Nov 30 (resetB1, Plus) & Dec 1 (resetB2, Plus) under B!
  fs.writeFileSync(path.join(sessDir, 'rollout-a-resumed-by-b.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-11-24T03:00:00Z', payload: { creator_account_id: uuidA } }),
    JSON.stringify({ type: 'turn_context', timestamp: '2026-11-24T03:00:01Z', payload: { model: 'gpt-6-astra' } }),
    mkTurn('2026-11-24T03:10:00Z', 10000, 10000, ts('2026-11-24T08:00:00Z'), resetA, 'pro'),
    mkTurn('2026-11-25T04:10:00Z', 15000, 5000, ts('2026-11-25T09:00:00Z'), resetA, 'pro'),
    // Resumed under B on Nov 28 (+30s jitter on resetB1), Nov 30, and Dec 1 (new 7d cycle resetB2, no new B thread in Dec 1-7!)
    mkTurn('2026-11-28T05:00:00Z', 27000, 12000, ts('2026-11-28T10:00:00Z'), resetB1 + 30, 'plus'),
    mkTurn('2026-11-30T03:00:00Z', 33000, 6000, ts('2026-11-30T08:00:00Z'), resetB1, 'plus'),
    mkTurn('2026-12-01T06:00:00Z', 42000, 9000, ts('2026-12-01T11:00:00Z'), resetB2, 'plus')
  ].join('\n') + '\n');

  // T3: Negative guard — same-account C upgrades Plus -> Pro (Nov 24 Plus -> Nov 26 new C Pro thread -> Nov 28 resume T3 under Pro) -> MUST stay on C!
  const resetC1 = ts('2026-11-29T06:00:00Z');
  const resetC2 = ts('2026-12-06T06:00:00Z');
  fs.writeFileSync(path.join(sessDir, 'rollout-c-upgrade.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-11-24T01:00:00Z', payload: { creator_account_id: uuidC } }),
    mkTurn('2026-11-24T01:05:00Z', 2000, 2000, ts('2026-11-24T06:00:00Z'), resetC1, 'plus'),
    mkTurn('2026-12-02T02:00:00Z', 5000, 3000, ts('2026-12-02T07:00:00Z'), resetC2, 'pro')
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(sessDir, 'rollout-c-new-pro.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-12-01T10:00:00Z', payload: { creator_account_id: uuidC } }),
    mkTurn('2026-12-01T10:05:00Z', 1000, 1000, ts('2026-12-01T15:00:00Z'), resetC2, 'pro')
  ].join('\n') + '\n');

  const env = makeIsolatedEnv(home);
  const daily = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: nowSec * 1000, timeZone: 'Asia/Shanghai' });
  const scanned = qw.scanCodexQuotaWindows({ homeDir: home, codexHome, stateDir, env, nowMs: nowSec * 1000, timeZone: 'Asia/Shanghai' });

  // Account A: ONLY Nov 24 (10000) & Nov 25 (4000 + 5000 = 9000), plan stays Pro, lastSeen stays Nov 25!
  assert.equal(daily.accounts[keyA].plan, 'Pro');
  assert.equal(daily.accounts[keyA].lastSeen, '2026-11-25T04:10:00.000Z');
  assert.equal(daily.dailyByDate.get('2026-11-24')[keyA].tokens, 10000);
  assert.equal(daily.dailyByDate.get('2026-11-25')[keyA].tokens, 9000);
  assert.equal(Object.hasOwn(daily.dailyByDate.get('2026-11-28'), keyA), false);
  assert.equal(Object.hasOwn(daily.dailyByDate.get('2026-11-30'), keyA), false);
  assert.equal(Object.hasOwn(daily.dailyByDate.get('2026-12-01'), keyA), false);

  // Account B: Nov 26 (8000) + reattributed Nov 28 (12000), Nov 30 (6000), Dec 1 (9000)!
  assert.equal(daily.accounts[keyB].plan, 'Plus');
  assert.equal(daily.accounts[keyB].lastSeen, '2026-12-01T06:00:00.000Z');
  assert.equal(daily.dailyByDate.get('2026-11-26')[keyB].tokens, 8000);
  assert.equal(daily.dailyByDate.get('2026-11-28')[keyB].tokens, 12000);
  assert.equal(daily.dailyByDate.get('2026-11-30')[keyB].tokens, 6000);
  assert.equal(daily.dailyByDate.get('2026-12-01')[keyB].tokens, 9000);

  // Account C: same-account upgrade stays 100% on C
  assert.equal(daily.dailyByDate.get('2026-12-02')[keyC].tokens, 3000);
  assert.equal(daily.accounts[keyC].plan, 'Pro');

  // Quota windows: A has ONLY resetA (no resetB1 or resetB2, no Nov 28-Dec 1 5h windows, plan stays Pro)
  assert.equal(scanned.accounts[keyA].plan, 'Pro');
  assert.equal(scanned.accounts[keyB].plan, 'Plus');
  const a7d = scanned.windows.filter((w) => w.accountKey === keyA && w.kind === '7d');
  const a5h = scanned.windows.filter((w) => w.accountKey === keyA && w.kind === '5h');
  assert.equal(a7d.length, 1);
  assert.equal(a7d[0].resetSec, resetA);
  assert.equal(a7d[0].tokens, 19000);
  assert.equal(a5h.every((w) => w.observedAtSec <= ts('2026-11-25T12:00:00Z')), true);

  // Account B has BOTH resetB1 (merged 8000 + 12000 + 6000 = 26000) AND resetB2 (9000) + all 4 5h windows (Nov 26, 28, 30, Dec 1)!
  const b7d = scanned.windows.filter((w) => w.accountKey === keyB && w.kind === '7d').sort((x, y) => x.resetSec - y.resetSec);
  const b5h = scanned.windows.filter((w) => w.accountKey === keyB && w.kind === '5h');
  assert.equal(b7d.length, 2);
  assert.equal(Math.abs(b7d[0].resetSec - resetB1) <= 900, true);
  assert.equal(b7d[0].tokens, 26000);
  assert.equal(b7d[1].resetSec, resetB2);
  assert.equal(b7d[1].tokens, 9000);
  assert.equal(b5h.length, 4);

  // Persisted knownAccounts must NOT poison A with Plus!
  const diskCache = JSON.parse(fs.readFileSync(path.join(stateDir, 'quota-codex-cache.json'), 'utf8'));
  assert.equal(diskCache.knownAccounts[keyA].plan, 'Pro');
  assert.equal(diskCache.knownAccounts[keyB].plan, 'Plus');

  // Same-plan Rule 1 guard: D (Plus) resumed under E (Plus) still reattributes 7d+5h+daily via authoritative 7d owner
  const uuidD = 'dddddddd-4444-4444-8444-444444444444';
  const uuidE = 'eeeeeeee-5555-4555-8555-555555555555';
  const keyD = qw.codexAccountKey(uuidD);
  const keyE = qw.codexAccountKey(uuidE);
  const resetD = ts('2026-12-07T01:00:00Z');
  const resetE = ts('2026-12-11T18:00:00Z');
  fs.writeFileSync(path.join(sessDir, 'rollout-e-sameplan.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-12-05T06:00:00Z', payload: { creator_account_id: uuidE } }),
    mkTurn('2026-12-05T06:05:00Z', 3000, 3000, ts('2026-12-05T11:00:00Z'), resetE, 'plus')
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(sessDir, 'rollout-d-sameplan.jsonl'), [
    JSON.stringify({ type: 'session_meta', timestamp: '2026-12-03T06:00:00Z', payload: { creator_account_id: uuidD } }),
    mkTurn('2026-12-03T06:05:00Z', 2000, 2000, ts('2026-12-03T11:00:00Z'), resetD, 'plus'),
    mkTurn('2026-12-06T07:00:00Z', 7000, 5000, ts('2026-12-06T12:00:00Z'), resetE, 'plus')
  ].join('\n') + '\n');
  const dailySame = qw.collectCodexAccountDaily({ homeDir: home, codexHome, stateDir, env, nowMs: (nowSec + 60) * 1000, timeZone: 'Asia/Shanghai' });
  const winSame = qw.scanCodexQuotaWindows({ homeDir: home, codexHome, stateDir, env, nowMs: (nowSec + 60) * 1000, timeZone: 'Asia/Shanghai' });
  assert.equal(dailySame.dailyByDate.get('2026-12-06')[keyE].tokens, 5000);
  assert.equal(Object.hasOwn(dailySame.dailyByDate.get('2026-12-06'), keyD), false);
  assert.equal(winSame.windows.filter((w) => w.accountKey === keyE && w.kind === '5h').length, 2);
  assert.equal(winSame.windows.find((w) => w.accountKey === keyE && w.kind === '7d').tokens, 8000);
});

test('Bug 3: AGY OAuth/RPC accountPlan persists with planUpdatedAt and flows to agyAccounts even when all windows have resetTime: null (0 windows)', async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qw-bug3-agy-plan-')));
  const stateDir = path.join(home, 'state');
  const oauthDir = path.join(home, '.gemini', 'antigravity-cli');
  fs.mkdirSync(oauthDir, { recursive: true });
  t.after(() => {
    qw.resetMemoryCaches(stateDir);
    agy.resetMemoryCaches(stateDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  const oauthEmail = 'pro.zero.windows@gmail.com';
  const rpcEmail = 'free.empty.pools@gmail.com';
  const oauthKey = qw.agyAccountKey(oauthEmail);
  const rpcKey = qw.agyAccountKey(rpcEmail);

  fs.writeFileSync(path.join(oauthDir, 'antigravity-oauth-token'), JSON.stringify({
    token: { access_token: 'tok-a', refresh_token: 'tok-r', expiry: '2026-12-20T00:00:00Z' },
    id_token_email: oauthEmail
  }));

  const env = makeIsolatedEnv(home);
  const t1Sec = Math.floor(Date.UTC(2026, 11, 14, 10, 0, 0) / 1000);
  const t1Iso = new Date(t1Sec * 1000).toISOString();
  let currentOauthPlan = 'Pro';

  const mockOauthMod = {
    _officialOAuthClient: () => ({ clientId: 'cid', clientSecret: 'csec' }),
    async fetchRemoteSnapshot(account) {
      return {
        accountEmail: account.accountEmail,
        accountPlan: currentOauthPlan,
        windows: [
          { kind: 'session', name: 'Gemini 5-hour', remainingFraction: 1.0, resetTime: null },
          { kind: 'weekly', name: 'Claude/GPT weekly', remainingFraction: 1.0, resetTime: null }
        ]
      };
    }
  };
  const mockProbeMod = {
    async probe() {
      return {
        accountEmail: rpcEmail,
        accountPlan: 'Free',
        windows: [],
        pools: []
      };
    }
  };

  const res1 = await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    nowMs: t1Sec * 1000,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod
  });
  assert.equal(res1.windows.length, 0, 'null resetTime yields 0 extractable windows');
  assert.equal(res1.accounts[oauthKey].plan, 'Pro');
  assert.equal(res1.accounts[oauthKey].planUpdatedAt, t1Iso);
  assert.equal(res1.accounts[rpcKey].plan, 'Free');
  assert.equal(res1.accounts[rpcKey].planUpdatedAt, t1Iso);

  // Persisted to quota-windows-state.json and exposed by getKnownAgyPlans()
  const stateFile = path.join(stateDir, 'quota-windows-state.json');
  const persisted1 = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(persisted1.accounts[oauthKey].plan, 'Pro');
  assert.equal(persisted1.accounts[oauthKey].planSec, t1Sec);
  assert.equal(persisted1.accounts[rpcKey].plan, 'Free');
  assert.equal(persisted1.accounts[rpcKey].planSec, t1Sec);

  const knownPlans1 = qw.getKnownAgyPlans(stateDir);
  assert.deepEqual(knownPlans1, {
    [oauthKey]: { plan: 'Pro', planUpdatedAt: t1Iso },
    [rpcKey]: { plan: 'Free', planUpdatedAt: t1Iso }
  });

  // Flows straight into agyAccounts.accounts with plan + planUpdatedAt
  const ackedDays = new Map();
  let ackedAcctKey = '';
  const enriched1 = agy.enrichIngestPayload({ deviceId: 'dev-bug3', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    agyPlans: knownPlans1,
    collectDayHashes: ackedDays,
    onAccountsKey: (k) => { ackedAcctKey = k; }
  });
  assert.ok(enriched1.agyAccounts);
  assert.equal(enriched1.agyAccounts.accounts[oauthKey].plan, 'Pro');
  assert.equal(enriched1.agyAccounts.accounts[oauthKey].planUpdatedAt, t1Iso);
  assert.equal(enriched1.agyAccounts.accounts[rpcKey].plan, 'Free');
  assert.equal(enriched1.agyAccounts.accounts[rpcKey].planUpdatedAt, t1Iso);

  // Repeat steady tick (+5m, SAME plans) must NOT rewrite quota-windows-state.json or bust ackedAccountsKey!
  const pinnedSec = t1Sec - 120;
  fs.utimesSync(stateFile, pinnedSec, pinnedSec);
  const mtimeBefore = fs.statSync(stateFile).mtimeMs;
  await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    nowMs: (t1Sec + 300) * 1000,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod
  });
  assert.equal(fs.statSync(stateFile).mtimeMs, mtimeBefore, 'steady unchanged AGY plan must not rewrite state file');
  const idleEnriched = agy.enrichIngestPayload({ deviceId: 'dev-bug3', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    agyPlans: qw.getKnownAgyPlans(stateDir),
    ackedDayHashes: ackedDays,
    ackedAccountsKey: ackedAcctKey
  });
  assert.equal(Object.hasOwn(idleEnriched, 'agyAccounts'), false, 'unchanged planUpdatedAt preserves idle delta');

  // Plan downgrade Pro -> Free at +2h updates state, planUpdatedAt, and triggers delta agyAccounts!
  const t2Sec = t1Sec + 7200;
  const t2Iso = new Date(t2Sec * 1000).toISOString();
  currentOauthPlan = 'Free';
  await qw.collectAgyQuotaWindows({
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    nowMs: t2Sec * 1000,
    oauthMod: mockOauthMod,
    probeMod: mockProbeMod
  });
  const knownPlans2 = qw.getKnownAgyPlans(stateDir);
  assert.deepEqual(knownPlans2[oauthKey], { plan: 'Free', planUpdatedAt: t2Iso });
  const deltaEnriched = agy.enrichIngestPayload({ deviceId: 'dev-bug3', history: { daily: [] } }, {
    homeDir: home,
    stateDir,
    env,
    platform: 'linux',
    agyPlans: knownPlans2,
    ackedDayHashes: ackedDays,
    ackedAccountsKey: ackedAcctKey
  });
  assert.ok(deltaEnriched.agyAccounts);
  assert.equal(deltaEnriched.agyAccounts.accounts[oauthKey].plan, 'Free');
  assert.equal(deltaEnriched.agyAccounts.accounts[oauthKey].planUpdatedAt, t2Iso);
});

test('AGY Ultra 5x/20x tierId detection, anti-downgrade, and Codex Pro Max formatting', async () => {
  assert.equal(qw.formatCodexPlan('prolite'), 'Pro Lite');
  assert.equal(qw.formatCodexPlan('pro'), 'Pro');
  assert.equal(qw.formatCodexPlan('promax'), 'Pro Max');
  assert.equal(qw.formatCodexPlan('pro_max'), 'Pro Max');
  assert.equal(qw.formatCodexPlan('go'), 'Go');
  assert.equal(qw.refineAgyPlanFromTier('g1-ultra-lite-tier', 'Google AI Ultra'), 'Google AI Ultra 5x');
  assert.equal(qw.refineAgyPlanFromTier('g1-ultra-tier', 'Google AI Ultra'), 'Google AI Ultra 20x');
  assert.equal(qw.refineAgyPlanFromTier('g1-pro-tier', ''), 'Google AI Pro');
  assert.equal(qw.refineAgyPlanFromTier('g1-plus-tier', ''), 'Google AI Plus');
  assert.equal(qw.refineAgyPlanFromTier('', 'Google AI Ultra', { planDisplayName: 'Google AI Ultra (5x)' }), 'Google AI Ultra 5x');
  assert.equal(qw.refineAgyPlanFromTier('', 'Google AI Ultra'), 'Google AI Ultra');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qw-ultra-'));
  try {
    const home = path.join(tmp, 'h');
    const stateDir = path.join(tmp, 's');
    const env = { HOME: home, USERPROFILE: home };
    const oEmail = 'ultra-oauth@example.com';
    const rEmail = 'ultra-rpc@example.com';
    const oKey = qw.agyAccountKey(oEmail);
    const rKey = qw.agyAccountKey(rEmail);
    const oFile = path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
    fs.mkdirSync(path.dirname(oFile), { recursive: true });
    fs.writeFileSync(oFile, JSON.stringify({ id_token_email: oEmail, token: { access_token: 't', refresh_token: 'r' } }));
    const t0 = 1797600000;
    const resetIso = new Date((t0 + 259200) * 1000).toISOString();
    const mkWin = (rem) => [{ kind: 'weekly', name: 'Gemini Models', remainingFraction: rem, resetTime: resetIso }];
    const oauthMod = {
      _officialOAuthClient: () => ({ clientId: 'c', clientSecret: 's' }),
      fetchRemoteSnapshot: async (a, d) => {
        await d.fetch('https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist', { method: 'POST' });
        return { accountEmail: a.accountEmail, accountPlan: 'Google AI Ultra', windows: mkWin(0.7) };
      }
    };
    const emptyFetch = async () => ({ ok: true, clone: () => ({ json: async () => ({}) }) });
    const tierFetch = async (u) => ({
      ok: true,
      clone: () => ({ json: async () => (u.includes(':loadCodeAssist') ? { paidTier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' } } : {}) })
    });
    const plainProbe = { probe: async () => ({ accountEmail: rEmail, accountPlan: 'Google AI Ultra', windows: mkWin(0.8) }) };
    const tierProbe = {
      callLs: async (a) => (a.method === 'GetUserStatus' ? { userStatus: { userTier: { id: 'g1-ultra-lite-tier', name: 'Google AI Ultra' } } } : {}),
      probe: async (o) => { if (o.callLs) await o.callLs({ method: 'GetUserStatus' }); return { accountEmail: rEmail, accountPlan: 'Google AI Ultra', windows: mkWin(0.8) }; }
    };
    await qw.collectAgyQuotaWindows({ homeDir: home, stateDir, env, platform: 'linux', nowMs: t0 * 1000, fetchFn: emptyFetch, oauthMod, probeMod: plainProbe });
    assert.equal(qw.getKnownAgyPlans(stateDir)[oKey].plan, 'Google AI Ultra');
    const r1 = await qw.collectAgyQuotaWindows({ homeDir: home, stateDir, env, platform: 'linux', nowMs: (t0 + 300) * 1000, fetchFn: tierFetch, oauthMod, probeMod: tierProbe });
    assert.equal(r1.accounts[oKey].plan, 'Google AI Ultra 20x');
    assert.equal(r1.accounts[rKey].plan, 'Google AI Ultra 5x');
    assert.equal(r1.windows.find((w) => w.accountKey === oKey).plan, 'Google AI Ultra 20x');
    assert.equal(r1.windows.find((w) => w.accountKey === rKey).plan, 'Google AI Ultra 5x');
    const r2 = await qw.collectAgyQuotaWindows({ homeDir: home, stateDir, env, platform: 'linux', nowMs: (t0 + 600) * 1000, fetchFn: emptyFetch, oauthMod, probeMod: plainProbe });
    assert.equal(r2.accounts[oKey].plan, 'Google AI Ultra 20x');
    assert.equal(r2.accounts[rKey].plan, 'Google AI Ultra 5x');
    assert.equal(r2.windows.find((w) => w.accountKey === oKey).plan, 'Google AI Ultra 20x');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
