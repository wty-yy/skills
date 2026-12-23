'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const zlib = require('node:zlib');

let agyAccountsMod;
let agyAccountsAttempted = false;
function getAgyAccountsMod() {
  if (!agyAccountsAttempted) {
    agyAccountsAttempted = true;
    try { agyAccountsMod = require('./agy-accounts.cjs'); } catch { agyAccountsMod = null; }
  }
  return agyAccountsMod;
}

const QUOTA_ACCOUNT_KEY_RE = /^(?:agy|codex)_[0-9a-f]{12}$/;
const AGY_KEY_RE = /^agy_[0-9a-f]{12}$/;
const CODEX_KEY_RE = /^codex_[0-9a-f]{12}$/;
const FULL_DOMAIN_MASK_RE = /^[a-z0-9._%+-]{0,2}\*{3}[a-z0-9._%+-]{0,2}@[a-z0-9.-]+\.[a-z]{2,}$/;
const LEGACY_MASKED_HINT_RE = /@[^\s@]*\*{3}$/;
const POOL_SLUG_RE = /^[a-z0-9_-]{1,32}$/;
const CLI_LOG_FILE_RE = /^cli-(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.log$/;
const AUTH_EMAIL_RE = /(?:applyAuthResult:\s*email=|authenticated successfully as\s+)([^\s,;"'<>]+)/;
const RESETS_IN_RE = /Resets\s+in\s+((?:(?:\d+\s*d)?(?:\d+\s*h)?(?:\d+\s*m)?(?:\d+\s*s)?)+)/i;

const VALID_PROVIDERS = new Set(['antigravity', 'codex']);
const VALID_KINDS = new Set(['5h', '7d']);
const VALID_SOURCES = new Set(['oauth', 'rpc', 'cli', 'log429', 'codex_jsonl']);
const SOURCE_PRIORITY = Object.freeze({
  oauth: 4,
  rpc: 3,
  codex_jsonl: 3,
  cli: 2,
  log429: 1
});

const AGY_HASH_SALT = 'token-usage-agy-v1:';
const CODEX_HASH_SALT = 'token-usage-codex-v1:';
const RETENTION_DAYS = 60;
const RETENTION_SEC = RETENTION_DAYS * 86400;
const DAILY_RETENTION_DAYS = 365;
const DAILY_RETENTION_SEC = DAILY_RETENTION_DAYS * 86400;
const FUTURE_MAX_SEC = 14 * 86400;
const JITTER_TOL_5H_SEC = 300;
const JITTER_TOL_7D_SEC = 900;
const MAX_PTS_5H = 20;
const MAX_PTS_7D = 36;
const MAX_WINDOWS_PER_REQ = 128;
const MAX_ACCOUNTS_PER_REQ = 64;
const DEFAULT_TIME_ZONE = 'Asia/Shanghai';

const CODEX_CHUNK_BYTES = 512 * 1024;
const CODEX_MIN_LINE_BYTES = 30;
const CODEX_MAX_LINE_BYTES = 65536;
const CODEX_CACHE_VERSION = 3;
const AGY_STATE_VERSION = 1;
const MEMO_TTL_MS = 60_000;
const OAUTH_TIMEOUT_MS = 20_000;
const ROUTE_ATTEMPT_TIMEOUT_MS = 3500;
const PROXY_ATTEMPT_TIMEOUT_MS = 7000;
const RPC_TIMEOUT_MS = 5000;
const CLI_TIMEOUT_MS = 15_000;

const MARKER_TOKEN_COUNT = Buffer.from('"token_count"');
const MARKER_SESSION_META = Buffer.from('"session_meta"');
const MARKER_TURN_CONTEXT = Buffer.from('"turn_context"');
const MARKER_THREAD_SETTINGS = Buffer.from('"thread_settings_applied"');

const syncSleepBuf = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(syncSleepBuf, 0, 0, ms); } catch {}
}

function clamp(val, min, max) {
  return val < min ? min : (val > max ? max : val);
}

function roundCost(val) {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 1e6) / 1e6;
}

function normalizeEmail(raw) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.normalizeEmail === 'function') return agy.normalizeEmail(raw);
  if (typeof raw !== 'string') return '';
  let value = raw.trim().toLowerCase().replace(/^<|>$/g, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return '';
  if (value.endsWith('@googlemail.com')) value = value.slice(0, -15) + '@gmail.com';
  return value;
}

function agyAccountKey(email) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.accountKeyForEmail === 'function') return agy.accountKeyForEmail(email);
  const normalized = normalizeEmail(email);
  if (!normalized) return '';
  return 'agy_' + crypto.createHash('sha256').update(AGY_HASH_SALT + normalized).digest('hex').slice(0, 12);
}

function codexAccountKey(rawId) {
  if (typeof rawId !== 'string') return '';
  const cleaned = rawId.trim().toLowerCase();
  if (!cleaned) return '';
  return 'codex_' + crypto.createHash('sha256').update(CODEX_HASH_SALT + cleaned).digest('hex').slice(0, 12);
}

function isLegacyMaskedHint(hint) {
  return typeof hint === 'string' && LEGACY_MASKED_HINT_RE.test(hint);
}

function isFullDomainMaskedHint(hint) {
  if (typeof hint !== 'string' || !hint || hint.length > 80) return false;
  if (!FULL_DOMAIN_MASK_RE.test(hint)) return false;
  const domain = hint.slice(hint.indexOf('@') + 1);
  return !domain.startsWith('.') && !domain.includes('..');
}

function maskedHintLocalScores(hint) {
  const at = hint.indexOf('@');
  if (at <= 0) return [0, 0];
  const local = hint.slice(0, at);
  const stars = local.indexOf('***');
  if (stars < 0) return [0, 0];
  return [stars, local.length - 3];
}

function isUpgradeableHint(hint) {
  if (isLegacyMaskedHint(hint)) return true;
  if (!isFullDomainMaskedHint(hint)) return false;
  const [prefix, total] = maskedHintLocalScores(hint);
  return prefix === 1 && total > 1;
}

function isStrictlyBetterHint(incoming, existing) {
  if (!incoming || !isFullDomainMaskedHint(incoming)) return false;
  if (!existing || !isFullDomainMaskedHint(existing)) return true;
  const [incPre, incTot] = maskedHintLocalScores(incoming);
  const [extPre, extTot] = maskedHintLocalScores(existing);
  return incPre > extPre || (incPre === extPre && incTot > extTot);
}

function preferBetterHint(incoming, existing) {
  if (!incoming) return existing || '';
  if (!existing) return incoming;
  const incFull = isFullDomainMaskedHint(incoming);
  const extFull = isFullDomainMaskedHint(existing);
  if (extFull && !incFull) return existing;
  if (incFull && extFull) {
    const [incPre, incTot] = maskedHintLocalScores(incoming);
    const [extPre, extTot] = maskedHintLocalScores(existing);
    if (extPre > incPre || (extPre === incPre && extTot > incTot)) return existing;
  }
  return incoming;
}

function maskEmailHint(email) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.maskEmailHint === 'function') return agy.maskEmailHint(email);
  const normalized = normalizeEmail(email);
  if (!normalized) return '';
  const at = normalized.indexOf('@');
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  let maskedLocal;
  if (local.length >= 6) {
    maskedLocal = local.slice(0, 2) + '***' + local.slice(-2);
  } else if (local.length === 5) {
    maskedLocal = local.slice(0, 2) + '***' + local.slice(-1);
  } else if (local.length >= 3) {
    maskedLocal = local.slice(0, 2) + '***';
  } else if (local.length === 2) {
    maskedLocal = local[0] + '***';
  } else {
    maskedLocal = '***';
  }
  return `${maskedLocal}@${domain}`;
}

function decodeJwtPayload(jwt) {
  if (typeof jwt !== 'string') return null;
  const parts = jwt.split('.');
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const parsed = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function expandHome(rawPath, homeDir) {
  const value = String(rawPath || '').trim();
  if (!value) return '';
  if (value === '~') return homeDir;
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homeDir, value.slice(2));
  return path.resolve(value);
}

function fileStamp(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return '';
  }
}

function readJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
    for (const retryDelay of [25, 50, 100, 0]) {
      try {
        fs.renameSync(temp, file);
        return;
      } catch (err) {
        if (!retryDelay || (err?.code !== 'EPERM' && err?.code !== 'EBUSY')) throw err;
        sleepSync(retryDelay);
      }
    }
  } catch (err) {
    try { fs.unlinkSync(temp); } catch {}
    throw err;
  }
}

function defaultStateDir(options = {}) {
  if (options.stateDir) return path.resolve(options.stateDir);
  if (typeof options.env?.TOKEN_MONITOR_AGY_STATE_DIR === 'string' && options.env.TOKEN_MONITOR_AGY_STATE_DIR.trim()) {
    return path.resolve(options.env.TOKEN_MONITOR_AGY_STATE_DIR.trim());
  }
  return path.join(__dirname, 'state');
}

function localDateKey(tsMs, timeZone = DEFAULT_TIME_ZONE) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.localDateKey === 'function') return agy.localDateKey(tsMs, timeZone);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = fmt.formatToParts(new Date(tsMs));
  let y = '';
  let m = '';
  let d = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
  }
  return `${y}-${m}-${d}`;
}

function parseGlogTs(line, fileYear, fileMonth) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.parseGlogTs === 'function') return agy.parseGlogTs(line, fileYear, fileMonth);
  if (line.length < 14) return 0;
  const c0 = line.charCodeAt(0);
  if (c0 !== 73 && c0 !== 87 && c0 !== 69 && c0 !== 70) return 0;
  if (line.charCodeAt(5) !== 32 || line.charCodeAt(8) !== 58 || line.charCodeAt(11) !== 58) return 0;
  const mo = Number(line.slice(1, 3));
  const da = Number(line.slice(3, 5));
  const hh = Number(line.slice(6, 8));
  const mm = Number(line.slice(9, 11));
  const ss = Number(line.slice(12, 14));
  if (![mo, da, hh, mm, ss].every(Number.isInteger)) return 0;
  const yr = (fileMonth === 12 && mo === 1) ? fileYear + 1
    : (fileMonth === 1 && mo === 12) ? fileYear - 1 : fileYear;
  const ts = new Date(yr, mo - 1, da, hh, mm, ss).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function weightedUnits(entry) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.weightedUnits === 'function') return agy.weightedUnits(entry);
  return (entry.inputTokens || 0) * 1.0
    + (entry.cacheReadTokens || 0) * 0.1
    + (entry.cacheWriteTokens || 0) * 1.25
    + (entry.outputTokens || 0) * 5.0;
}

function cleanLabel(raw, fallback = '') {
  const s = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.includes('@')) return fallback;
  return s.slice(0, 48);
}

function slugifyPool(raw, fallback = 'default') {
  const slug = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .slice(0, 32);
  return POOL_SLUG_RE.test(slug) ? slug : fallback;
}

function classifyCodexWindowMin(wm) {
  const n = Number(wm);
  if (!Number.isFinite(n)) return null;
  if (n >= 270 && n <= 330) return { kind: '5h', windowMin: 300 };
  if (n >= 9960 && n <= 10200) return { kind: '7d', windowMin: 10080 };
  return null;
}

function formatCodexPlan(raw) {
  const s = String(raw || '').trim();
  if (!s || s.includes('@')) return '';
  const lower = s.toLowerCase();
  if (lower === 'pro') return 'Pro';
  if (lower === 'prolite' || lower === 'pro_lite' || lower === 'pro-lite') return 'Pro Lite';
  if (lower === 'promax' || lower === 'pro_max' || lower === 'pro-max') return 'Pro Max';
  if (lower === 'plus') return 'Plus';
  if (lower === 'team') return 'Team';
  if (lower === 'free') return 'Free';
  if (lower === 'go') return 'Go';
  if (lower === 'enterprise') return 'Enterprise';
  if (lower === 'edu') return 'Edu';
  return cleanLabel(s.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase()));
}

function isGenericUltraPlan(raw) {
  return /^(?:google\s+ai\s+)?ultra$/i.test(String(raw || '').trim());
}

function isSpecificUltraPlan(raw) {
  return /^(?:google\s+ai\s+)?ultra[\s(_-]*(?:5x|x5|20x|x20|lite)\)?$/i.test(String(raw || '').trim());
}

function refineAgyPlanFromTier(tierId, fallbackPlan = '', planInfo = null) {
  const id = String(tierId || '').trim().toLowerCase();
  if (id === 'g1-ultra-lite-tier' || /ultra[_-]?(?:lite|5x|x5)\b/.test(id)) return 'Google AI Ultra 5x';
  if (id === 'g1-ultra-tier' || /ultra[_-]?(?:20x|x20)\b/.test(id)) return 'Google AI Ultra 20x';
  const candidates = [
    planInfo?.planType,
    planInfo?.planDisplayName,
    planInfo?.displayName,
    planInfo?.planName,
    planInfo?.productName,
    fallbackPlan
  ];
  for (const c of candidates) {
    const t = String(c || '').trim().toLowerCase();
    if (!t || !t.includes('ultra')) continue;
    if (/(?:^|[\s(_-])(?:5x|x5|lite)(?:[\s)_$-]|$)/.test(t)) return 'Google AI Ultra 5x';
    if (/(?:^|[\s(_-])(?:20x|x20)(?:[\s)_$-]|$)/.test(t)) return 'Google AI Ultra 20x';
  }
  if (id === 'g1-pro-tier') return 'Google AI Pro';
  if (id === 'g1-plus-tier') return 'Google AI Plus';
  return cleanLabel(fallbackPlan || '', '');
}

function normalizeCodexPool(limitId, limitName) {
  const id = String(limitId || '').trim();
  const name = String(limitName || '').trim();
  if (!id || id.toLowerCase() === 'codex') {
    return { pool: 'codex', poolLabel: 'Codex' };
  }
  const pool = slugifyPool(id, 'codex');
  const poolLabel = cleanLabel(name || id, 'Codex');
  return { pool, poolLabel };
}

function normalizeAgyPool(rawName) {
  const stripped = String(rawName || '')
    .trim()
    .replace(/\s+(?:5-?hour|5h|session|weekly|7d)(?:\s+limit)?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = stripped.toLowerCase();
  if (!lower || /^gemini(?:\s+models)?$/.test(lower)) {
    return { pool: 'gemini', poolLabel: 'Gemini' };
  }
  if (lower.includes('argon')) {
    return { pool: 'gemini_argon', poolLabel: 'Gemini 4 Argon' };
  }
  if (
    /^claude\s*(?:and|&|\/)\s*gpt(?:\s+models)?$/.test(lower)
    || lower === 'claude'
    || lower === 'gpt'
    || lower.includes('third-party')
    || (lower.includes('claude') && lower.includes('gpt'))
  ) {
    return { pool: 'claude_gpt', poolLabel: 'Claude / GPT' };
  }
  if (lower === 'gemini pro') return { pool: 'gemini_pro', poolLabel: 'Gemini Pro' };
  if (lower === 'gemini flash') return { pool: 'gemini_flash', poolLabel: 'Gemini Flash' };
  return { pool: slugifyPool(stripped, 'gemini'), poolLabel: cleanLabel(stripped, 'Gemini') };
}

function classifyAgyModelPool(model) {
  const lc = String(model || '').toLowerCase();
  if (lc.includes('argon')) return 'gemini_argon';
  if (
    lc.includes('claude')
    || lc.includes('gpt')
    || lc.includes('openai')
    || lc.includes('anthropic')
    || /(?:^|[^a-z0-9])o[134](?:[-_]|$)/.test(lc)
  ) {
    return 'claude_gpt';
  }
  return 'gemini';
}

function matchesAgyPool(model, pool) {
  const base = classifyAgyModelPool(model);
  if (pool === base) return true;
  if (base === 'gemini' && pool === 'gemini_flash') return String(model || '').toLowerCase().includes('flash');
  if (base === 'gemini' && pool === 'gemini_pro') return !String(model || '').toLowerCase().includes('flash');
  return false;
}

function jitterToleranceForKind(kind) {
  return kind === '5h' ? JITTER_TOL_5H_SEC : JITTER_TOL_7D_SEC;
}

function maxPtsForKind(kind) {
  return kind === '5h' ? MAX_PTS_5H : MAX_PTS_7D;
}

function normalizePoints(rawPts, windowMin, maxPts) {
  if (!Array.isArray(rawPts) || rawPts.length === 0) return [];
  const maxDt = Math.max(1, Math.round(windowMin)) + 15;
  const byDt = new Map();
  for (let i = 0; i < rawPts.length; i += 1) {
    const pair = rawPts[i];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const rawDt = Number(pair[0]);
    const rawU = Number(pair[1]);
    if (!Number.isFinite(rawDt) || !Number.isFinite(rawU)) continue;
    const dt = Math.round(clamp(rawDt, 0, maxDt));
    const u = Math.round(clamp(rawU, 0, 1000));
    const prev = byDt.get(dt);
    if (prev === undefined || u > prev) byDt.set(dt, u);
  }
  if (byDt.size === 0) return [];

  const sorted = [...byDt.entries()].sort((a, b) => a[0] - b[0]);
  const mono = new Array(sorted.length);
  let runningMax = -1;
  for (let i = 0; i < sorted.length; i += 1) {
    const dt = sorted[i][0];
    const u = sorted[i][1] > runningMax ? sorted[i][1] : runningMax;
    runningMax = u;
    mono[i] = [dt, u];
  }

  const simplified = [];
  for (let i = 0; i < mono.length; i += 1) {
    if (
      i > 0
      && i < mono.length - 1
      && mono[i - 1][1] === mono[i][1]
      && mono[i][1] === mono[i + 1][1]
    ) {
      continue;
    }
    simplified.push(mono[i]);
  }

  if (simplified.length <= maxPts) return simplified;

  const peakVal = simplified[simplified.length - 1][1];
  let firstPeakIdx = -1;
  if (peakVal > simplified[0][1]) {
    for (let i = 1; i < simplified.length - 1; i += 1) {
      if (simplified[i][1] === peakVal) {
        firstPeakIdx = i;
        break;
      }
    }
  }
  const keep = simplified.map((pt, idx) => ({
    pt,
    pinned: idx === 0 || idx === simplified.length - 1 || idx === firstPeakIdx
  }));

  while (keep.length > maxPts) {
    let dropIdx = -1;
    let bestErr = Infinity;
    for (let i = 1; i < keep.length - 1; i += 1) {
      if (keep[i].pinned) continue;
      const a = keep[i - 1].pt;
      const b = keep[i].pt;
      const c = keep[i + 1].pt;
      const span = c[0] - a[0];
      const interp = span > 0 ? a[1] + ((c[1] - a[1]) * (b[0] - a[0])) / span : a[1];
      const err = Math.abs(b[1] - interp);
      if (err < bestErr) {
        bestErr = err;
        dropIdx = i;
      }
    }
    if (dropIdx < 0) break;
    keep.splice(dropIdx, 1);
  }
  return keep.map((k) => k.pt);
}

const memStateByDir = new Map();
function getMemState(stateDir) {
  const key = path.resolve(stateDir);
  let state = memStateByDir.get(key);
  if (!state) {
    state = {
      codexCache: null,
      codexCacheStamp: '',
      codexCacheGen: 0,
      codexReattrMemo: null,
      codexAggMemo: null,
      codexDailyMemo: null,
      agyState: null,
      agyStateStamp: '',
      legacyHintUpgradeDone: false,
      liveProbeMemo: null
    };
    memStateByDir.set(key, state);
  }
  return state;
}

const proxyRouteCache = new Map();

function resetMemoryCaches(stateDir) {
  if (stateDir) memStateByDir.delete(path.resolve(stateDir));
  else {
    memStateByDir.clear();
    proxyRouteCache.clear();
  }
}


function resolveCodexHome(options = {}) {
  const env = options.env || process.env;
  const homeDir = options.homeDir || os.homedir();
  if (typeof env.CODEX_HOME === 'string' && env.CODEX_HOME.trim()) {
    return expandHome(env.CODEX_HOME, homeDir);
  }
  return path.join(homeDir, '.codex');
}

function readCodexAuth(codexHome, nowSec = Math.floor(Date.now() / 1000)) {
  const authPath = path.join(codexHome, 'auth.json');
  const data = readJsonSafe(authPath, null);
  if (!data || typeof data !== 'object') {
    return { accountKey: '', hint: '', plan: '', planSec: 0 };
  }
  let mtimeSec = 0;
  try {
    const stat = fs.statSync(authPath);
    if (Number.isFinite(stat.mtimeMs) && stat.mtimeMs > 0) {
      mtimeSec = Math.floor(stat.mtimeMs / 1000);
    }
  } catch {}
  const tokens = data.tokens && typeof data.tokens === 'object' ? data.tokens : {};
  const claims = decodeJwtPayload(tokens.id_token);
  const authClaim = claims && typeof claims['https://api.openai.com/auth'] === 'object'
    ? claims['https://api.openai.com/auth']
    : {};

  const rawAccountId = (
    (typeof tokens.account_id === 'string' && tokens.account_id.trim())
    || (typeof authClaim?.chatgpt_account_id === 'string' && authClaim.chatgpt_account_id.trim())
    || normalizeEmail(claims?.email || '')
  );
  const accountKey = rawAccountId ? codexAccountKey(rawAccountId) : '';
  const hint = maskEmailHint(claims?.email || '');
  const plan = formatCodexPlan(authClaim?.chatgpt_plan_type || '');
  const rawIat = Number(claims?.iat);
  const iatSec = Number.isFinite(rawIat) && rawIat > 0 ? Math.floor(rawIat) : 0;
  const rawPlanSec = Math.max(iatSec, mtimeSec);
  const baseNowSec = Number.isFinite(Number(nowSec)) && Number(nowSec) > 0
    ? Math.floor(Number(nowSec))
    : Math.floor(Date.now() / 1000);
  const planSec = plan && rawPlanSec > 0 ? Math.min(rawPlanSec, baseNowSec + 300) : 0;
  return { accountKey, hint, plan, planSec };
}

function parseTimestampSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 20_000_000_000 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > 0) return Math.floor(ms / 1000);
  }
  return 0;
}

function walkJsonlFiles(dir, cutoffMs, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const fp = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJsonlFiles(fp, cutoffMs, out);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      if (stat.mtimeMs < cutoffMs) continue;
      out.push({ fp, mtimeMs: stat.mtimeMs, size: stat.size });
    }
  }
}

function findOrCreateFileWindow(fileWindows, pool, poolLabel, kind, windowMin, resetSec) {
  const tol = jitterToleranceForKind(kind);
  for (const key of Object.keys(fileWindows)) {
    const w = fileWindows[key];
    if (w.pool === pool && w.kind === kind && Math.abs(w.resetSec - resetSec) <= tol) {
      if (poolLabel && !w.poolLabel) w.poolLabel = poolLabel;
      return w;
    }
  }
  const winKey = `${pool}|${kind}|${resetSec}`;
  const created = {
    pool,
    poolLabel,
    kind,
    windowMin,
    resetSec,
    plan: '',
    firstObservedSec: 0,
    observedAtSec: 0,
    pts: [],
    tokens: 0,
    messages: 0,
    perDay: {}
  };
  fileWindows[winKey] = created;
  return created;
}

function processCodexLine(lineBuf, fileState, nowSec, cutoffSec, timeZone, dayRlHint = null) {
  const hasTok = lineBuf.includes(MARKER_TOKEN_COUNT);
  const hasMeta = !hasTok && lineBuf.includes(MARKER_SESSION_META);
  const hasTurn = !hasTok && !hasMeta && lineBuf.includes(MARKER_TURN_CONTEXT);
  const hasSettings = !hasTok && !hasMeta && !hasTurn && lineBuf.includes(MARKER_THREAD_SETTINGS);
  if (!hasTok && !hasMeta && !hasTurn && !hasSettings) return;

  let obj;
  try {
    obj = JSON.parse(lineBuf.toString('utf8'));
  } catch {
    return;
  }
  if (!obj || typeof obj !== 'object') return;

  if (obj.type === 'session_meta') {
    if (!fileState.createdSec) {
      const metaSec = parseTimestampSec(obj.payload?.timestamp) || parseTimestampSec(obj.timestamp);
      if (metaSec > 0) fileState.createdSec = metaSec;
    }
    const creator = obj.payload?.creator_account_id;
    if (typeof creator === 'string' && creator.trim()) {
      const k = codexAccountKey(creator);
      if (k) fileState.accountKey = k;
    }
    return;
  }

  if (obj.type === 'turn_context') {
    if (typeof obj.payload?.model === 'string' && obj.payload.model.trim()) {
      fileState.currentModel = obj.payload.model.trim().slice(0, 128);
    }
    return;
  }

  if (obj.type === 'event_msg' && obj.payload?.type === 'thread_settings_applied') {
    const m = obj.payload?.thread_settings?.model;
    if (!fileState.currentModel && typeof m === 'string' && m.trim()) {
      fileState.currentModel = m.trim().slice(0, 128);
    }
    return;
  }

  if (obj.type !== 'event_msg' || obj.payload?.type !== 'token_count') return;

  const evSec = parseTimestampSec(obj.timestamp);
  if (evSec <= 0) return;
  if (!fileState.firstSec || evSec < fileState.firstSec) fileState.firstSec = evSec;
  if (!fileState.lastSec || evSec > fileState.lastSec) fileState.lastSec = evSec;

  let deltaTokens = 0;
  let deltaInput = 0;
  let deltaCached = 0;
  let deltaCacheWrite = 0;
  let deltaOutput = 0;
  let deltaWeight = 0;
  let deltaMessages = 0;
  const info = obj.payload.info;
  if (info && typeof info === 'object') {
    const tot = info.total_token_usage;
    const last = info.last_token_usage;
    const totTotal = Number(tot?.total_tokens);
    const lastTotal = Number(last?.total_tokens);

    const applyLast = () => {
      deltaTokens = lastTotal;
      const inTok = Math.max(0, Number(last.input_tokens) || 0);
      deltaCached = Math.min(inTok, Math.max(0, Number(last.cached_input_tokens) || 0));
      deltaInput = Math.max(0, inTok - deltaCached);
      deltaCacheWrite = Math.max(0, Number(last.cache_write_input_tokens) || 0);
      deltaOutput = Math.max(0, Number(last.output_tokens) || 0);
      deltaMessages = 1;
    };

    if (Number.isFinite(totTotal) && totTotal >= 0) {
      const totIn = Math.max(0, Number(tot.input_tokens) || 0);
      const totCached = Math.min(totIn, Math.max(0, Number(tot.cached_input_tokens) || 0));
      const totCacheWrite = Math.max(0, Number(tot.cache_write_input_tokens) || 0);
      const totOut = Math.max(0, Number(tot.output_tokens) || 0);
      if (totTotal > fileState.lastTotalTokens) {
        const diffTotal = totTotal - fileState.lastTotalTokens;
        if (last && Number.isFinite(lastTotal) && lastTotal > 0 && Math.abs(diffTotal - lastTotal) <= 5) {
          applyLast();
        } else {
          deltaTokens = diffTotal;
          const dIn = Math.max(0, totIn - (fileState.lastTotalInput || 0));
          deltaCached = Math.min(dIn, Math.max(0, totCached - (fileState.lastTotalCached || 0)));
          deltaInput = Math.max(0, dIn - deltaCached);
          deltaCacheWrite = Math.max(0, totCacheWrite - (fileState.lastTotalCacheWrite || 0));
          deltaOutput = Math.max(0, totOut - (fileState.lastTotalOutput || 0));
          deltaMessages = 1;
        }
        fileState.lastTotalTokens = totTotal;
        fileState.lastTotalInput = totIn;
        fileState.lastTotalCached = totCached;
        fileState.lastTotalCacheWrite = totCacheWrite;
        fileState.lastTotalOutput = totOut;
      } else if (totTotal < fileState.lastTotalTokens) {
        if (last && Number.isFinite(lastTotal) && lastTotal > 0) applyLast();
        fileState.lastTotalTokens = totTotal;
        fileState.lastTotalInput = totIn;
        fileState.lastTotalCached = totCached;
        fileState.lastTotalCacheWrite = totCacheWrite;
        fileState.lastTotalOutput = totOut;
      }
    } else if (last && Number.isFinite(lastTotal) && lastTotal > 0) {
      applyLast();
    }
  }

  const dateKey = deltaTokens > 0 ? localDateKey(evSec * 1000, timeZone) : '';
  if (deltaTokens > 0) {
    deltaWeight = weightedUnits({
      inputTokens: deltaInput,
      cacheReadTokens: deltaCached,
      cacheWriteTokens: deltaCacheWrite,
      outputTokens: deltaOutput
    }) || deltaTokens;

    if (dateKey) {
      if (!fileState.daily || typeof fileState.daily !== 'object') fileState.daily = {};
      let day = fileState.daily[dateKey];
      if (!day) {
        day = {
          tokens: 0,
          messages: 0,
          inputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          outputTokens: 0,
          firstSec: 0,
          lastSec: 0,
          plan: '',
          reset7dSec: 0,
          perModel: {}
        };
        fileState.daily[dateKey] = day;
      }
      if (!day.firstSec || evSec < day.firstSec) day.firstSec = evSec;
      if (evSec > (day.lastSec || 0)) day.lastSec = evSec;
      const hintRl = dayRlHint && dayRlHint[dateKey];
      if (hintRl) {
        if (!day.plan && hintRl.plan) day.plan = hintRl.plan;
        if (!day.reset7dSec && hintRl.reset7dSec) day.reset7dSec = hintRl.reset7dSec;
      }
      day.tokens += deltaTokens;
      day.messages += deltaMessages;
      day.inputTokens += deltaInput;
      day.cacheReadTokens += deltaCached;
      day.cacheWriteTokens += deltaCacheWrite;
      day.outputTokens += deltaOutput;
      const modelName = fileState.currentModel || 'codex-unknown';
      let pm = day.perModel[modelName];
      if (!pm) {
        pm = { tokens: 0, inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
        day.perModel[modelName] = pm;
      }
      pm.tokens += deltaTokens;
      pm.inputTokens += deltaInput;
      pm.cacheReadTokens += deltaCached;
      pm.cacheWriteTokens += deltaCacheWrite;
      pm.outputTokens += deltaOutput;
    }
  }

  const rl = obj.payload.rate_limits;
  if (!rl || typeof rl !== 'object') return;

  const plan = formatCodexPlan(rl.plan_type);
  if (plan) {
    if (!fileState.initialPlan) fileState.initialPlan = plan;
    fileState.plan = plan;
  }
  const { pool, poolLabel } = normalizeCodexPool(rl.limit_id, rl.limit_name);
  const evDateKey = dateKey || localDateKey(evSec * 1000, timeZone);
  const dayObj = evDateKey && fileState.daily ? fileState.daily[evDateKey] : null;
  if (dayObj) {
    if (!dayObj.firstSec || evSec < dayObj.firstSec) dayObj.firstSec = evSec;
    if (evSec > (dayObj.lastSec || 0)) dayObj.lastSec = evSec;
    if (plan) dayObj.plan = plan;
  } else if (dayRlHint && evDateKey && plan) {
    if (!dayRlHint[evDateKey]) dayRlHint[evDateKey] = { plan: '', reset7dSec: 0 };
    dayRlHint[evDateKey].plan = plan;
  }

  const slots = [rl.primary, rl.secondary];
  const touchedKinds = new Set();
  for (let s = 0; s < slots.length; s += 1) {
    const slot = slots[s];
    if (!slot || typeof slot !== 'object') continue;
    const classified = classifyCodexWindowMin(slot.window_minutes);
    if (!classified) continue;
    const { kind, windowMin } = classified;
    if (touchedKinds.has(kind)) continue;

    const usedPct = Number(slot.used_percent);
    const resetSec = Math.floor(Number(slot.resets_at));
    if (!Number.isFinite(usedPct) || !Number.isFinite(resetSec) || resetSec <= 1_500_000_000) continue;
    if (kind === '7d' && resetSec <= nowSec + FUTURE_MAX_SEC) {
      if (dayObj) {
        if (pool === 'codex' || !dayObj.reset7dSec) dayObj.reset7dSec = resetSec;
      } else if (dayRlHint && evDateKey) {
        if (!dayRlHint[evDateKey]) dayRlHint[evDateKey] = { plan: '', reset7dSec: 0 };
        if (pool === 'codex' || !dayRlHint[evDateKey].reset7dSec) dayRlHint[evDateKey].reset7dSec = resetSec;
      }
    }
    if (resetSec < cutoffSec || resetSec > nowSec + FUTURE_MAX_SEC) continue;

    touchedKinds.add(kind);
    const w = findOrCreateFileWindow(fileState.windows, pool, poolLabel, kind, windowMin, resetSec);
    if (plan) w.plan = plan;
    const startSec = w.resetSec - w.windowMin * 60;
    const dtMin = Math.round(clamp((evSec - startSec) / 60, 0, w.windowMin + 15));
    const usedTenths = Math.round(clamp(usedPct, 0, 100) * 10);
    w.pts.push([dtMin, usedTenths]);
    if (!w.firstObservedSec || evSec < w.firstObservedSec) w.firstObservedSec = evSec;
    if (evSec > w.observedAtSec) w.observedAtSec = evSec;
    if (deltaTokens > 0) {
      w.tokens += deltaTokens;
      w.messages += deltaMessages;
      let dayBucket = w.perDay[dateKey];
      if (!dayBucket) {
        dayBucket = { tokens: 0, weight: 0 };
        w.perDay[dateKey] = dayBucket;
      }
      dayBucket.tokens += deltaTokens;
      dayBucket.weight += deltaWeight;
    }
  }
}

function scanCodexFileIncremental(fp, stat, prevEntry, readBuf, nowSec, cutoffSec, timeZone) {
  let startOffset = 0;
  let fileState;
  if (prevEntry && Number.isInteger(prevEntry.byteOffset) && prevEntry.byteOffset >= 0 && stat.size >= prevEntry.byteOffset) {
    startOffset = prevEntry.byteOffset;
    fileState = prevEntry;
    if (!fileState.daily || typeof fileState.daily !== 'object') fileState.daily = {};
    if (!Number.isFinite(fileState.createdSec)) fileState.createdSec = 0;
    if (typeof fileState.initialPlan !== 'string') fileState.initialPlan = '';
  } else {
    fileState = {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      byteOffset: 0,
      accountKey: '',
      createdSec: 0,
      initialPlan: '',
      plan: '',
      currentModel: '',
      firstSec: 0,
      lastSec: 0,
      lastTotalTokens: 0,
      lastTotalInput: 0,
      lastTotalCached: 0,
      lastTotalCacheWrite: 0,
      lastTotalOutput: 0,
      daily: {},
      windows: {}
    };
  }

  let fd;
  const dayRlHint = {};
  try {
    fd = fs.openSync(fp, 'r');
    let filePos = startOffset;
    let lastCompleteOffset = startOffset;
    let carry = null;
    let carryOversized = false;

    while (filePos < stat.size) {
      const toRead = Math.min(readBuf.length, stat.size - filePos);
      const bytesRead = fs.readSync(fd, readBuf, 0, toRead, filePos);
      if (bytesRead <= 0) break;

      let lineStart = 0;
      let chunkPos = 0;
      while (chunkPos < bytesRead) {
        const nl = readBuf.indexOf(10, chunkPos);
        if (nl === -1 || nl >= bytesRead) break;

        const segLen = nl - lineStart;
        if (carry !== null || carryOversized) {
          if (!carryOversized) {
            const totalLen = carry.length + segLen;
            if (totalLen >= CODEX_MIN_LINE_BYTES && totalLen <= CODEX_MAX_LINE_BYTES) {
              const joined = Buffer.concat([carry, readBuf.subarray(lineStart, nl)], totalLen);
              processCodexLine(joined, fileState, nowSec, cutoffSec, timeZone, dayRlHint);
            }
          }
          carry = null;
          carryOversized = false;
        } else if (segLen >= CODEX_MIN_LINE_BYTES && segLen <= CODEX_MAX_LINE_BYTES) {
          processCodexLine(readBuf.subarray(lineStart, nl), fileState, nowSec, cutoffSec, timeZone, dayRlHint);
        }

        lastCompleteOffset = filePos + nl + 1;
        lineStart = nl + 1;
        chunkPos = nl + 1;
      }

      if (lineStart < bytesRead) {
        const remLen = bytesRead - lineStart;
        if (carryOversized) {
        } else if (carry !== null) {
          if (carry.length + remLen > CODEX_MAX_LINE_BYTES) {
            carry = null;
            carryOversized = true;
          } else {
            carry = Buffer.concat([carry, Buffer.from(readBuf.subarray(lineStart, bytesRead))]);
          }
        } else if (remLen > CODEX_MAX_LINE_BYTES) {
          carryOversized = true;
        } else {
          carry = Buffer.from(readBuf.subarray(lineStart, bytesRead));
        }
      }

      filePos += bytesRead;
    }

    if (!carryOversized && carry && carry.length >= CODEX_MIN_LINE_BYTES && carry.length <= CODEX_MAX_LINE_BYTES) {
      let validTail = false;
      try {
        JSON.parse(carry.toString('utf8'));
        validTail = true;
      } catch {}
      if (validTail) {
        processCodexLine(carry, fileState, nowSec, cutoffSec, timeZone, dayRlHint);
        lastCompleteOffset = filePos;
      }
    }

    for (const [k, w] of Object.entries(fileState.windows)) {
      if (w.resetSec < cutoffSec || w.resetSec > nowSec + FUTURE_MAX_SEC) {
        delete fileState.windows[k];
        continue;
      }
      w.pts = normalizePoints(w.pts, w.windowMin, maxPtsForKind(w.kind));
      if (w.pts.length === 0) delete fileState.windows[k];
    }

    fileState.mtimeMs = stat.mtimeMs;
    fileState.size = stat.size;
    fileState.byteOffset = lastCompleteOffset;
    return fileState;
  } catch {
    return prevEntry || null;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function loadCodexCache(stateDir, mem) {
  const cacheFile = path.join(stateDir, 'quota-codex-cache.json');
  const stamp = fileStamp(cacheFile);
  if (mem.codexCache && mem.codexCacheStamp === stamp) {
    return { cache: mem.codexCache, cacheFile };
  }
  let cache = stamp ? readJsonSafe(cacheFile, null) : null;
  if (!cache || cache.version !== CODEX_CACHE_VERSION || !cache.files || typeof cache.files !== 'object') {
    cache = { version: CODEX_CACHE_VERSION, knownAccounts: {}, files: {} };
  }
  if (!cache.knownAccounts || typeof cache.knownAccounts !== 'object') {
    cache.knownAccounts = {};
  }
  mem.codexCache = cache;
  mem.codexCacheStamp = stamp;
  mem.codexCacheGen += 1;
  mem.codexReattrMemo = null;
  mem.codexAggMemo = null;
  mem.codexDailyMemo = null;
  return { cache, cacheFile };
}

function recordKnownCodexAccount(cache, accountKey, hint, plan, planSec = 0) {
  if (!CODEX_KEY_RE.test(accountKey || '')) return false;
  if (!cache.knownAccounts || typeof cache.knownAccounts !== 'object') cache.knownAccounts = {};
  const prev = cache.knownAccounts[accountKey];
  const nextHint = preferBetterHint(hint || '', prev?.hint || '');
  const cleanPlan = cleanLabel(plan || '', '');
  const prevPlan = cleanLabel(prev?.plan || '', '');
  const prevPlanSec = Number.isFinite(Number(prev?.planSec)) && Number(prev.planSec) > 0
    ? Math.floor(Number(prev.planSec))
    : 0;
  const inPlanSec = Number.isFinite(Number(planSec)) && Number(planSec) > 0
    ? Math.floor(Number(planSec))
    : 0;

  let nextPlan = prevPlan;
  let nextPlanSec = prevPlanSec;
  if (cleanPlan) {
    if (!prevPlan || inPlanSec >= prevPlanSec) {
      nextPlan = cleanPlan;
      nextPlanSec = Math.max(inPlanSec, prevPlanSec);
    }
  }
  if (!nextHint && !nextPlan) return false;
  if (prev && prev.hint === nextHint && prev.plan === nextPlan && (prev.planSec || 0) === nextPlanSec) {
    return false;
  }
  cache.knownAccounts[accountKey] = { hint: nextHint, plan: nextPlan, planSec: nextPlanSec };
  return true;
}

function buildCodexReattributionContext(cache) {
  const authOwners7d = [];
  const switchTimeline = [];

  for (const fe of Object.values(cache.files || {})) {
    if (!fe || typeof fe !== 'object') continue;
    const acctKey = CODEX_KEY_RE.test(fe.accountKey || '') ? fe.accountKey : '';
    const createdSec = fe.createdSec || 0;
    if (!acctKey || createdSec <= 0) continue;

    const firstStartSec = Math.max(createdSec, fe.firstSec || 0);
    const sessionPlan = fe.initialPlan || fe.plan || '';
    switchTimeline.push({ createdSec, accountKey: acctKey, plan: sessionPlan });

    const fileWindows = Object.values(fe.windows || {});
    let earliest7dObs = Infinity;
    for (let i = 0; i < fileWindows.length; i += 1) {
      const w = fileWindows[i];
      if (!w || w.kind !== '7d' || !(w.resetSec > 0)) continue;
      const fo = w.firstObservedSec || w.observedAtSec || 0;
      if (fo > 0 && fo < earliest7dObs) earliest7dObs = fo;
    }

    const seenResetForFile = new Set();
    for (let i = 0; i < fileWindows.length; i += 1) {
      const w = fileWindows[i];
      if (!w || w.kind !== '7d' || !(w.resetSec > 0)) continue;
      if (createdSec < w.resetSec - 7 * 86400 - 300 || createdSec > w.resetSec + 300) continue;
      if (w.plan && fe.initialPlan && w.plan !== fe.initialPlan) continue;
      const firstObs = w.firstObservedSec || w.observedAtSec || 0;
      const nearStart = firstObs <= firstStartSec + 3600
        || (firstObs === earliest7dObs && firstObs <= firstStartSec + 12 * 3600);
      if (!nearStart) continue;
      const pool = w.pool || 'codex';
      const sig = `${pool}|${w.resetSec}`;
      if (seenResetForFile.has(sig)) continue;
      seenResetForFile.add(sig);
      authOwners7d.push({ pool, resetSec: w.resetSec, accountKey: acctKey, plan: w.plan || sessionPlan });
    }

    for (const day of Object.values(fe.daily || {})) {
      if (!day || !(day.reset7dSec > 0)) continue;
      const rSec = day.reset7dSec;
      if (createdSec < rSec - 7 * 86400 - 300 || createdSec > rSec + 300) continue;
      if (day.plan && fe.initialPlan && day.plan !== fe.initialPlan) continue;
      const dFirst = day.firstSec || day.lastSec || 0;
      if (dFirst > firstStartSec + 3600) continue;
      const sig = `codex|${rSec}`;
      if (seenResetForFile.has(sig)) continue;
      seenResetForFile.add(sig);
      authOwners7d.push({ pool: 'codex', resetSec: rSec, accountKey: acctKey, plan: day.plan || sessionPlan });
    }
  }

  switchTimeline.sort((a, b) => a.createdSec - b.createdSec || a.accountKey.localeCompare(b.accountKey));
  return { authOwners7d, switchTimeline };
}

function getCodexReattributionContext(cache, mem) {
  if (mem?.codexReattrMemo && mem.codexReattrMemo.gen === mem.codexCacheGen) {
    return mem.codexReattrMemo.ctx;
  }
  const ctx = buildCodexReattributionContext(cache);
  if (mem) mem.codexReattrMemo = { gen: mem.codexCacheGen, ctx };
  return ctx;
}

function matchAuthoritative7dOwner(authOwners7d, resetSec, pool, baseAcctKey, targetPlan) {
  if (!resetSec || resetSec <= 0) return '';
  let matchedAcct = '';
  for (let i = 0; i < authOwners7d.length; i += 1) {
    const owner = authOwners7d[i];
    if (pool && owner.pool && owner.pool !== pool) continue;
    if (Math.abs(owner.resetSec - resetSec) > JITTER_TOL_7D_SEC) continue;
    if (owner.accountKey === baseAcctKey) return '';
    if (targetPlan && owner.plan && owner.plan !== targetPlan) continue;
    if (!matchedAcct) {
      matchedAcct = owner.accountKey;
    } else if (matchedAcct !== owner.accountKey) {
      return '';
    }
  }
  return matchedAcct;
}

function matchSwitchTimeline(timeline, fileCreatedSec, observedSec, baseAcctKey, targetPlan) {
  if (!targetPlan || observedSec <= fileCreatedSec) return '';
  let candidateAcct = '';
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const s = timeline[i];
    if (s.createdSec > observedSec) continue;
    if (s.createdSec <= fileCreatedSec) break;
    if (s.accountKey === baseAcctKey) return '';
    if (!candidateAcct) {
      candidateAcct = s.accountKey;
    } else if (s.accountKey !== candidateAcct) {
      return '';
    }
    if (s.plan) {
      return s.plan === targetPlan ? candidateAcct : '';
    }
  }
  return '';
}

function resolveCodexFileAttribution(fe, baseAcctKey, ctx, timeZone) {
  const createdSec = fe.createdSec || 0;
  const firstStartSec = Math.max(createdSec, fe.firstSec || 0);
  const initialPlan = fe.initialPlan || '';
  const reattributedDays = new Map();
  const dayAcctMap = new Map();
  const winAcctMap = new Map();

  const canReattribute = Boolean(createdSec > 0 && CODEX_KEY_RE.test(baseAcctKey || ''));

  const resolveByRules = ({ observedSec, firstObsSec, reset7dSec, pool, plan }) => {
    if (!canReattribute || !(observedSec > createdSec + 3600)) return baseAcctKey;

    if (reset7dSec > 0) {
      const predatesCycle = createdSec < reset7dSec - 7 * 86400 - 300;
      const appearedOnResume = (firstObsSec || observedSec) > firstStartSec + 3600;
      if (predatesCycle || appearedOnResume) {
        const ownerB = matchAuthoritative7dOwner(ctx.authOwners7d, reset7dSec, pool, baseAcctKey, plan);
        if (ownerB) return ownerB;
      }
    }

    if (plan && initialPlan && plan !== initialPlan) {
      const switchB = matchSwitchTimeline(ctx.switchTimeline, createdSec, observedSec, baseAcctKey, plan);
      if (switchB) return switchB;
    }

    return baseAcctKey;
  };

  for (const [date, day] of Object.entries(fe.daily || {})) {
    if (!day || typeof day !== 'object') continue;
    const obsSec = day.lastSec || day.firstSec || 0;
    const firstObsSec = day.firstSec || obsSec;
    const resolved = resolveByRules({
      observedSec: obsSec,
      firstObsSec,
      reset7dSec: day.reset7dSec || 0,
      pool: '',
      plan: day.plan || ''
    });
    dayAcctMap.set(date, resolved);
    if (resolved !== baseAcctKey) reattributedDays.set(date, resolved);
  }

  const windowsEntries = Object.entries(fe.windows || {});
  for (let i = 0; i < windowsEntries.length; i += 1) {
    const [winKey, w] = windowsEntries[i];
    if (!w || w.kind !== '7d') continue;
    const obsSec = w.observedAtSec || 0;
    const firstObsSec = w.firstObservedSec || obsSec;
    const resolved = resolveByRules({
      observedSec: obsSec,
      firstObsSec,
      reset7dSec: w.resetSec || 0,
      pool: w.pool || 'codex',
      plan: w.plan || ''
    });
    winAcctMap.set(winKey, resolved);
    if (resolved !== baseAcctKey) {
      if (obsSec > 0) {
        const obsDate = localDateKey(obsSec * 1000, timeZone);
        if (obsDate && !reattributedDays.has(obsDate)) reattributedDays.set(obsDate, resolved);
      }
      for (const d of Object.keys(w.perDay || {})) {
        if (!reattributedDays.has(d)) reattributedDays.set(d, resolved);
      }
    }
  }

  for (let i = 0; i < windowsEntries.length; i += 1) {
    const [winKey, w] = windowsEntries[i];
    if (!w || w.kind !== '5h') continue;
    const obsSec = w.observedAtSec || 0;
    let resolved = baseAcctKey;
    if (canReattribute && obsSec > createdSec + 3600) {
      const obsDate = localDateKey(obsSec * 1000, timeZone);
      if (obsDate && reattributedDays.has(obsDate)) {
        resolved = reattributedDays.get(obsDate);
      } else {
        for (const d of Object.keys(w.perDay || {})) {
          if (reattributedDays.has(d)) {
            resolved = reattributedDays.get(d);
            break;
          }
        }
        if (resolved === baseAcctKey) {
          resolved = resolveByRules({
            observedSec: obsSec,
            firstObsSec: w.firstObservedSec || obsSec,
            reset7dSec: 0,
            pool: w.pool || 'codex',
            plan: w.plan || ''
          });
        }
      }
    }
    winAcctMap.set(winKey, resolved);
  }

  return { dayAcctMap, winAcctMap, hasReattributed: reattributedDays.size > 0 };
}

function ensureCodexCacheScanned(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const dailyCutoffMs = nowMs - DAILY_RETENTION_SEC * 1000;
  const cutoffSec = nowSec - RETENTION_SEC;
  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const codexHome = options.codexHome || resolveCodexHome(options);
  const sessionsDir = path.join(codexHome, 'sessions');

  const authInfo = readCodexAuth(codexHome, nowSec);
  const { cache, cacheFile } = loadCodexCache(stateDir, mem);

  const liveFiles = [];
  walkJsonlFiles(sessionsDir, dailyCutoffMs, liveFiles);
  const liveSet = new Set();
  let filesChanged = false;
  let cacheDirty = false;
  let readBuf = null;

  for (let i = 0; i < liveFiles.length; i += 1) {
    const { fp, mtimeMs, size } = liveFiles[i];
    liveSet.add(fp);
    const prev = cache.files[fp];
    if (prev && prev.mtimeMs === mtimeMs && prev.size === size) continue;
    if (!readBuf) readBuf = Buffer.allocUnsafe(CODEX_CHUNK_BYTES);
    const updated = scanCodexFileIncremental(fp, { mtimeMs, size }, prev, readBuf, nowSec, cutoffSec, timeZone);
    if (updated) {
      cache.files[fp] = updated;
      filesChanged = true;
      cacheDirty = true;
    }
  }

  for (const fp of Object.keys(cache.files)) {
    if (!liveSet.has(fp)) {
      delete cache.files[fp];
      filesChanged = true;
      cacheDirty = true;
    }
  }

  if (filesChanged) {
    const reattrCtx = buildCodexReattributionContext(cache);
    const newestPlanByAcct = new Map();
    const notePlan = (k, plan, sec) => {
      if (!CODEX_KEY_RE.test(k || '') || !plan) return;
      const cur = newestPlanByAcct.get(k);
      if (!cur || sec >= cur.sec) newestPlanByAcct.set(k, { sec, plan });
    };

    for (const fe of Object.values(cache.files)) {
      if (!fe || typeof fe !== 'object') continue;
      const baseAcctKey = CODEX_KEY_RE.test(fe.accountKey || '') ? fe.accountKey : authInfo.accountKey;
      if (!CODEX_KEY_RE.test(baseAcctKey || '')) continue;
      const { dayAcctMap, winAcctMap, hasReattributed } = resolveCodexFileAttribution(fe, baseAcctKey, reattrCtx, timeZone);

      let sawAttributedPlan = false;
      for (const [date, day] of Object.entries(fe.daily || {})) {
        if (!day || !day.plan) continue;
        const k = dayAcctMap.get(date) || baseAcctKey;
        const sec = day.lastSec || day.firstSec || fe.lastSec || Math.floor((fe.mtimeMs || 0) / 1000);
        notePlan(k, day.plan, sec);
        sawAttributedPlan = true;
      }
      for (const [winKey, w] of Object.entries(fe.windows || {})) {
        if (!w || !w.plan) continue;
        const k = winAcctMap.get(winKey) || baseAcctKey;
        const sec = w.observedAtSec || w.firstObservedSec || fe.lastSec || Math.floor((fe.mtimeMs || 0) / 1000);
        notePlan(k, w.plan, sec);
        sawAttributedPlan = true;
      }
      if (!sawAttributedPlan && fe.plan && !hasReattributed) {
        const sec = fe.lastSec || Math.floor((fe.mtimeMs || 0) / 1000);
        notePlan(baseAcctKey, fe.plan, sec);
      }
    }

    for (const [k, info] of newestPlanByAcct.entries()) {
      if (recordKnownCodexAccount(cache, k, '', info.plan, info.sec)) cacheDirty = true;
    }
  }
  if (CODEX_KEY_RE.test(authInfo.accountKey || '')) {
    if (recordKnownCodexAccount(cache, authInfo.accountKey, authInfo.hint, authInfo.plan, authInfo.planSec)) {
      cacheDirty = true;
    }
  }

  if (cacheDirty) {
    mem.codexCacheGen += 1;
    mem.codexReattrMemo = null;
    mem.codexAggMemo = null;
    mem.codexDailyMemo = null;
    if (options.persist !== false) {
      try {
        writeJsonAtomic(cacheFile, cache);
        mem.codexCacheStamp = fileStamp(cacheFile);
      } catch {}
    }
  }

  return { cache, authInfo, nowMs, nowSec, cutoffSec, timeZone, mem, cacheDirty };
}

function codexDailyCostForDay(tsDay) {
  if (!tsDay || typeof tsDay !== 'object') return null;
  const cc = tsDay.perClient?.codex;
  if (cc && Number(cc.cost) > 0 && Number(cc.tokens) > 0) {
    return { cost: Number(cc.cost), tokens: Number(cc.tokens) };
  }
  let cost = 0;
  let tokens = 0;
  for (const [model, m] of Object.entries(tsDay.perModel || {})) {
    const lc = model.toLowerCase();
    if (lc.includes('codex') || lc.startsWith('gpt-') || /^o[134](?:-|$)/.test(lc)) {
      if (Number(m?.cost) > 0 && Number(m?.tokens) > 0) {
        cost += Number(m.cost);
        tokens += Number(m.tokens);
      }
    }
  }
  return cost > 0 && tokens > 0 ? { cost, tokens } : null;
}

function scanCodexQuotaWindows(options = {}) {
  const { cache, authInfo, nowSec, cutoffSec, timeZone, mem, cacheDirty } = ensureCodexCacheScanned(options);

  const dailyRows = Array.isArray(options.historyDaily) ? options.historyDaily : [];
  const lastDaily = dailyRows.length > 0 ? dailyRows[dailyRows.length - 1] : null;
  const aggKey = `${mem.codexCacheGen}|${authInfo.accountKey}|${authInfo.hint}|${authInfo.plan}|${authInfo.planSec}|${timeZone}|${dailyRows.length}|${lastDaily?.date || ''}:${lastDaily?.cost || 0}:${lastDaily?.tokens || 0}`;
  if (
    !cacheDirty
    && mem.codexAggMemo
    && mem.codexAggMemo.key === aggKey
    && Math.abs(nowSec - mem.codexAggMemo.nowSec) < 300
  ) {
    return mem.codexAggMemo.result;
  }

  const reattrCtx = getCodexReattributionContext(cache, mem);

  const grouped = new Map();
  const acctMeta = new Map();
  const recordAccount = (key, hint, plan, planSec) => {
    if (!CODEX_KEY_RE.test(key)) return;
    let prev = acctMeta.get(key);
    if (!prev) {
      prev = { hint: '', plan: '', planSec: 0 };
      acctMeta.set(key, prev);
    }
    const known = cache.knownAccounts?.[key];
    prev.hint = preferBetterHint(hint || '', preferBetterHint(prev.hint, known?.hint || ''));
    const sec = Number.isFinite(Number(planSec)) && Number(planSec) > 0 ? Math.floor(Number(planSec)) : 0;
    if (plan && (!prev.plan || sec >= prev.planSec)) {
      prev.plan = plan;
      prev.planSec = Math.max(sec, prev.planSec);
    }
  };

  for (const fileEntry of Object.values(cache.files)) {
    const baseAcctKey = CODEX_KEY_RE.test(fileEntry.accountKey || '') ? fileEntry.accountKey : authInfo.accountKey;
    if (!CODEX_KEY_RE.test(baseAcctKey || '')) continue;
    const { winAcctMap, hasReattributed } = resolveCodexFileAttribution(fileEntry, baseAcctKey, reattrCtx, timeZone);

    for (const [winKey, w] of Object.entries(fileEntry.windows || {})) {
      if (!w || !Array.isArray(w.pts) || w.pts.length === 0) continue;
      if (w.resetSec < cutoffSec || w.resetSec > nowSec + FUTURE_MAX_SEC) continue;
      const acctKey = winAcctMap.get(winKey) || baseAcctKey;
      const known = cache.knownAccounts?.[acctKey];
      const hint = preferBetterHint(acctKey === authInfo.accountKey ? authInfo.hint : '', known?.hint || '');
      const baseDefaultPlan = acctKey === baseAcctKey
        ? (fileEntry.initialPlan || (hasReattributed ? '' : fileEntry.plan) || '')
        : '';
      const defaultPlan = baseDefaultPlan || (acctKey === authInfo.accountKey ? authInfo.plan : '') || known?.plan || '';
      const groupKey = `${acctKey}|${w.pool}|${w.kind}`;
      let list = grouped.get(groupKey);
      if (!list) { list = []; grouped.set(groupKey, list); }
      list.push({
        accountKey: acctKey,
        hint,
        pool: w.pool,
        poolLabel: w.poolLabel || 'Codex',
        kind: w.kind,
        windowMin: w.windowMin,
        resetSec: w.resetSec,
        plan: w.plan || defaultPlan,
        observedAtSec: w.observedAtSec || 0,
        pts: w.pts,
        tokens: w.tokens || 0,
        messages: w.messages || 0,
        perDay: w.perDay || {}
      });
    }
  }

  const mergedWindows = [];
  const dayTotalsByKind = { '5h': new Map(), '7d': new Map() };

  for (const list of grouped.values()) {
    list.sort((a, b) => a.resetSec - b.resetSec);
    const clusters = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const tol = jitterToleranceForKind(item.kind);
      let matched = null;
      for (let c = clusters.length - 1; c >= 0; c -= 1) {
        if (Math.abs(item.resetSec - clusters[c].anchorResetSec) <= tol) {
          matched = clusters[c];
          break;
        }
        if (item.resetSec - clusters[c].anchorResetSec > tol) break;
      }
      if (!matched) {
        matched = {
          anchorResetSec: item.resetSec,
          items: []
        };
        clusters.push(matched);
      }
      matched.items.push(item);
    }

    for (const cluster of clusters) {
      const items = cluster.items;
      const first = items[0];
      const canonResetSec = cluster.anchorResetSec;
      const windowMin = first.windowMin;
      const canonStartSec = canonResetSec - windowMin * 60;
      let observedAtSec = 0;
      let plan = '';
      let poolLabel = first.poolLabel;
      let tokens = 0;
      let messages = 0;
      const perDay = {};
      const combinedPts = [];

      for (const item of items) {
        if (item.observedAtSec >= observedAtSec) {
          observedAtSec = item.observedAtSec;
          if (item.plan) plan = item.plan;
        } else if (!plan && item.plan) {
          plan = item.plan;
        }
        if (item.poolLabel) poolLabel = item.poolLabel;
        tokens += item.tokens;
        messages += item.messages;
        const itemStartSec = item.resetSec - windowMin * 60;
        const shiftMin = Math.round((itemStartSec - canonStartSec) / 60);
        for (const [dt, u] of item.pts) {
          combinedPts.push([dt + shiftMin, u]);
        }
        for (const [d, b] of Object.entries(item.perDay)) {
          let cur = perDay[d];
          if (!cur) { cur = { tokens: 0, weight: 0 }; perDay[d] = cur; }
          cur.tokens += b.tokens || 0;
          cur.weight += b.weight || 0;
        }
      }

      const pts = normalizePoints(combinedPts, windowMin, maxPtsForKind(first.kind));
      if (pts.length === 0) continue;

      const kindTotals = dayTotalsByKind[first.kind];
      for (const [d, b] of Object.entries(perDay)) {
        const cur = kindTotals.get(d) || { tokens: 0, weight: 0 };
        cur.tokens += b.tokens;
        cur.weight += b.weight;
        kindTotals.set(d, cur);
      }

      const finalObsSec = observedAtSec || canonStartSec;
      recordAccount(first.accountKey, first.hint, plan, finalObsSec);
      mergedWindows.push({
        provider: 'codex',
        accountKey: first.accountKey,
        pool: first.pool,
        poolLabel,
        kind: first.kind,
        windowMin,
        startSec: canonStartSec,
        resetSec: canonResetSec,
        plan,
        source: 'codex_jsonl',
        observedAtSec: finalObsSec,
        pts,
        tokens: Math.max(0, Math.round(tokens)),
        cost: 0,
        messages: Math.max(0, Math.round(messages)),
        _perDay: perDay
      });
    }
  }

  const accounts = {};
  for (const [key, meta] of acctMeta.entries()) {
    const known = cache.knownAccounts?.[key];
    const isAuthAcct = key === authInfo.accountKey;
    let resolvedPlan = meta.plan || '';
    let resolvedPlanSec = meta.planSec || 0;
    if (known?.plan && (!resolvedPlan || (known.planSec || 0) >= resolvedPlanSec)) {
      resolvedPlan = known.plan;
      resolvedPlanSec = Math.max(known.planSec || 0, resolvedPlanSec);
    }
    if (isAuthAcct && authInfo.plan && (!resolvedPlan || (authInfo.planSec || 0) >= resolvedPlanSec)) {
      resolvedPlan = authInfo.plan;
      resolvedPlanSec = authInfo.planSec || resolvedPlanSec;
    }
    accounts[key] = {
      provider: 'codex',
      hint: preferBetterHint(isAuthAcct ? authInfo.hint : '', preferBetterHint(meta.hint, known?.hint || '')),
      plan: cleanLabel(resolvedPlan, ''),
      planUpdatedAt: resolvedPlanSec > 0 ? new Date(resolvedPlanSec * 1000).toISOString() : ''
    };
  }

  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));
  for (const w of mergedWindows) {
    let winCost = 0;
    const kindTotals = dayTotalsByKind[w.kind];
    for (const [date, b] of Object.entries(w._perDay)) {
      if (b.tokens <= 0) continue;
      const dayPricing = codexDailyCostForDay(tokscaleByDate.get(date));
      if (!dayPricing) continue;
      const scannedDay = kindTotals.get(date) || { tokens: b.tokens, weight: b.weight };
      if (scannedDay.tokens > dayPricing.tokens && scannedDay.weight > 0) {
        winCost += dayPricing.cost * (b.weight / scannedDay.weight);
      } else {
        const denomTokens = Math.max(dayPricing.tokens, scannedDay.tokens, 1);
        winCost += dayPricing.cost * Math.min(1, b.tokens / denomTokens);
      }
    }
    w.cost = roundCost(winCost);
    delete w._perDay;
  }

  const result = { accounts, windows: mergedWindows };
  mem.codexAggMemo = { key: aggKey, nowSec, result };
  return result;
}

function collectCodexAccountDaily(options = {}) {
  const { cache, authInfo, timeZone, mem, cacheDirty } = ensureCodexCacheScanned(options);
  const dailyRows = Array.isArray(options.historyDaily) ? options.historyDaily : [];
  const lastDaily = dailyRows.length > 0 ? dailyRows[dailyRows.length - 1] : null;
  const memoKey = `${mem.codexCacheGen}|${authInfo.accountKey}|${authInfo.hint}|${authInfo.plan}|${authInfo.planSec}|${timeZone}|${dailyRows.length}|${lastDaily?.date || ''}:${lastDaily?.cost || 0}:${lastDaily?.tokens || 0}`;
  if (
    !cacheDirty
    && mem.codexDailyMemo
    && mem.codexDailyMemo.key === memoKey
    && mem.codexDailyMemo.historyRef === options.historyDaily
  ) {
    return mem.codexDailyMemo.result;
  }

  const reattrCtx = getCodexReattributionContext(cache, mem);
  const rawByDate = new Map();
  const acctTimes = new Map();

  for (const fileEntry of Object.values(cache.files)) {
    if (!fileEntry || typeof fileEntry !== 'object') continue;
    const baseAcctKey = CODEX_KEY_RE.test(fileEntry.accountKey || '') ? fileEntry.accountKey : authInfo.accountKey;
    if (!CODEX_KEY_RE.test(baseAcctKey || '')) continue;

    const fileDaily = fileEntry.daily;
    if (!fileDaily || typeof fileDaily !== 'object') continue;
    const { dayAcctMap, hasReattributed } = resolveCodexFileAttribution(fileEntry, baseAcctKey, reattrCtx, timeZone);

    for (const [date, day] of Object.entries(fileDaily)) {
      if (!day || !(day.tokens > 0)) continue;
      const acctKey = dayAcctMap.get(date) || baseAcctKey;
      let byAcct = rawByDate.get(date);
      if (!byAcct) { byAcct = new Map(); rawByDate.set(date, byAcct); }
      let bucket = byAcct.get(acctKey);
      if (!bucket) {
        bucket = {
          tokens: 0,
          messages: 0,
          inputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          outputTokens: 0,
          perModel: {}
        };
        byAcct.set(acctKey, bucket);
      }
      bucket.tokens += day.tokens || 0;
      bucket.messages += day.messages || 0;
      bucket.inputTokens += day.inputTokens || 0;
      bucket.cacheReadTokens += day.cacheReadTokens || 0;
      bucket.cacheWriteTokens += day.cacheWriteTokens || 0;
      bucket.outputTokens += day.outputTokens || 0;

      for (const [modelName, m] of Object.entries(day.perModel || {})) {
        if (!m || !(m.tokens > 0)) continue;
        let pm = bucket.perModel[modelName];
        if (!pm) {
          pm = { tokens: 0, inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
          bucket.perModel[modelName] = pm;
        }
        pm.tokens += m.tokens || 0;
        pm.inputTokens += m.inputTokens || 0;
        pm.cacheReadTokens += m.cacheReadTokens || 0;
        pm.cacheWriteTokens += m.cacheWriteTokens || 0;
        pm.outputTokens += m.outputTokens || 0;
      }

      const dFirst = day.firstSec || day.lastSec || fileEntry.firstSec || (fileEntry.mtimeMs ? Math.floor(fileEntry.mtimeMs / 1000) : 0);
      const dLast = day.lastSec || day.firstSec || fileEntry.lastSec || (fileEntry.mtimeMs ? Math.floor(fileEntry.mtimeMs / 1000) : 0);
      const dPlan = day.plan || (acctKey === baseAcctKey ? (fileEntry.initialPlan || (hasReattributed ? '' : fileEntry.plan) || '') : '');
      let meta = acctTimes.get(acctKey);
      if (!meta) {
        meta = { firstSec: 0, lastSec: 0, plan: '', planSec: 0 };
        acctTimes.set(acctKey, meta);
      }
      if (dFirst > 0 && (!meta.firstSec || dFirst < meta.firstSec)) meta.firstSec = dFirst;
      if (dLast > 0 && dLast > meta.lastSec) meta.lastSec = dLast;
      if (dPlan && dLast >= meta.planSec) {
        meta.plan = dPlan;
        meta.planSec = dLast;
      }
    }
  }

  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));
  const dailyByDate = new Map();
  const sortedDates = [...rawByDate.keys()].sort();

  for (const date of sortedDates) {
    const byAcct = rawByDate.get(date);
    if (!byAcct || byAcct.size === 0) continue;
    const tsDay = tokscaleByDate.get(date);
    const codexDay = codexDailyCostForDay(tsDay);
    const tsModels = tsDay?.perModel || {};

    const modelWeightTotals = new Map();
    const modelTokenTotals = new Map();
    let dayWeightTotal = 0;
    for (const bucket of byAcct.values()) {
      for (const [model, m] of Object.entries(bucket.perModel)) {
        const w = weightedUnits(m) || m.tokens;
        modelWeightTotals.set(model, (modelWeightTotals.get(model) || 0) + w);
        modelTokenTotals.set(model, (modelTokenTotals.get(model) || 0) + m.tokens);
        dayWeightTotal += w;
      }
    }

    const dayOut = {};
    let rawDayCostSum = 0;
    for (const [acctKey, bucket] of byAcct.entries()) {
      const perModelOut = {};
      let acctCost = 0;
      for (const [model, m] of Object.entries(bucket.perModel)) {
        const tsModel = tsModels[model];
        let mCost = 0;
        if (tsModel && tsModel.cost > 0 && tsModel.tokens > 0) {
          const totalMWeight = modelWeightTotals.get(model) || 1;
          const totalMTokens = modelTokenTotals.get(model) || 1;
          const codexModelCost = tsModel.tokens > totalMTokens
            ? tsModel.cost * (totalMTokens / tsModel.tokens)
            : tsModel.cost;
          const w = weightedUnits(m) || m.tokens;
          mCost = codexModelCost * (w / totalMWeight);
        } else if (codexDay && codexDay.cost > 0 && dayWeightTotal > 0) {
          const w = weightedUnits(m) || m.tokens;
          mCost = codexDay.cost * (w / dayWeightTotal);
        }
        acctCost += mCost;
        perModelOut[model] = {
          tokens: Math.max(0, Math.round(m.tokens)),
          cost: mCost,
          cacheReadTokens: Math.max(0, Math.round(m.cacheReadTokens)),
          cacheWriteTokens: Math.max(0, Math.round(m.cacheWriteTokens)),
          outputTokens: Math.max(0, Math.round(m.outputTokens)),
          unclassifiedTokens: 0
        };
      }
      rawDayCostSum += acctCost;
      dayOut[acctKey] = {
        tokens: Math.max(0, Math.round(bucket.tokens)),
        cost: acctCost,
        messages: Math.max(0, Math.round(bucket.messages)),
        cacheReadTokens: Math.max(0, Math.round(bucket.cacheReadTokens)),
        cacheWriteTokens: Math.max(0, Math.round(bucket.cacheWriteTokens)),
        outputTokens: Math.max(0, Math.round(bucket.outputTokens)),
        unclassifiedTokens: 0,
        perModel: perModelOut
      };
    }

    if (codexDay && codexDay.cost > 0 && rawDayCostSum > 0) {
      const scale = codexDay.cost / rawDayCostSum;
      for (const entry of Object.values(dayOut)) {
        entry.cost = Math.round(entry.cost * scale * 1e8) / 1e8;
        for (const m of Object.values(entry.perModel)) {
          m.cost = Math.round(m.cost * scale * 1e8) / 1e8;
        }
      }
    } else {
      for (const entry of Object.values(dayOut)) {
        entry.cost = Math.round(entry.cost * 1e8) / 1e8;
        for (const m of Object.values(entry.perModel)) {
          m.cost = Math.round(m.cost * 1e8) / 1e8;
        }
      }
    }

    dailyByDate.set(date, dayOut);
  }

  const accounts = {};
  for (const [acctKey, meta] of acctTimes.entries()) {
    const known = cache.knownAccounts?.[acctKey];
    const isAuthAcct = acctKey === authInfo.accountKey;
    const hint = preferBetterHint(isAuthAcct ? authInfo.hint : '', known?.hint || '');
    let resolvedPlan = meta.plan || '';
    let resolvedPlanSec = meta.planSec || 0;
    if (known?.plan && (!resolvedPlan || (known.planSec || 0) >= resolvedPlanSec)) {
      resolvedPlan = known.plan;
      resolvedPlanSec = Math.max(known.planSec || 0, resolvedPlanSec);
    }
    if (isAuthAcct && authInfo.plan && (!resolvedPlan || (authInfo.planSec || 0) >= resolvedPlanSec)) {
      resolvedPlan = authInfo.plan;
      resolvedPlanSec = authInfo.planSec || resolvedPlanSec;
    }
    accounts[acctKey] = {
      hint,
      provider: 'codex',
      plan: cleanLabel(resolvedPlan, ''),
      planUpdatedAt: resolvedPlanSec > 0 ? new Date(resolvedPlanSec * 1000).toISOString() : '',
      firstSeen: meta.firstSec ? new Date(meta.firstSec * 1000).toISOString() : null,
      lastSeen: meta.lastSec ? new Date(meta.lastSec * 1000).toISOString() : null
    };
  }
  if (
    CODEX_KEY_RE.test(authInfo.accountKey || '')
    && authInfo.plan
    && !Object.hasOwn(accounts, authInfo.accountKey)
  ) {
    const known = cache.knownAccounts?.[authInfo.accountKey];
    let resolvedPlan = authInfo.plan;
    let resolvedPlanSec = authInfo.planSec || 0;
    if (known?.plan && (known.planSec || 0) > resolvedPlanSec) {
      resolvedPlan = known.plan;
      resolvedPlanSec = known.planSec;
    }
    accounts[authInfo.accountKey] = {
      hint: preferBetterHint(authInfo.hint, known?.hint || ''),
      provider: 'codex',
      plan: cleanLabel(resolvedPlan, ''),
      planUpdatedAt: resolvedPlanSec > 0 ? new Date(resolvedPlanSec * 1000).toISOString() : '',
      firstSeen: '',
      lastSeen: ''
    };
  }

  const result = { accounts, dailyByDate };
  mem.codexDailyMemo = { key: memoKey, historyRef: options.historyDaily, result };
  return result;
}

function getKnownAgyPlans(stateDirOrOptions) {
  const resolved = typeof stateDirOrOptions === 'string' && stateDirOrOptions.trim()
    ? path.resolve(stateDirOrOptions)
    : defaultStateDir(stateDirOrOptions && typeof stateDirOrOptions === 'object' ? stateDirOrOptions : {});
  const mem = getMemState(resolved);
  const { state } = loadAgyWindowState(resolved, mem);
  const plans = {};
  for (const [key, meta] of Object.entries(state?.accounts || {})) {
    if (!AGY_KEY_RE.test(key)) continue;
    const plan = cleanLabel(meta?.plan || '', '');
    if (!plan) continue;
    const pSec = (Number.isFinite(Number(meta?.planSec)) && Number(meta.planSec) > 0)
      ? Math.floor(Number(meta.planSec))
      : (Number.isFinite(Number(meta?.lastSeenSec)) && Number(meta.lastSeenSec) > 0 ? Math.floor(Number(meta.lastSeenSec)) : 0);
    plans[key] = {
      plan,
      planUpdatedAt: pSec > 0 ? new Date(pSec * 1000).toISOString() : ''
    };
  }
  for (const w of state?.windows || []) {
    if (!w || !AGY_KEY_RE.test(w.accountKey || '')) continue;
    const plan = cleanLabel(w.plan || '', '');
    if (!plan) continue;
    const wSec = Number.isFinite(Number(w.observedAtSec)) && Number(w.observedAtSec) > 0
      ? Math.floor(Number(w.observedAtSec))
      : (Number.isFinite(Number(w.startSec)) && Number(w.startSec) > 0 ? Math.floor(Number(w.startSec)) : 0);
    const prev = plans[w.accountKey];
    const prevSec = prev?.planUpdatedAt ? Math.floor(Date.parse(prev.planUpdatedAt) / 1000) : 0;
    if (!prev || wSec > prevSec) {
      plans[w.accountKey] = {
        plan,
        planUpdatedAt: wSec > 0 ? new Date(wSec * 1000).toISOString() : ''
      };
    }
  }
  return plans;
}


function resolveTokenMonitorRoot(explicitRoot) {
  if (explicitRoot) return explicitRoot;
  try { return path.dirname(require.resolve('token-monitor/package.json')); } catch {}
  try { return path.dirname(require.resolve('token-monitor/package.json', { paths: [process.cwd(), __dirname] })); } catch {}
  return null;
}

function loadTokenMonitorAgyHelpers(options = {}) {
  let oauthMod = options.oauthMod || null;
  let probeMod = options.probeMod || null;
  let cliQuotaMod = options.cliQuotaMod || null;
  if (oauthMod && probeMod) return { oauthMod, probeMod, cliQuotaMod };

  const tmRoot = resolveTokenMonitorRoot(options.tokenMonitorRoot);
  if (!tmRoot) return { oauthMod, probeMod, cliQuotaMod };

  if (!oauthMod) {
    try { oauthMod = require(path.join(tmRoot, 'src/shared/providers/antigravity/oauth')); } catch {}
  }
  if (!probeMod) {
    try { probeMod = require(path.join(tmRoot, 'src/shared/providers/antigravity/probe')); } catch {}
  }
  if (!cliQuotaMod) {
    try { cliQuotaMod = require(path.join(tmRoot, 'src/shared/providers/antigravity/cliQuota')); } catch {}
  }
  return { oauthMod, probeMod, cliQuotaMod };
}

function fallbackDiscoverAgySources(options = {}) {
  const agy = getAgyAccountsMod();
  if (typeof agy?.discoverAgySources === 'function') return agy.discoverAgySources(options);
  const homeDir = options.homeDir || os.homedir();
  const env = options.env || process.env;
  const geminiRoots = [];
  const primary = typeof env.GEMINI_CLI_HOME === 'string' && env.GEMINI_CLI_HOME.trim()
    ? expandHome(env.GEMINI_CLI_HOME, homeDir)
    : path.join(homeDir, '.gemini');
  if (fs.existsSync(primary)) geminiRoots.push(primary);
  const cliLogDirs = [];
  const cliOauthFiles = [];
  for (const r of geminiRoots) {
    const ld = path.join(r, 'antigravity-cli', 'log');
    if (fs.existsSync(ld)) cliLogDirs.push(ld);
    for (const f of [path.join(r, 'antigravity-cli', 'antigravity-oauth-token'), path.join(r, 'jetski-standalone-oauth-token')]) {
      if (fs.existsSync(f)) cliOauthFiles.push(f);
    }
  }
  return { homeDir, geminiRoots, cliLogDirs, cliConvDirs: [], cliOauthFiles, ideStates: [], ideCacheDirs: [] };
}

function hasLocalAgyArtifacts(sources, homeDir) {
  if (sources.ideStates.length > 0 || sources.geminiRoots.length > 0 || sources.cliOauthFiles.length > 0) {
    return true;
  }
  try {
    if (fs.existsSync(path.join(homeDir, '.gemini', 'antigravity'))) return true;
  } catch {}
  return false;
}

function parseExpiryMs(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 20_000_000_000 ? raw : raw * 1000;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function readOauthTokenEntry(filePath) {
  const data = readJsonSafe(filePath, null);
  if (!data || typeof data !== 'object') return null;
  const tok = data.token && typeof data.token === 'object' ? data.token : data;
  const accessToken = String(tok.access_token || tok.accessToken || '').trim();
  const refreshToken = String(tok.refresh_token || tok.refreshToken || '').trim();
  if (!accessToken && !refreshToken) return null;
  const idToken = String(tok.id_token || data.id_token || '').trim();
  const jwtClaims = idToken ? decodeJwtPayload(idToken) : null;
  const email = normalizeEmail(data.id_token_email || data.email || data.accountEmail || jwtClaims?.email || '');
  let mtimeMs = 0;
  try { mtimeMs = fs.statSync(filePath).mtimeMs; } catch {}
  return {
    filePath,
    mtimeMs,
    email,
    accessToken,
    refreshToken,
    expiresAt: parseExpiryMs(tok.expiry ?? tok.expiry_date ?? tok.expires_at ?? data.expiry),
    idToken,
    projectId: String(data.project_id || data.projectId || '').trim()
  };
}

function extractAgyAccountPlan(snapshot, source, nowSec) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const email = normalizeEmail(snapshot.accountEmail || '');
  const accountKey = agyAccountKey(email);
  if (!accountKey) return null;
  const plan = cleanLabel(snapshot.accountPlan || '', '');
  if (!plan) return null;
  return {
    accountKey,
    hint: maskEmailHint(email),
    plan,
    observedAtSec: nowSec,
    source
  };
}

function extractAgyWindowsFromSnapshot(snapshot, source, nowSec) {
  const out = [];
  if (!snapshot || typeof snapshot !== 'object') return out;
  const email = normalizeEmail(snapshot.accountEmail || '');
  const accountKey = agyAccountKey(email);
  if (!accountKey) return out;
  const hint = maskEmailHint(email);
  const plan = cleanLabel(snapshot.accountPlan || '');

  const rawWindows = Array.isArray(snapshot.windows) ? snapshot.windows : [];
  for (const w of rawWindows) {
    if (!w || typeof w !== 'object') continue;
    const rem = Number(w.remainingFraction);
    if (!Number.isFinite(rem) || rem < 0 || rem > 1) continue;
    const resetSec = parseTimestampSec(w.resetTime);
    if (resetSec <= 1_500_000_000) continue;

    let kind = '';
    let windowMin = 0;
    const kLower = String(w.kind || '').toLowerCase();
    const nLower = String(w.name || '').toLowerCase();
    if (kLower === 'session' || kLower === '5h' || /5-?hour|5h|session/.test(nLower)) {
      kind = '5h';
      windowMin = 300;
    } else if (kLower === 'weekly' || kLower === '7d' || /weekly|7d/.test(nLower)) {
      kind = '7d';
      windowMin = 10080;
    } else {
      continue;
    }
    const { pool, poolLabel } = normalizeAgyPool(w.name || '');
    const startSec = resetSec - windowMin * 60;
    const dtMin = Math.round(clamp((nowSec - startSec) / 60, 0, windowMin + 15));
    const usedTenths = Math.round(clamp((1 - rem) * 100, 0, 100) * 10);
    out.push({
      accountKey,
      hint,
      plan,
      pool,
      poolLabel,
      kind,
      windowMin,
      startSec,
      resetSec,
      dtMin,
      usedTenths,
      observedAtSec: nowSec,
      source
    });
  }

  if (out.length === 0 && Array.isArray(snapshot.pools)) {
    for (const p of snapshot.pools) {
      if (!p || typeof p !== 'object') continue;
      const rem = Number(p.remainingFraction);
      if (!Number.isFinite(rem) || rem < 0 || rem > 1) continue;
      const resetSec = parseTimestampSec(p.resetTime);
      if (resetSec <= 1_500_000_000) continue;
      const remainingSec = resetSec - nowSec;
      const kind = remainingSec > 5.5 * 3600 ? '7d' : '5h';
      const windowMin = kind === '7d' ? 10080 : 300;
      const { pool, poolLabel } = normalizeAgyPool(p.name || '');
      const startSec = resetSec - windowMin * 60;
      const dtMin = Math.round(clamp((nowSec - startSec) / 60, 0, windowMin + 15));
      const usedTenths = Math.round(clamp((1 - rem) * 100, 0, 100) * 10);
      out.push({
        accountKey,
        hint,
        plan,
        pool,
        poolLabel,
        kind,
        windowMin,
        startSec,
        resetSec,
        dtMin,
        usedTenths,
        observedAtSec: nowSec,
        source
      });
    }
  }
  return out;
}

function parseDurationSec(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return 0;
  let total = 0;
  let matched = false;
  const re = /(\d+)\s*([dhms])/gi;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) continue;
    matched = true;
    const unit = m[2].toLowerCase();
    if (unit === 'd') total += n * 86400;
    else if (unit === 'h') total += n * 3600;
    else if (unit === 'm') total += n * 60;
    else if (unit === 's') total += n;
  }
  return matched ? total : 0;
}

function parseLog429File(filePath, fallbackEmail) {
  const base = path.basename(filePath);
  const fnMatch = CLI_LOG_FILE_RE.exec(base);
  if (!fnMatch) return [];
  const fileYear = Number(fnMatch[1]);
  const fileMonth = Number(fnMatch[2]);

  let text;
  try { text = fs.readFileSync(filePath, 'utf8'); } catch { return []; }
  if (!text.includes('429') && !text.includes('ResourceExhausted') && !text.includes('RESOURCE_EXHAUSTED')) {
    return [];
  }

  let currentAccountKey = '';
  let currentHint = '';
  let firstSeenAccountKey = '';
  let firstSeenHint = '';
  const pending = [];

  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes('applyAuthResult:') || line.includes('authenticated successfully as ')) {
      const am = AUTH_EMAIL_RE.exec(line);
      if (am) {
        const email = normalizeEmail(am[1]);
        const k = agyAccountKey(email);
        if (k) {
          currentAccountKey = k;
          currentHint = maskEmailHint(email);
          if (!firstSeenAccountKey) {
            firstSeenAccountKey = k;
            firstSeenHint = currentHint;
          }
        }
      }
      continue;
    }

    if (
      (line.includes('ResourceExhausted') || line.includes('RESOURCE_EXHAUSTED') || line.includes('HTTP 429') || line.includes('code 429'))
      && line.includes('Resets in ')
    ) {
      const rm = RESETS_IN_RE.exec(line);
      if (!rm) continue;
      const durSec = parseDurationSec(rm[1]);
      if (durSec <= 0 || durSec > FUTURE_MAX_SEC) continue;
      const tsMs = parseGlogTs(line, fileYear, fileMonth);
      if (!tsMs) continue;
      const logTsSec = Math.floor(tsMs / 1000);
      const resetSec = logTsSec + durSec;
      const kind = durSec > 5.5 * 3600 ? '7d' : '5h';
      const windowMin = kind === '7d' ? 10080 : 300;
      let pool = 'gemini';
      let poolLabel = 'Gemini';
      if (/third-party|claude|gpt/i.test(line)) {
        pool = 'claude_gpt';
        poolLabel = 'Claude / GPT';
      } else if (/argon/i.test(line)) {
        pool = 'gemini_argon';
        poolLabel = 'Gemini 4 Argon';
      }
      const startSec = resetSec - windowMin * 60;
      const dtMin = Math.round(clamp((logTsSec - startSec) / 60, 0, windowMin));
      pending.push({
        accountKey: currentAccountKey,
        hint: currentHint,
        pool,
        poolLabel,
        kind,
        windowMin,
        startSec,
        resetSec,
        dtMin,
        usedTenths: 1000,
        observedAtSec: logTsSec,
        source: 'log429'
      });
    }
  }

  const fbKey = agyAccountKey(fallbackEmail);
  const fbHint = maskEmailHint(fallbackEmail);
  const anchors = [];
  for (const item of pending) {
    const acctKey = item.accountKey || firstSeenAccountKey || fbKey;
    if (!AGY_KEY_RE.test(acctKey || '')) continue;
    anchors.push({
      ...item,
      accountKey: acctKey,
      hint: item.hint || (acctKey === firstSeenAccountKey ? firstSeenHint : fbHint)
    });
  }
  return anchors;
}

function loadAgyWindowState(stateDir, mem) {
  const stateFile = path.join(stateDir, 'quota-windows-state.json');
  const stamp = fileStamp(stateFile);
  if (mem.agyState && mem.agyStateStamp === stamp) {
    return { state: mem.agyState, stateFile };
  }
  let state = stamp ? readJsonSafe(stateFile, null) : null;
  if (
    !state
    || state.version !== AGY_STATE_VERSION
    || !state.accounts
    || !Array.isArray(state.windows)
    || !state.log429Cache
  ) {
    state = { version: AGY_STATE_VERSION, accounts: {}, windows: [], log429Cache: {} };
  }
  mem.agyState = state;
  mem.agyStateStamp = stamp;
  mem.legacyHintUpgradeDone = false;
  return { state, stateFile };
}

function mergeAgyAccountMeta(state, entry, nowSec) {
  if (!entry || !AGY_KEY_RE.test(entry.accountKey || '')) return false;
  const prevAcct = state.accounts[entry.accountKey];
  const nextHint = preferBetterHint(entry.hint || '', prevAcct?.hint || '');
  const cleanPlan = cleanLabel(entry.plan || '', '');
  const prevPlan = cleanLabel(prevAcct?.plan || '', '');
  const prevPlanSec = Number.isFinite(Number(prevAcct?.planSec)) && Number(prevAcct.planSec) > 0
    ? Math.floor(Number(prevAcct.planSec))
    : 0;
  const obsSec = Number.isFinite(Number(entry.observedAtSec)) && Number(entry.observedAtSec) > 0
    ? Math.floor(Number(entry.observedAtSec))
    : nowSec;
  let nextPlan = prevPlan;
  let nextPlanSec = prevPlanSec;
  if (cleanPlan) {
    const downgradingUltra = isSpecificUltraPlan(prevPlan) && isGenericUltraPlan(cleanPlan);
    const upgradingUltra = isGenericUltraPlan(prevPlan) && isSpecificUltraPlan(cleanPlan);
    if (!downgradingUltra && (!prevPlan || upgradingUltra || obsSec >= prevPlanSec)) {
      nextPlan = cleanPlan;
      nextPlanSec = Math.max(obsSec, prevPlanSec);
    }
  }
  const needsPlanSecBackfill = Boolean(nextPlan && !prevPlanSec && nextPlanSec > 0);
  if (prevAcct && prevAcct.hint === nextHint && prevAcct.plan === nextPlan && !needsPlanSecBackfill) {
    return false;
  }
  state.accounts[entry.accountKey] = {
    provider: 'antigravity',
    hint: nextHint,
    plan: nextPlan,
    planSec: nextPlanSec,
    lastSeenSec: Math.max(prevAcct?.lastSeenSec || 0, obsSec)
  };
  return true;
}

function mergeAgyObservationIntoState(state, obs, nowSec, cutoffSec) {
  if (!obs || !AGY_KEY_RE.test(obs.accountKey || '')) return false;
  if (obs.resetSec < cutoffSec || obs.resetSec > nowSec + FUTURE_MAX_SEC) return false;

  let dirty = mergeAgyAccountMeta(state, obs, nowSec);
  const nextPlan = state.accounts[obs.accountKey]?.plan || '';

  const tol = jitterToleranceForKind(obs.kind);
  let target = null;
  for (let i = 0; i < state.windows.length; i += 1) {
    const w = state.windows[i];
    if (
      w.accountKey === obs.accountKey
      && w.pool === obs.pool
      && w.kind === obs.kind
      && Math.abs(w.resetSec - obs.resetSec) <= tol
    ) {
      target = w;
      break;
    }
  }

  if (!target) {
    const startSec = obs.resetSec - obs.windowMin * 60;
    const dtMin = Math.round(clamp(obs.dtMin, 0, obs.windowMin + 15));
    const usedTenths = Math.round(clamp(obs.usedTenths, 0, 1000));
    state.windows.push({
      provider: 'antigravity',
      accountKey: obs.accountKey,
      pool: obs.pool,
      poolLabel: obs.poolLabel,
      kind: obs.kind,
      windowMin: obs.windowMin,
      startSec,
      resetSec: obs.resetSec,
      plan: obs.plan || nextPlan || '',
      source: obs.source,
      observedAtSec: obs.observedAtSec || nowSec,
      pts: [[dtMin, usedTenths]],
      pendingFlatDtMin: null
    });
    return true;
  }

  const shiftMin = Math.round((obs.startSec - target.startSec) / 60);
  const dtMin = Math.round(clamp(obs.dtMin + shiftMin, 0, target.windowMin + 15));
  const usedTenths = Math.round(clamp(obs.usedTenths, 0, 1000));
  const incomingPrio = SOURCE_PRIORITY[obs.source] || 0;
  const existingPrio = SOURCE_PRIORITY[target.source] || 0;

  if (incomingPrio > existingPrio) {
    target.source = obs.source;
    dirty = true;
  }
  if (obs.plan) {
    const downgradingUltra = isSpecificUltraPlan(target.plan) && isGenericUltraPlan(obs.plan);
    const upgradingUltra = isGenericUltraPlan(target.plan) && isSpecificUltraPlan(obs.plan);
    if (!target.plan || upgradingUltra || (!downgradingUltra && obs.plan !== target.plan && incomingPrio >= existingPrio)) {
      target.plan = obs.plan;
      dirty = true;
    }
  }
  if (obs.poolLabel && target.poolLabel !== obs.poolLabel && incomingPrio >= existingPrio) {
    target.poolLabel = obs.poolLabel;
    dirty = true;
  }

  const lastPt = target.pts.length > 0 ? target.pts[target.pts.length - 1] : null;
  if (lastPt && dtMin >= lastPt[0] && usedTenths <= lastPt[1]) {
    if (dtMin > lastPt[0] && (target.pendingFlatDtMin === null || dtMin > target.pendingFlatDtMin)) {
      target.pendingFlatDtMin = dtMin;
      dirty = true;
    }
    return dirty;
  }

  const nextPts = target.pts.slice();
  if (lastPt && typeof target.pendingFlatDtMin === 'number' && target.pendingFlatDtMin > lastPt[0] && target.pendingFlatDtMin < dtMin) {
    nextPts.push([target.pendingFlatDtMin, lastPt[1]]);
    target.pendingFlatDtMin = null;
  }
  nextPts.push([dtMin, usedTenths]);
  const normalized = normalizePoints(nextPts, target.windowMin, maxPtsForKind(target.kind));
  if (JSON.stringify(normalized) !== JSON.stringify(target.pts)) {
    target.pts = normalized;
    target.observedAtSec = Math.max(target.observedAtSec || 0, obs.observedAtSec || nowSec);
    dirty = true;
  } else if (obs.observedAtSec > (target.observedAtSec || 0) && incomingPrio > existingPrio) {
    target.observedAtSec = obs.observedAtSec;
    dirty = true;
  }
  return dirty;
}

function statIdeStateMtimeMs(filePath, agy) {
  if (typeof agy?.sourceStatWithWal === 'function') {
    const info = agy.sourceStatWithWal('ide', filePath);
    if (info && Number.isFinite(info.mtimeMs)) return info.mtimeMs;
  }
  let mtimeMs = -1;
  try {
    mtimeMs = fs.statSync(filePath).mtimeMs;
  } catch {
    return -1;
  }
  if (!String(filePath).toLowerCase().endsWith('.json')) {
    try {
      const walStat = fs.statSync(`${filePath}-wal`);
      if (walStat.size > 0 && walStat.mtimeMs > mtimeMs) mtimeMs = walStat.mtimeMs;
    } catch {}
  }
  return mtimeMs;
}

function resolveIdeFallbackEmail(sources) {
  const ideStates = Array.isArray(sources?.ideStates) ? sources.ideStates : [];
  if (ideStates.length === 0) return '';
  const agy = getAgyAccountsMod();
  if (typeof agy?.readIdeStateEmail !== 'function') return '';
  const ranked = [];
  for (let i = 0; i < ideStates.length; i += 1) {
    const filePath = ideStates[i];
    const mtimeMs = statIdeStateMtimeMs(filePath, agy);
    if (mtimeMs < 0) continue;
    ranked.push({
      filePath,
      mtimeMs,
      isJson: String(filePath).toLowerCase().endsWith('.json') ? 1 : 0
    });
  }
  if (ranked.length > 1) {
    ranked.sort((a, b) => (b.mtimeMs - a.mtimeMs) || (b.isJson - a.isJson));
  }
  for (let i = 0; i < ranked.length; i += 1) {
    const email = normalizeEmail(agy.readIdeStateEmail(ranked[i].filePath));
    if (email) return email;
  }
  return '';
}

function shouldBypassProxy(hostname, port, noProxyRaw) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (!noProxyRaw) return false;
  for (const part of String(noProxyRaw).split(',')) {
    const raw = part.trim().toLowerCase();
    if (!raw) continue;
    if (raw === '*') return true;
    const colon = raw.lastIndexOf(':');
    let pat = raw;
    let patPort = '';
    if (colon > 0 && !raw.includes(']') && raw.indexOf(':') === colon) {
      pat = raw.slice(0, colon);
      patPort = raw.slice(colon + 1);
    }
    if (patPort && String(port || '') !== patPort) continue;
    const clean = pat.replace(/^\.+/, '').replace(/^\[|\]$/g, '');
    if (clean && (host === clean || host.endsWith('.' + clean))) return true;
  }
  return false;
}

function parseHttpProxyUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/;+$/, '');
  if (!trimmed || /[\r\n\s$`]/.test(trimmed)) return null;
  try {
    const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    const p = new URL(normalized);
    return p.protocol === 'http:' && p.hostname ? p : null;
  } catch { return null; }
}

function resolveProxyUrl(targetUrl, env = process.env) {
  let target;
  try { target = new URL(targetUrl); } catch { return null; }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  const port = target.port || (target.protocol === 'https:' ? '443' : '80');
  if (shouldBypassProxy(target.hostname, port, env?.NO_PROXY || env?.no_proxy || '')) return null;
  const raw = target.protocol === 'https:'
    ? (env?.HTTPS_PROXY || env?.https_proxy || env?.HTTP_PROXY || env?.http_proxy || '')
    : (env?.HTTP_PROXY || env?.http_proxy || '');
  return parseHttpProxyUrl(raw);
}

function parseWinProxyServer(raw) {
  const s = String(raw || '').trim();
  if (!s) return [];
  if (!s.includes('=')) {
    const p = parseHttpProxyUrl(s);
    return p ? [p] : [];
  }
  let httpsUrl = null, httpUrl = null;
  for (const seg of s.split(';')) {
    const idx = seg.indexOf('=');
    if (idx <= 0) continue;
    const k = seg.slice(0, idx).trim().toLowerCase();
    const v = seg.slice(idx + 1).trim();
    if (k === 'https') httpsUrl = parseHttpProxyUrl(v) || httpsUrl;
    else if (k === 'http') httpUrl = parseHttpProxyUrl(v) || httpUrl;
  }
  return [httpsUrl, httpUrl].filter(Boolean);
}

function parseMacScutilProxy(text) {
  const kv = Object.create(null);
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*:\s*(.+?)\s*$/);
    if (m) kv[m[1]] = m[2];
  }
  const out = [];
  for (const [en, hk, pk] of [['HTTPSEnable', 'HTTPSProxy', 'HTTPSPort'], ['HTTPEnable', 'HTTPProxy', 'HTTPPort']]) {
    if (kv[en] !== '1' || !kv[hk]) continue;
    const host = kv[hk].includes(':') && !kv[hk].startsWith('[') ? `[${kv[hk]}]` : kv[hk];
    const port = /^\d+$/.test(kv[pk] || '') ? `:${kv[pk]}` : '';
    const p = parseHttpProxyUrl(`http://${host}${port}`);
    if (p) out.push(p);
  }
  return out;
}

function expandShellVars(val, vars, env) {
  return String(val || '').replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::?-([^}]*))?\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, k1, def, k2) => {
    const k = k1 || k2;
    const v = Object.hasOwn(vars, k) ? vars[k] : (env && Object.hasOwn(env, k) ? env[k] : undefined);
    if (v !== undefined && v !== '') return String(v);
    return def !== undefined ? def : m;
  });
}

function extractShellProxyUrls(text, env, vars = Object.create(null)) {
  let httpsUrl = null, httpUrl = null;
  const assignRe = /(?:^|[\s;&"'({])(?:(?:export|local|declare|typeset|readonly)\s+)*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^#\s;"')}]+))/g;
  const fishRe = /^set\s+(?:-[a-zA-Z]+\s+)*([A-Za-z_][A-Za-z0-9_]*)\s+(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^#\s;]+))/;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const stripped = line.replace(/\s+#.*$/, '');
    const fm = stripped.match(fishRe);
    if (fm) {
      const k = fm[1];
      const rawV = fm[2] ?? fm[3] ?? fm[4] ?? '';
      const expV = fm[3] !== undefined ? rawV : expandShellVars(rawV, vars, env);
      const kl = k.toLowerCase();
      if (kl === 'https_proxy' || kl === 'http_proxy') {
        const fp = parseHttpProxyUrl(expV);
        if (fp) { if (kl === 'https_proxy') httpsUrl = fp; else httpUrl = fp; }
      } else if (expV && !/[\r\n$`]/.test(expV) && expV.length <= 128) {
        vars[k] = expV;
      }
      continue;
    }
    assignRe.lastIndex = 0;
    let m;
    while ((m = assignRe.exec(stripped)) !== null) {
      const k = m[1];
      const rawV = m[2] ?? m[3] ?? m[4] ?? '';
      const expV = m[3] !== undefined ? rawV : expandShellVars(rawV, vars, env);
      const kl = k.toLowerCase();
      if (kl === 'https_proxy' || kl === 'http_proxy') {
        const p = parseHttpProxyUrl(expV);
        if (p) { if (kl === 'https_proxy') httpsUrl = p; else httpUrl = p; }
      } else if (expV && !/[\r\n$`]/.test(expV) && expV.length <= 128) {
        vars[k] = expV;
      }
    }
  }
  return [httpsUrl, httpUrl].filter(Boolean);
}

function extractSourcedHomeFiles(text, homeDir) {
  const homeAbs = path.resolve(homeDir);
  const out = [];
  const seen = new Set();
  const re = /^(?:source|\.)\s+(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s#;]+))/;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(re);
    if (!m) continue;
    let p = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!p) continue;
    if (p.startsWith('~/')) p = path.join(homeAbs, p.slice(2));
    else if (p.startsWith('$HOME/')) p = path.join(homeAbs, p.slice(6));
    else if (p.startsWith('${HOME}/')) p = path.join(homeAbs, p.slice(8));
    else continue;
    if (/[$`]/.test(p)) continue;
    const resolved = path.resolve(p);
    if (resolved.startsWith(homeAbs + path.sep) && !seen.has(resolved)) {
      seen.add(resolved);
      out.push(resolved);
      if (out.length >= 4) break;
    }
  }
  return out;
}

function extractClashYamlProxy(text) {
  let mixed = '', httpPort = '';
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const m = rawLine.match(/^(verge_mixed_port|mixed-port|port)\s*:\s*['"]?(\d{2,5})['"]?(?:\s|$|#)/);
    if (!m) continue;
    const n = Number(m[2]);
    if (!Number.isInteger(n) || n < 1 || n > 65535) continue;
    if (m[1] === 'port') httpPort = String(n);
    else mixed = String(n);
  }
  const chosen = mixed || httpPort;
  return chosen ? parseHttpProxyUrl(`http://127.0.0.1:${chosen}`) : null;
}

function discoverAutoProxyUrls(options = {}) {
  const env = options.env || process.env;
  if (String(env?.TOKEN_MONITOR_AUTO_PROXY ?? '1') === '0') return [];
  const platform = options.platform || process.platform;
  const homeDir = options.homeDir || os.homedir();
  const execFileSyncFn = options.execFileSyncFn || childProcess.execFileSync;
  const readFileSyncFn = options.readFileSyncFn || fs.readFileSync;
  const readdirSyncFn = options.readdirSyncFn || fs.readdirSync;
  const statSyncFn = options.statSyncFn || fs.statSync;
  const out = [];
  const seen = new Set();
  const add = (p) => {
    if (!p || seen.has(p.href) || out.length >= 4) return;
    seen.add(p.href);
    out.push(p);
  };

  if (platform === 'win32') {
    try {
      const raw = execFileSyncFn('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 2000, windowsHide: true });
      const en = raw.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/i);
      const srv = raw.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
      if (en && parseInt(en[1], 16) !== 0 && srv) {
        for (const p of parseWinProxyServer(srv[1])) add(p);
      }
    } catch {}
    return out;
  }

  if (platform === 'darwin') {
    try {
      const raw = execFileSyncFn('scutil', ['--proxy'], { encoding: 'utf8', timeout: 2000 });
      for (const p of parseMacScutilProxy(raw)) add(p);
    } catch {}
    return out;
  }

  const readSmall = (fp) => {
    try {
      const st = statSyncFn(fp);
      if (!st || !st.isFile() || st.size <= 0 || st.size > 262144) return '';
      return String(readFileSyncFn(fp, 'utf8'));
    } catch { return ''; }
  };
  try {
    const envDir = path.join(homeDir, '.config', 'environment.d');
    const files = readdirSyncFn(envDir).filter((f) => f.endsWith('.conf')).sort().reverse();
    for (const f of files) {
      for (const p of extractShellProxyUrls(readSmall(path.join(envDir, f)), env)) add(p);
    }
  } catch {}
  const shellRc = /zsh/i.test(String(env?.SHELL || ''))
    ? ['.zshrc', '.zsh_aliases', '.bashrc', '.bash_aliases', '.zprofile', '.bash_profile', '.profile', '.pam_environment', '.config/fish/config.fish']
    : ['.bashrc', '.bash_aliases', '.zshrc', '.zsh_aliases', '.bash_profile', '.zprofile', '.profile', '.pam_environment', '.config/fish/config.fish'];
  for (const name of shellRc) {
    const txt = readSmall(path.join(homeDir, name));
    if (!txt) continue;
    const vars = Object.create(null);
    for (const p of extractShellProxyUrls(txt, env, vars)) add(p);
    for (const srcFile of extractSourcedHomeFiles(txt, homeDir)) {
      const srcTxt = readSmall(srcFile);
      if (srcTxt) for (const p of extractShellProxyUrls(srcTxt, env, vars)) add(p);
    }
  }
  const clashFiles = [
    '.config/mihomo/config.yaml', '.config/mihomo/config.yml',
    '.config/clash/config.yaml', '.config/clash/config.yml',
    '.config/clash-verge/clash-verge.yaml',
    '.local/share/io.github.clash-verge-rev.clash-verge-rev/clash-verge.yaml',
    'clash/config.yaml', 'mihomo/config.yaml'
  ];
  for (const rel of clashFiles) {
    const txt = readSmall(path.join(homeDir, rel));
    if (txt) add(extractClashYamlProxy(txt));
  }
  if (options.includeSystemEtc !== false) {
    for (const p of extractShellProxyUrls(readSmall('/etc/environment'), env)) add(p);
  }
  if (out.length === 0 && env?.DBUS_SESSION_BUS_ADDRESS) {
    try {
      const mode = String(execFileSyncFn('gsettings', ['get', 'org.gnome.system.proxy', 'mode'], { encoding: 'utf8', timeout: 1500 })).trim().replace(/^'|'$/g, '');
      if (mode === 'manual') {
        for (const sec of ['https', 'http']) {
          try {
            const h = String(execFileSyncFn('gsettings', ['get', `org.gnome.system.proxy.${sec}`, 'host'], { encoding: 'utf8', timeout: 1000 })).trim().replace(/^'|'$/g, '');
            const pt = String(execFileSyncFn('gsettings', ['get', `org.gnome.system.proxy.${sec}`, 'port'], { encoding: 'utf8', timeout: 1000 })).trim();
            if (h && /^\d+$/.test(pt) && Number(pt) > 0) add(parseHttpProxyUrl(`http://${h.includes(':') && !h.startsWith('[') ? `[${h}]` : h}:${pt}`));
          } catch {}
        }
      }
    } catch {}
  }
  return out;
}

function normalizeFetchHeaders(hdrs) {
  const out = Object.create(null);
  if (!hdrs) return out;
  if (typeof hdrs.forEach === 'function') {
    hdrs.forEach((v, k) => { out[String(k).toLowerCase()] = String(v); });
  } else if (Array.isArray(hdrs)) {
    for (const pair of hdrs) if (Array.isArray(pair) && pair.length >= 2) out[String(pair[0]).toLowerCase()] = String(pair[1]);
  } else if (typeof hdrs === 'object') {
    for (const [k, v] of Object.entries(hdrs)) if (v !== undefined) out[k.toLowerCase()] = String(v);
  }
  return out;
}

function fetchViaHttpProxy(targetUrl, init = {}, proxyUrl) {
  const target = new URL(targetUrl);
  const method = String(init?.method || 'GET').toUpperCase();
  const signal = init?.signal;
  if (signal?.aborted) return Promise.reject(signal.reason || new Error('The operation was aborted'));
  const headers = normalizeFetchHeaders(init?.headers);
  if (!headers['accept-encoding']) headers['accept-encoding'] = 'identity';
  let bodyBuf = null;
  if (init?.body !== undefined && init?.body !== null) {
    if (Buffer.isBuffer(init.body)) bodyBuf = init.body;
    else if (init.body instanceof Uint8Array) bodyBuf = Buffer.from(init.body);
    else bodyBuf = Buffer.from(String(init.body), 'utf8');
    if (!headers['content-length']) headers['content-length'] = String(bodyBuf.length);
  }
  const decodeCred = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  const proxyAuth = (proxyUrl.username || proxyUrl.password)
    ? 'Basic ' + Buffer.from(`${decodeCred(proxyUrl.username)}:${decodeCred(proxyUrl.password)}`).toString('base64')
    : '';
  const proxyHost = proxyUrl.hostname.replace(/^\[|\]$/g, '');
  const proxyPort = Number(proxyUrl.port) || 80;

  return new Promise((resolve, reject) => {
    let settled = false;
    let outerReq = null;
    let innerReq = null;
    let tlsSock = null;
    let tunnelSock = null;
    const cleanup = () => { if (signal) signal.removeEventListener('abort', onAbort); };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      try { innerReq?.destroy(); } catch {}
      try { outerReq?.destroy(); } catch {}
      try { tlsSock?.destroy(); } catch {}
      try { tunnelSock?.destroy(); } catch {}
      reject(err);
    };
    const onAbort = () => fail(signal.reason || Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }));
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    const onResponse = (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('aborted', () => fail(new Error('Proxy response aborted')));
      res.on('error', fail);
      res.on('end', () => {
        if (settled) return;
        settled = true;
        cleanup();
        let buf = Buffer.concat(chunks);
        const enc = String(res.headers['content-encoding'] || '').trim().toLowerCase();
        const decompressed = enc === 'gzip' || enc === 'x-gzip' || enc === 'deflate' || enc === 'br';
        try {
          if (buf.length > 0 && (enc === 'gzip' || enc === 'x-gzip')) buf = zlib.gunzipSync(buf);
          else if (buf.length > 0 && enc === 'deflate') buf = zlib.inflateSync(buf);
          else if (buf.length > 0 && enc === 'br') buf = zlib.brotliDecompressSync(buf);
          const resHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            const kl = k.toLowerCase();
            if (v === undefined || (decompressed && (kl === 'content-encoding' || kl === 'content-length'))) continue;
            if (Array.isArray(v)) { for (const item of v) resHeaders.append(k, item); }
            else resHeaders.set(k, String(v));
          }
          const status = res.statusCode || 502;
          resolve(new Response(status === 204 || status === 205 || status === 304 ? null : buf, { status, statusText: res.statusMessage || '', headers: resHeaders }));
        } catch (err) { reject(err); }
      });
    };

    if (target.protocol === 'https:') {
      const targetPort = Number(target.port) || 443;
      const targetHost = target.hostname.replace(/^\[|\]$/g, '');
      const authority = `${target.hostname}:${targetPort}`;
      const connectHeaders = { host: authority };
      if (proxyAuth) connectHeaders['proxy-authorization'] = proxyAuth;
      outerReq = http.request({ host: proxyHost, port: proxyPort, method: 'CONNECT', path: authority, headers: connectHeaders, agent: false });
      outerReq.on('error', fail);
      outerReq.on('connect', (proxyRes, socket, head) => {
        if (settled) { try { socket.destroy(); } catch {} return; }
        tunnelSock = socket;
        socket.on('error', fail);
        if (proxyRes.statusCode !== 200) return fail(new Error(`Proxy CONNECT failed: HTTP ${proxyRes.statusCode}`));
        if (head && head.length) socket.unshift(head);
        const tlsOpts = { socket };
        if (!net.isIP(targetHost)) tlsOpts.servername = targetHost;
        innerReq = https.request({
          host: targetHost,
          port: targetPort,
          path: target.pathname + target.search,
          method,
          headers: { host: target.host, ...headers },
          createConnection: () => {
            tlsSock = tls.connect(tlsOpts);
            return tlsSock;
          }
        }, onResponse);
        innerReq.on('error', fail);
        if (bodyBuf) innerReq.end(bodyBuf);
        else innerReq.end();
      });
      outerReq.end();
    } else {
      const reqHeaders = { host: target.host, ...headers };
      if (proxyAuth) reqHeaders['proxy-authorization'] = proxyAuth;
      outerReq = http.request({ host: proxyHost, port: proxyPort, method, path: target.toString(), headers: reqHeaders, agent: false }, onResponse);
      outerReq.on('error', fail);
      if (bodyBuf) outerReq.end(bodyBuf);
      else outerReq.end();
    }
  });
}

function createProxyAwareFetch(env = process.env, baseFetch = globalThis.fetch) {
  return (url, init) => {
    const targetUrl = typeof url === 'string' ? url : String(url?.url || url);
    const proxyUrl = resolveProxyUrl(targetUrl, env);
    if (proxyUrl) return fetchViaHttpProxy(targetUrl, init, proxyUrl);
    return baseFetch(url, init);
  };
}

function createResilientProxyFetch(env = process.env, baseFetch = globalThis.fetch, opts = {}) {
  const platform = opts.platform || process.platform;
  const homeDir = opts.homeDir || os.homedir();
  const autoEnabled = String(env?.TOKEN_MONITOR_AUTO_PROXY ?? '1') !== '0';
  const attemptMs = opts.attemptTimeoutMs ?? ROUTE_ATTEMPT_TIMEOUT_MS;
  const proxyAttemptMs = opts.proxyAttemptTimeoutMs ?? (opts.attemptTimeoutMs ?? PROXY_ATTEMPT_TIMEOUT_MS);
  const cache = opts.routeCache instanceof Map ? opts.routeCache : proxyRouteCache;
  const proxyFetchFn = opts.proxyFetchFn || fetchViaHttpProxy;
  const discoverFn = opts.discoverFn || (() => discoverAutoProxyUrls({ platform, homeDir, env }));
  const noProxy = env?.NO_PROXY || env?.no_proxy || '';
  const envSig = [env?.HTTPS_PROXY, env?.https_proxy, env?.HTTP_PROXY, env?.http_proxy, noProxy].map((v) => String(v || '')).join('|');
  const cacheKey = `${platform}|${homeDir}|${autoEnabled ? 1 : 0}|${envSig}`;

  return async (url, init) => {
    const targetUrl = typeof url === 'string' ? url : String(url?.url || url);
    if (init?.signal?.aborted) throw (init.signal.reason || new Error('The operation was aborted'));
    let target;
    try { target = new URL(targetUrl); } catch { return baseFetch(url, init); }
    const port = target.port || (target.protocol === 'https:' ? '443' : '80');
    if (shouldBypassProxy(target.hostname, port, noProxy)) return baseFetch(url, init);

    const runRoute = async (route, timeoutMs) => {
      if (!timeoutMs) return route.proxyUrl ? proxyFetchFn(targetUrl, init, route.proxyUrl) : baseFetch(url, init);
      const ac = new AbortController();
      const onOuter = () => ac.abort(init.signal.reason || new Error('The operation was aborted'));
      if (init?.signal) {
        if (init.signal.aborted) onOuter();
        else init.signal.addEventListener('abort', onOuter, { once: true });
      }
      const timer = setTimeout(() => ac.abort(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })), timeoutMs);
      try {
        const nextInit = { ...init, signal: ac.signal };
        return await (route.proxyUrl ? proxyFetchFn(targetUrl, nextInit, route.proxyUrl) : baseFetch(url, nextInit));
      } finally {
        clearTimeout(timer);
        if (init?.signal) init.signal.removeEventListener('abort', onOuter);
      }
    };

    const tried = new Set();
    let lastErr = null;
    const cached = cache.get(cacheKey);
    if (cached) {
      tried.add(cached.key);
      try {
        return await runRoute(cached, cached.kind === 'direct' ? attemptMs : proxyAttemptMs);
      } catch (err) {
        if (init?.signal?.aborted) throw err;
        lastErr = err;
        if (cache.get(cacheKey)?.key === cached.key) cache.delete(cacheKey);
      }
    }

    const tryCandidate = async (route, timeoutMs) => {
      if (tried.has(route.key)) return null;
      tried.add(route.key);
      try {
        const res = await runRoute(route, timeoutMs);
        cache.set(cacheKey, route);
        return res;
      } catch (err) {
        if (init?.signal?.aborted) throw err;
        lastErr = err;
        return null;
      }
    };

    const envProxy = resolveProxyUrl(targetUrl, env);
    if (envProxy) {
      const r = await tryCandidate({ kind: 'env', key: `proxy:${envProxy.href}`, proxyUrl: envProxy }, proxyAttemptMs);
      if (r) return r;
    }

    const rDirect = await tryCandidate({ kind: 'direct', key: 'direct', proxyUrl: null }, autoEnabled ? attemptMs : 0);
    if (rDirect) return rDirect;

    if (autoEnabled && !init?.signal?.aborted) {
      const autoList = (discoverFn() || []).filter((p) => p && !tried.has(`proxy:${p.href}`));
      for (let i = 0; i < autoList.length; i += 1) {
        const p = autoList[i];
        const isLast = i === autoList.length - 1;
        const rAuto = await tryCandidate({ kind: 'auto', key: `proxy:${p.href}`, proxyUrl: p }, isLast ? 0 : proxyAttemptMs);
        if (rAuto) return rAuto;
      }
    }

    throw lastErr || new Error('All quota probe routes failed');
  };
}

function createPosixUidSpawn(uid, spawnFn = childProcess.spawn) {
  const uidStr = String(uid);
  return (cmd, args, opts) => {
    const nextArgs = (cmd === 'ps' && Array.isArray(args) && args[0] === '-ax')
      ? ['-x', '-U', uidStr, ...args.slice(1)]
      : args;
    return spawnFn(cmd, nextArgs, opts);
  };
}

async function probeAgyLiveSnapshots(sources, options = {}) {
  const env = options.env || process.env;
  const homeDir = options.homeDir || os.homedir();
  const platform = options.platform || process.platform;
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const fetchFn = options.fetchFn || createResilientProxyFetch(env, options.baseFetch || globalThis.fetch, { platform, homeDir });

  const { oauthMod, probeMod, cliQuotaMod } = loadTokenMonitorAgyHelpers(options);
  const readings = [];
  const rawPlans = [];
  const tasks = [];
  const taskMeta = [];

  if (oauthMod && typeof oauthMod.fetchRemoteSnapshot === 'function' && sources.cliOauthFiles.length > 0) {
    const byEmail = new Map();
    const anonymousEntries = [];
    for (const fp of sources.cliOauthFiles) {
      const entry = readOauthTokenEntry(fp);
      if (!entry) continue;
      if (entry.email) {
        const existing = byEmail.get(entry.email);
        if (!existing || entry.mtimeMs > existing.mtimeMs) byEmail.set(entry.email, entry);
      } else {
        anonymousEntries.push(entry);
      }
    }
    const client = typeof oauthMod._officialOAuthClient === 'function'
      ? oauthMod._officialOAuthClient()
      : (typeof oauthMod.discoverOAuthClient === 'function' ? oauthMod.discoverOAuthClient({ env }) : null);

    if (client) {
      const oauthEntries = [...byEmail.values(), ...anonymousEntries];
      for (const entry of oauthEntries) {
        taskMeta.push({ tier: 'oauth', accountKey: agyAccountKey(entry.email) || 'unknown' });
        tasks.push((async () => {
          const timeoutMs = options.oauthTimeoutMs ?? OAUTH_TIMEOUT_MS;
          const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
          let email = entry.email;
          const credential = {
            accessToken: entry.accessToken,
            refreshToken: entry.refreshToken,
            expiresAt: entry.expiresAt,
            idToken: entry.idToken,
            clientId: client.clientId,
            clientSecret: client.clientSecret,
            projectId: entry.projectId
          };
          let capturedTierId = '';
          let capturedPlanInfo = null;
          const spyFetch = typeof fetchFn === 'function'
            ? async (url, init) => {
                const res = await fetchFn(url, init);
                if (typeof url === 'string' && url.includes(':loadCodeAssist') && res && res.ok && typeof res.clone === 'function') {
                  try {
                    const body = await res.clone().json();
                    const tid = String(body?.paidTier?.id || body?.currentTier?.id || '').trim();
                    if (tid) capturedTierId = tid;
                    if (body?.planInfo && typeof body.planInfo === 'object') capturedPlanInfo = body.planInfo;
                  } catch {}
                }
                return res;
              }
            : fetchFn;
          const snap = await oauthMod.fetchRemoteSnapshot(
            { accountEmail: email, credential },
            {
              fetch: spyFetch,
              signal,
              quotaSummaryWindows: probeMod?._quotaSummaryWindows,
              collapsePools: typeof probeMod?._collapsePools === 'function' ? probeMod._collapsePools : ((models) => models || []),
              onCredentialRenewed: () => {} // Strictly in-memory; NEVER mutate token files on disk
            }
          );
          if (!email && snap && !snap.accountEmail && typeof oauthMod.fetchGoogleIdentity === 'function') {
            try {
              const id = await oauthMod.fetchGoogleIdentity(credential, { fetch: fetchFn, signal });
              email = normalizeEmail(id?.email || '');
            } catch {}
          }
          const refinedPlan = snap ? refineAgyPlanFromTier(capturedTierId, snap.accountPlan, capturedPlanInfo) : '';
          const finalSnap = snap ? { ...snap, accountEmail: snap.accountEmail || email, accountPlan: refinedPlan || snap.accountPlan } : null;
          return {
            tier: 'oauth',
            items: extractAgyWindowsFromSnapshot(finalSnap, 'oauth', nowSec),
            accountPlan: extractAgyAccountPlan(finalSnap, 'oauth', nowSec)
          };
        })());
      }
    }
  }

  if (
    probeMod
    && typeof probeMod.probe === 'function'
    && (options.probeMod || hasLocalAgyArtifacts(sources, homeDir))
  ) {
    taskMeta.push({ tier: 'rpc', accountKey: 'local' });
    tasks.push((async () => {
      let capturedRpcTierId = '';
      let capturedRpcPlanInfo = null;
      const probeOpts = {
        probeTimeoutMs: options.rpcTimeoutMs ?? RPC_TIMEOUT_MS,
        homeDir,
        env,
        platform
      };
      if (typeof options.probeSpawn === 'function') {
        probeOpts.spawn = options.probeSpawn;
      } else if (platform !== 'win32' && typeof process.getuid === 'function') {
        probeOpts.spawn = createPosixUidSpawn(process.getuid());
      }
      if (typeof probeMod.callLs === 'function') {
        const origCallLs = probeMod.callLs;
        probeOpts.callLs = async (callArgs) => {
          const res = await origCallLs(callArgs);
          if (callArgs?.method === 'GetUserStatus' && res && typeof res === 'object') {
            const tid = String(res?.userStatus?.userTier?.id || '').trim();
            if (tid) capturedRpcTierId = tid;
            const pInfo = res?.userStatus?.planStatus?.planInfo;
            if (pInfo && typeof pInfo === 'object') capturedRpcPlanInfo = pInfo;
          }
          return res;
        };
      }
      const snap = await probeMod.probe(probeOpts);
      if (!snap) return { tier: 'rpc', items: [], accountPlan: null };
      const rpcEmail = normalizeEmail(snap.accountEmail || '');
      if (rpcEmail) {
        try {
          const agy = getAgyAccountsMod();
          if (typeof agy?.recordObservedIdeAccount === 'function') {
            agy.recordObservedIdeAccount({
              email: rpcEmail,
              stateDir: options.stateDir,
              env,
              source: 'rpc',
              nowMs: options.nowMs ?? Date.now(),
              persist: options.persist
            });
          }
        } catch {}
      }
      const accountEmail = rpcEmail || resolveIdeFallbackEmail(sources);
      const refinedRpcPlan = refineAgyPlanFromTier(capturedRpcTierId, snap.accountPlan, capturedRpcPlanInfo);
      const rpcSnap = { ...snap, accountEmail, accountPlan: refinedRpcPlan || snap.accountPlan };
      return {
        tier: 'rpc',
        items: extractAgyWindowsFromSnapshot(rpcSnap, 'rpc', nowSec),
        accountPlan: extractAgyAccountPlan(rpcSnap, 'rpc', nowSec)
      };
    })());
  }

  const settled = await Promise.allSettled(tasks);
  const warnFn = typeof options.warn === 'function' ? options.warn : (options.quiet ? null : console.warn);
  const hasProxyEnv = Boolean(env?.HTTPS_PROXY || env?.https_proxy || env?.HTTP_PROXY || env?.http_proxy);
  const failures = [];
  for (let i = 0; i < settled.length; i += 1) {
    const res = settled[i];
    if (res.status === 'fulfilled' && res.value) {
      if (Array.isArray(res.value.items)) readings.push(...res.value.items);
      if (res.value.accountPlan) rawPlans.push(res.value.accountPlan);
    } else if (res.status === 'rejected') {
      failures.push({ err: res.reason, meta: taskMeta[i] || { tier: 'probe', accountKey: 'unknown' } });
    }
  }
  if (warnFn) {
    for (const { err, meta } of failures) {
      if (err?.status === 'notConfigured') continue;
      const msg = String(err?.cause?.code || err?.message || err || 'unknown error').slice(0, 160);
      if (meta.tier === 'rpc' && /missing --csrf_token/i.test(msg) && readings.length > 0) continue;
      const hint = meta.tier === 'oauth' && !hasProxyEnv && /timeout|abort|ECONN|ENOTFOUND|ETIMEDOUT|fetch failed/i.test(msg)
        ? ' (hint: set HTTPS_PROXY in .env if behind a proxy)'
        : '';
      try { warnFn(`[quota-windows] agy ${meta.tier} probe failed (${meta.accountKey}): ${msg}${hint}`); } catch {}
    }
  }

  if (
    String(env.TOKEN_MONITOR_QUOTA_CLI_FALLBACK || '0') === '1'
    && cliQuotaMod
    && typeof cliQuotaMod.readAntigravityCliQuota === 'function'
    && (sources.ideStates.length > 0 || sources.cliOauthFiles.length > 0)
  ) {
    let desktopEmail = resolveIdeFallbackEmail(sources);
    if (!desktopEmail && sources.cliOauthFiles.length > 0) {
      for (const fp of sources.cliOauthFiles) {
        const entry = readOauthTokenEntry(fp);
        if (entry?.email) { desktopEmail = entry.email; break; }
      }
    }
    const desktopKey = agyAccountKey(desktopEmail);
    const alreadyCovered = desktopKey && (
      readings.some((r) => r.accountKey === desktopKey)
      || rawPlans.some((p) => p.accountKey === desktopKey)
    );
    if (desktopKey && !alreadyCovered) {
      try {
        const signal = typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(options.cliTimeoutMs ?? CLI_TIMEOUT_MS)
          : undefined;
        const cliSnap = await cliQuotaMod.readAntigravityCliQuota({ env, signal });
        if (cliSnap) {
          const fullCliSnap = { ...cliSnap, accountEmail: desktopEmail };
          readings.push(...extractAgyWindowsFromSnapshot(fullCliSnap, 'cli', nowSec));
          const cliPlan = extractAgyAccountPlan(fullCliSnap, 'cli', nowSec);
          if (cliPlan) rawPlans.push(cliPlan);
        }
      } catch {}
    }
  }

  const deduped = new Map();
  for (const r of readings) {
    const k = `${r.accountKey}|${r.pool}|${r.kind}`;
    const prev = deduped.get(k);
    if (!prev || (SOURCE_PRIORITY[r.source] || 0) > (SOURCE_PRIORITY[prev.source] || 0)) {
      deduped.set(k, r);
    }
  }
  const dedupedPlans = new Map();
  for (const p of rawPlans) {
    const prev = dedupedPlans.get(p.accountKey);
    if (!prev || (SOURCE_PRIORITY[p.source] || 0) > (SOURCE_PRIORITY[prev.source] || 0)) {
      dedupedPlans.set(p.accountKey, p);
    }
  }
  return { readings: [...deduped.values()], accountPlans: [...dedupedPlans.values()] };
}

function attributeAgyWindowUsage(windows, options = {}) {
  if (!Array.isArray(windows) || windows.length === 0) return;
  const agy = getAgyAccountsMod();
  if (typeof agy?.getCachedGenerations !== 'function') return;

  let minTsSec = Infinity;
  let maxTsSec = 0;
  for (const w of windows) {
    if (w.startSec < minTsSec) minTsSec = w.startSec;
    if (w.resetSec > maxTsSec) maxTsSec = w.resetSec;
  }
  if (!Number.isFinite(minTsSec) || maxTsSec <= 0) return;

  const gens = agy.getCachedGenerations({
    stateDir: options.stateDir,
    env: options.env,
    homeDir: options.homeDir,
    platform: options.platform,
    timeZone: options.timeZone,
    nowMs: options.nowMs,
    ensureFresh: true,
    persist: false,
    minTsSec,
    maxTsSec
  });
  if (!Array.isArray(gens) || gens.length === 0) return;

  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const dailyRows = Array.isArray(options.historyDaily) ? options.historyDaily : [];
  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));

  const dayStats = new Map();
  const genMeta = new Array(gens.length);
  for (let i = 0; i < gens.length; i += 1) {
    const g = gens[i];
    const date = localDateKey(g.tsSec * 1000, timeZone);
    const w = weightedUnits(g) || g.tokens;
    genMeta[i] = { date, weight: w };
    let ds = dayStats.get(date);
    if (!ds) {
      ds = { dayWeightTotal: 0, modelWeight: new Map(), modelTokens: new Map() };
      dayStats.set(date, ds);
    }
    ds.dayWeightTotal += w;
    ds.modelWeight.set(g.model, (ds.modelWeight.get(g.model) || 0) + w);
    ds.modelTokens.set(g.model, (ds.modelTokens.get(g.model) || 0) + g.tokens);
  }

  const unitCostByDateModel = new Map();
  for (const [date, ds] of dayStats.entries()) {
    const tsDay = tokscaleByDate.get(date);
    const agyClient = tsDay?.perClient?.antigravity || null;
    const tsModels = tsDay?.perModel || {};
    const rawModelUnit = new Map();
    let rawDayCostSum = 0;

    for (const [model, totalMWeight] of ds.modelWeight.entries()) {
      if (totalMWeight <= 0) continue;
      const totalMTokens = ds.modelTokens.get(model) || 1;
      const tsModel = tsModels[model];
      let mCost = 0;
      if (tsModel && tsModel.cost > 0 && tsModel.tokens > 0) {
        const agyModelCost = tsModel.tokens > totalMTokens
          ? tsModel.cost * (totalMTokens / tsModel.tokens)
          : tsModel.cost;
        mCost = agyModelCost;
      } else if (agyClient && agyClient.cost > 0 && ds.dayWeightTotal > 0) {
        mCost = agyClient.cost * (totalMWeight / ds.dayWeightTotal);
      }
      rawDayCostSum += mCost;
      rawModelUnit.set(model, mCost / totalMWeight);
    }

    const scale = (agyClient && agyClient.cost > 0 && rawDayCostSum > 0)
      ? (agyClient.cost / rawDayCostSum)
      : 1;
    const scaledMap = new Map();
    for (const [model, unit] of rawModelUnit.entries()) {
      scaledMap.set(model, unit * scale);
    }
    unitCostByDateModel.set(date, scaledMap);
  }

  const windowsByAccount = new Map();
  for (const w of windows) {
    let list = windowsByAccount.get(w.accountKey);
    if (!list) { list = []; windowsByAccount.set(w.accountKey, list); }
    list.push(w);
  }

  for (let i = 0; i < gens.length; i += 1) {
    const g = gens[i];
    const acctWindows = windowsByAccount.get(g.accountKey);
    if (!acctWindows) continue;
    const meta = genMeta[i];
    const unitCost = unitCostByDateModel.get(meta.date)?.get(g.model) || 0;
    const genCost = meta.weight * unitCost;
    for (let j = 0; j < acctWindows.length; j += 1) {
      const w = acctWindows[j];
      if (g.tsSec < w.startSec || g.tsSec > w.resetSec) continue;
      if (!matchesAgyPool(g.model, w.pool)) continue;
      w.tokens += g.tokens;
      w.cost += genCost;
      w.messages += 1;
    }
  }

  for (const w of windows) {
    w.tokens = Math.max(0, Math.round(w.tokens));
    w.cost = roundCost(w.cost);
    w.messages = Math.max(0, Math.round(w.messages));
  }
}

async function collectAgyQuotaWindows(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const cutoffMs = nowMs - RETENTION_SEC * 1000;
  const cutoffSec = nowSec - RETENTION_SEC;
  const env = options.env || process.env;
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const sources = options.sources || fallbackDiscoverAgySources(options);

  const { state, stateFile } = loadAgyWindowState(stateDir, mem);
  let stateDirty = false;

  const liveLogs = new Set();
  for (const dir of sources.cliLogDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    const siblingOauth = path.join(path.dirname(dir), 'antigravity-oauth-token');
    let fallbackEmail = null;
    const getFallbackEmail = () => {
      if (fallbackEmail === null) {
        const agy = getAgyAccountsMod();
        fallbackEmail = typeof agy?.readOauthEmail === 'function'
          ? agy.readOauthEmail(siblingOauth)
          : (readOauthTokenEntry(siblingOauth)?.email || '');
      }
      return fallbackEmail;
    };

    for (let i = 0; i < entries.length; i += 1) {
      const name = entries[i];
      if (!CLI_LOG_FILE_RE.test(name)) continue;
      const fp = path.join(dir, name);
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      if (stat.mtimeMs < cutoffMs) continue;
      liveLogs.add(fp);
      const cached = state.log429Cache[fp];
      const hasLegacyAnchorHint = Boolean(
        Array.isArray(cached?.anchors)
        && cached.anchors.some((a) => isUpgradeableHint(a?.hint))
      );
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size || hasLegacyAnchorHint) {
        const anchors = parseLog429File(fp, getFallbackEmail());
        state.log429Cache[fp] = { mtimeMs: stat.mtimeMs, size: stat.size, anchors };
        stateDirty = true;
        for (const a of anchors) {
          if (mergeAgyObservationIntoState(state, a, nowSec, cutoffSec)) stateDirty = true;
        }
      }
    }
  }
  for (const fp of Object.keys(state.log429Cache)) {
    if (!liveLogs.has(fp)) {
      delete state.log429Cache[fp];
      stateDirty = true;
    }
  }

  const skipLive = Boolean(options.skipLiveProbes) || String(env.TOKEN_MONITOR_QUOTA_LIVE_PROBES ?? '1') === '0';
  if (!skipLive) {
    const memoTtlMs = options.bypassMemo ? 0 : (options.memoTtlMs ?? MEMO_TTL_MS);
    const hasInjectedMocks = Boolean(options.oauthMod || options.probeMod || options.cliQuotaMod);
    const probeKey = `${options.homeDir || ''}|${sources.cliOauthFiles.join(',')}|${sources.ideStates.join(',')}`;
    let liveReadings;
    let livePlans;
    if (
      memoTtlMs > 0
      && !hasInjectedMocks
      && mem.liveProbeMemo
      && mem.liveProbeMemo.key === probeKey
      && nowMs >= mem.liveProbeMemo.atMs
      && (nowMs - mem.liveProbeMemo.atMs) < memoTtlMs
    ) {
      liveReadings = mem.liveProbeMemo.readings;
      livePlans = mem.liveProbeMemo.accountPlans || [];
    } else {
      const probed = await probeAgyLiveSnapshots(sources, { ...options, stateDir, nowMs });
      liveReadings = Array.isArray(probed?.readings) ? probed.readings : [];
      livePlans = Array.isArray(probed?.accountPlans) ? probed.accountPlans : [];
      if (memoTtlMs > 0 && !hasInjectedMocks) {
        mem.liveProbeMemo = { key: probeKey, atMs: nowMs, readings: liveReadings, accountPlans: livePlans };
      }
    }
    for (const planEntry of livePlans) {
      if (mergeAgyAccountMeta(state, planEntry, nowSec)) {
        stateDirty = true;
      }
    }
    for (const obs of liveReadings) {
      if (mergeAgyObservationIntoState(state, obs, nowSec, cutoffSec)) {
        stateDirty = true;
      }
    }
  }

  if (
    !mem.legacyHintUpgradeDone
    && Object.values(state.accounts || {}).some((acct) => isUpgradeableHint(acct?.hint))
  ) {
    mem.legacyHintUpgradeDone = true;
    const localEmails = [];
    for (const fp of sources.cliOauthFiles || []) {
      const entry = readOauthTokenEntry(fp);
      if (entry?.email) localEmails.push(entry.email);
    }
    const agy = getAgyAccountsMod();
    if (typeof agy?.readIdeStateEmail === 'function') {
      for (const fp of sources.ideStates || []) {
        const email = normalizeEmail(agy.readIdeStateEmail(fp));
        if (email) localEmails.push(email);
      }
    }
    for (const email of localEmails) {
      const k = agyAccountKey(email);
      const acct = k ? state.accounts[k] : null;
      if (!acct) continue;
      const upgraded = maskEmailHint(email);
      if (isStrictlyBetterHint(upgraded, acct.hint)) {
        acct.hint = upgraded;
        stateDirty = true;
      }
    }
  }

  const beforeLen = state.windows.length;
  state.windows = state.windows.filter((w) => w && w.resetSec >= cutoffSec && w.resetSec <= nowSec + FUTURE_MAX_SEC && Array.isArray(w.pts) && w.pts.length > 0);
  if (state.windows.length !== beforeLen) stateDirty = true;

  if (stateDirty && options.persist !== false) {
    try {
      writeJsonAtomic(stateFile, state);
      mem.agyStateStamp = fileStamp(stateFile);
    } catch {}
  }

  const acctBuild = new Map();
  const windows = [];
  for (const w of state.windows) {
    if (!AGY_KEY_RE.test(w.accountKey || '')) continue;
    const acct = state.accounts[w.accountKey] || {};
    const acctPlan = cleanLabel(acct.plan || '', '');
    const acctPlanSec = (Number.isFinite(Number(acct.planSec)) && Number(acct.planSec) > 0)
      ? Math.floor(Number(acct.planSec))
      : (acctPlan && Number.isFinite(Number(acct.lastSeenSec)) && Number(acct.lastSeenSec) > 0 ? Math.floor(Number(acct.lastSeenSec)) : 0);
    const winPlan = cleanLabel(w.plan || '', '');
    const winPlanSec = w.observedAtSec || w.startSec || 0;
    let resolvedPlan = winPlan || acctPlan;
    let resolvedPlanSec = winPlan ? winPlanSec : acctPlanSec;
    if (acctPlan && (!resolvedPlan || acctPlanSec >= resolvedPlanSec)) {
      resolvedPlan = acctPlan;
      resolvedPlanSec = acctPlanSec;
    }
    const prevOut = acctBuild.get(w.accountKey);
    if (!prevOut) {
      acctBuild.set(w.accountKey, {
        hint: acct.hint || '',
        plan: resolvedPlan,
        planSec: resolvedPlan ? resolvedPlanSec : 0
      });
    } else {
      prevOut.hint = preferBetterHint(acct.hint || '', prevOut.hint);
      if (resolvedPlan && (!prevOut.plan || resolvedPlanSec >= prevOut.planSec)) {
        prevOut.plan = resolvedPlan;
        prevOut.planSec = resolvedPlanSec;
      }
    }
    windows.push({
      provider: 'antigravity',
      accountKey: w.accountKey,
      pool: w.pool,
      poolLabel: w.poolLabel || 'Gemini',
      kind: w.kind,
      windowMin: w.windowMin,
      startSec: w.startSec,
      resetSec: w.resetSec,
      plan: winPlan || acctPlan || '',
      source: w.source,
      observedAtSec: w.observedAtSec || w.startSec,
      pts: w.pts.map(([dt, u]) => [dt, u]),
      tokens: 0,
      cost: 0,
      messages: 0
    });
  }
  const accounts = {};
  for (const [key, meta] of acctBuild.entries()) {
    accounts[key] = {
      provider: 'antigravity',
      hint: meta.hint,
      plan: meta.plan,
      planUpdatedAt: meta.plan && meta.planSec > 0 ? new Date(meta.planSec * 1000).toISOString() : ''
    };
  }
  for (const [key, acct] of Object.entries(state.accounts || {})) {
    if (!AGY_KEY_RE.test(key) || Object.hasOwn(accounts, key)) continue;
    const plan = cleanLabel(acct?.plan || '', '');
    if (!plan) continue;
    const pSec = (Number.isFinite(Number(acct.planSec)) && Number(acct.planSec) > 0)
      ? Math.floor(Number(acct.planSec))
      : (Number.isFinite(Number(acct.lastSeenSec)) && Number(acct.lastSeenSec) > 0 ? Math.floor(Number(acct.lastSeenSec)) : 0);
    accounts[key] = {
      provider: 'antigravity',
      hint: acct.hint || '',
      plan,
      planUpdatedAt: pSec > 0 ? new Date(pSec * 1000).toISOString() : ''
    };
  }

  attributeAgyWindowUsage(windows, { ...options, stateDir });
  return { accounts, windows };
}


function sanitizeWindow(w, nowSec) {
  if (!w || typeof w !== 'object') return null;
  if (!VALID_PROVIDERS.has(w.provider)) return null;
  if (!QUOTA_ACCOUNT_KEY_RE.test(String(w.accountKey || ''))) return null;
  if (!POOL_SLUG_RE.test(String(w.pool || ''))) return null;
  if (!VALID_KINDS.has(w.kind)) return null;
  if (!VALID_SOURCES.has(w.source)) return null;

  const windowMin = Math.round(Number(w.windowMin));
  if (!Number.isInteger(windowMin) || windowMin < 60 || windowMin > 20160) return null;
  const startSec = Math.floor(Number(w.startSec));
  const resetSec = Math.floor(Number(w.resetSec));
  if (!Number.isFinite(startSec) || !Number.isFinite(resetSec) || startSec >= resetSec) return null;
  if (resetSec < nowSec - 65 * 86400 || resetSec > nowSec + FUTURE_MAX_SEC) return null;

  const pts = normalizePoints(w.pts, windowMin, maxPtsForKind(w.kind));
  if (pts.length === 0) return null;

  const observedAtSec = Math.floor(Number(w.observedAtSec) || startSec);
  const tokens = Number.isFinite(Number(w.tokens)) ? Math.max(0, Math.round(Number(w.tokens))) : 0;
  const cost = roundCost(Number(w.cost) || 0);
  const messages = Number.isFinite(Number(w.messages)) ? Math.max(0, Math.round(Number(w.messages))) : 0;

  return {
    provider: w.provider,
    accountKey: w.accountKey,
    pool: w.pool,
    poolLabel: cleanLabel(w.poolLabel, w.pool),
    kind: w.kind,
    windowMin,
    startSec,
    resetSec,
    plan: cleanLabel(w.plan, ''),
    source: w.source,
    observedAtSec,
    pts,
    tokens,
    cost,
    messages
  };
}

function windowIdentityKey(w) {
  return `${w.provider}|${w.accountKey}|${w.pool}|${w.kind}|${w.resetSec}`;
}

function hashWindowEntry(w, accountHint = '', accountPlan = '') {
  const fields = [
    w.startSec,
    w.resetSec,
    w.poolLabel,
    w.plan,
    w.source,
    w.pts,
    w.tokens,
    w.cost,
    w.messages,
    accountHint || ''
  ];
  if (accountPlan && accountPlan !== w.plan) fields.push(accountPlan);
  return crypto.createHash('sha256').update(JSON.stringify(fields)).digest('base64url').slice(0, 16);
}

function getAckedHash(ackedWindowHashes, key) {
  if (!ackedWindowHashes) return undefined;
  return ackedWindowHashes instanceof Map ? ackedWindowHashes.get(key) : ackedWindowHashes[key];
}

function trimQuotaWindowsToBudget(payload, maxBytes, collectWindowHashes) {
  const allAccounts = payload.accounts || {};
  let windows = payload.windows.slice();

  if (windows.length > MAX_WINDOWS_PER_REQ) {
    const dropped = windows.slice(0, windows.length - MAX_WINDOWS_PER_REQ);
    if (collectWindowHashes instanceof Map) {
      for (const w of dropped) collectWindowHashes.delete(windowIdentityKey(w));
    }
    windows = windows.slice(windows.length - MAX_WINDOWS_PER_REQ);
  }

  const buildReferencedAccounts = (winList) => {
    const out = {};
    const keptKeys = new Set();
    for (let i = winList.length - 1; i >= 0; i -= 1) {
      const k = winList[i].accountKey;
      if (keptKeys.has(k)) continue;
      if (keptKeys.size >= MAX_ACCOUNTS_PER_REQ) continue;
      keptKeys.add(k);
      const meta = allAccounts[k] || {};
      const entry = {
        provider: winList[i].provider,
        hint: String(meta.hint || '').slice(0, 80),
        plan: cleanLabel(meta.plan || winList[i].plan || '', '')
      };
      if (typeof meta.planUpdatedAt === 'string' && meta.planUpdatedAt && Number.isFinite(Date.parse(meta.planUpdatedAt))) {
        entry.planUpdatedAt = meta.planUpdatedAt;
      }
      out[k] = entry;
    }
    return { accounts: out, keptKeys };
  };

  let { accounts, keptKeys } = buildReferencedAccounts(windows);
  if (keptKeys.size < new Set(windows.map((w) => w.accountKey)).size) {
    const filtered = [];
    for (const w of windows) {
      if (keptKeys.has(w.accountKey)) filtered.push(w);
      else if (collectWindowHashes instanceof Map) collectWindowHashes.delete(windowIdentityKey(w));
    }
    windows = filtered;
  }

  if (windows.length === 0) return null;

  const headerBytes = Buffer.byteLength(JSON.stringify({ version: 1, accounts, windows: [] }), 'utf8');
  if (headerBytes >= maxBytes) {
    if (collectWindowHashes instanceof Map) collectWindowHashes.clear();
    return null;
  }

  const budget = maxBytes - headerBytes;
  let used = 0;
  let keepFrom = windows.length;
  for (let i = windows.length - 1; i >= 0; i -= 1) {
    const rowBytes = Buffer.byteLength(JSON.stringify(windows[i]), 'utf8') + (keepFrom < windows.length ? 1 : 0);
    if (used + rowBytes > budget) break;
    used += rowBytes;
    keepFrom = i;
  }

  if (keepFrom >= windows.length) {
    if (collectWindowHashes instanceof Map) collectWindowHashes.clear();
    return null;
  }

  if (keepFrom > 0) {
    if (collectWindowHashes instanceof Map) {
      for (let i = 0; i < keepFrom; i += 1) {
        collectWindowHashes.delete(windowIdentityKey(windows[i]));
      }
    }
    windows = windows.slice(keepFrom);
    accounts = buildReferencedAccounts(windows).accounts;
  }

  return { version: 1, accounts, windows };
}

async function collectQuotaWindowsPayload(options = {}) {
  const env = options.env || process.env;
  if (String(env.TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED ?? '1') === '0') {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const stateDir = defaultStateDir(options);
  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;

  const codexRes = scanCodexQuotaWindows({ ...options, nowMs, stateDir, timeZone });
  const agyRes = await collectAgyQuotaWindows({ ...options, nowMs, stateDir, timeZone });
  const rawCollected = {
    accounts: { ...codexRes.accounts, ...agyRes.accounts },
    windows: [...codexRes.windows, ...agyRes.windows]
  };

  const sanitized = [];
  for (const w of rawCollected.windows) {
    const clean = sanitizeWindow(w, nowSec);
    if (clean) sanitized.push(clean);
  }
  if (sanitized.length === 0) return null;

  sanitized.sort((a, b) => (
    a.resetSec - b.resetSec
    || a.provider.localeCompare(b.provider)
    || a.accountKey.localeCompare(b.accountKey)
    || a.pool.localeCompare(b.pool)
    || a.kind.localeCompare(b.kind)
  ));

  const ackedWindowHashes = options.ackedWindowHashes || null;
  const collectWindowHashes = options.collectWindowHashes instanceof Map ? options.collectWindowHashes : null;
  const emittedWindows = [];

  for (const w of sanitized) {
    const key = windowIdentityKey(w);
    const acctMeta = rawCollected.accounts[w.accountKey];
    const digest = hashWindowEntry(w, acctMeta?.hint || '', acctMeta?.plan || '');
    if (ackedWindowHashes && getAckedHash(ackedWindowHashes, key) === digest) {
      continue;
    }
    if (collectWindowHashes) collectWindowHashes.set(key, digest);
    emittedWindows.push(w);
  }

  if (emittedWindows.length === 0) return null;

  const maxBytes = options.maxBytes ?? (512 * 1024);
  return trimQuotaWindowsToBudget(
    { version: 1, accounts: rawCollected.accounts, windows: emittedWindows },
    maxBytes,
    collectWindowHashes
  );
}

module.exports = {
  QUOTA_ACCOUNT_KEY_RE,
  CODEX_CACHE_VERSION,
  agyAccountKey,
  codexAccountKey,
  maskEmailHint,
  preferBetterHint,
  decodeJwtPayload,
  classifyCodexWindowMin,
  formatCodexPlan,
  isGenericUltraPlan,
  isSpecificUltraPlan,
  refineAgyPlanFromTier,
  normalizeCodexPool,
  normalizeAgyPool,
  classifyAgyModelPool,
  matchesAgyPool,
  normalizePoints,
  parseDurationSec,
  parseLog429File,
  readCodexAuth,
  scanCodexQuotaWindows,
  collectCodexAccountDaily,
  getKnownAgyPlans,
  resolveIdeFallbackEmail,
  extractAgyWindowsFromSnapshot,
  collectAgyQuotaWindows,
  windowIdentityKey,
  hashWindowEntry,
  trimQuotaWindowsToBudget,
  collectQuotaWindowsPayload,
  resetMemoryCaches,
  _resolveProxyUrl: resolveProxyUrl,
  _discoverAutoProxyUrls: discoverAutoProxyUrls,
  _createProxyAwareFetch: createProxyAwareFetch,
  _createResilientProxyFetch: createResilientProxyFetch,
  _createPosixUidSpawn: createPosixUidSpawn
};
