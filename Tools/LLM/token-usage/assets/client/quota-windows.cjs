'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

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
const CODEX_CACHE_VERSION = 1;
const AGY_STATE_VERSION = 1;
const MEMO_TTL_MS = 60_000;
const OAUTH_TIMEOUT_MS = 8000;
const RPC_TIMEOUT_MS = 5000;
const CLI_TIMEOUT_MS = 15_000;

const MARKER_TOKEN_COUNT = Buffer.from('"token_count"');
const MARKER_SESSION_META = Buffer.from('"session_meta"');
const MARKER_TURN_CONTEXT = Buffer.from('"turn_context"');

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
  if (lower === 'plus') return 'Plus';
  if (lower === 'team') return 'Team';
  if (lower === 'free') return 'Free';
  if (lower === 'enterprise') return 'Enterprise';
  if (lower === 'edu') return 'Edu';
  return cleanLabel(s.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase()));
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

// Monotonic running-max upper envelope + plateau collapse + importance thinning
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

  // Collapse flat interior plateaus while preserving plateau start & end corners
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

  // Preserve first, last, and first point reaching peak usage; iteratively drop lowest-error interior points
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

// Per-stateDir in-memory caches (eliminates redundant disk reads on warm ticks)
const memStateByDir = new Map();
function getMemState(stateDir) {
  const key = path.resolve(stateDir);
  let state = memStateByDir.get(key);
  if (!state) {
    state = {
      codexCache: null,
      codexCacheStamp: '',
      codexCacheGen: 0,
      codexAggMemo: null,
      agyState: null,
      agyStateStamp: '',
      legacyHintUpgradeDone: false,
      liveProbeMemo: null
    };
    memStateByDir.set(key, state);
  }
  return state;
}

function resetMemoryCaches(stateDir) {
  if (stateDir) memStateByDir.delete(path.resolve(stateDir));
  else memStateByDir.clear();
}

// --- Codex Auth & Fast 512KB Buffer Incremental Scanner ---

function resolveCodexHome(options = {}) {
  const env = options.env || process.env;
  const homeDir = options.homeDir || os.homedir();
  if (typeof env.CODEX_HOME === 'string' && env.CODEX_HOME.trim()) {
    return expandHome(env.CODEX_HOME, homeDir);
  }
  return path.join(homeDir, '.codex');
}

function readCodexAuth(codexHome) {
  const authPath = path.join(codexHome, 'auth.json');
  const data = readJsonSafe(authPath, null);
  if (!data || typeof data !== 'object') {
    return { accountKey: '', hint: '', plan: '' };
  }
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
  return { accountKey, hint, plan };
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
    observedAtSec: 0,
    pts: [],
    tokens: 0,
    messages: 0,
    perDay: {}
  };
  fileWindows[winKey] = created;
  return created;
}

function processCodexLine(lineBuf, fileState, nowSec, cutoffSec, timeZone) {
  const hasTok = lineBuf.includes(MARKER_TOKEN_COUNT);
  const hasMeta = !hasTok && lineBuf.includes(MARKER_SESSION_META);
  const hasTurn = !hasTok && !hasMeta && lineBuf.includes(MARKER_TURN_CONTEXT);
  if (!hasTok && !hasMeta && !hasTurn) return;

  let obj;
  try {
    obj = JSON.parse(lineBuf.toString('utf8'));
  } catch {
    return;
  }
  if (!obj || typeof obj !== 'object') return;

  if (hasMeta || obj.type === 'session_meta') {
    const creator = obj.payload?.creator_account_id;
    if (typeof creator === 'string' && creator.trim()) {
      const k = codexAccountKey(creator);
      if (k) fileState.accountKey = k;
    }
    return;
  }

  if (hasTurn || obj.type === 'turn_context') {
    if (typeof obj.payload?.model === 'string' && obj.payload.model.trim()) {
      fileState.currentModel = obj.payload.model.trim().slice(0, 128);
    }
    return;
  }

  if (obj.type !== 'event_msg' || obj.payload?.type !== 'token_count') return;

  const evSec = parseTimestampSec(obj.timestamp);
  if (evSec <= 0) return;

  // Extract token delta deduplicating repeated total_token_usage snapshots
  let deltaTokens = 0;
  let deltaWeight = 0;
  let deltaMessages = 0;
  const info = obj.payload.info;
  if (info && typeof info === 'object') {
    const tot = info.total_token_usage;
    const last = info.last_token_usage;
    const totTotal = Number(tot?.total_tokens);
    const lastTotal = Number(last?.total_tokens);

    if (Number.isFinite(totTotal) && totTotal >= 0) {
      if (totTotal > fileState.lastTotalTokens) {
        const diffTotal = totTotal - fileState.lastTotalTokens;
        if (last && Number.isFinite(lastTotal) && lastTotal > 0 && Math.abs(diffTotal - lastTotal) <= 5) {
          deltaTokens = lastTotal;
          const inTok = Math.max(0, Number(last.input_tokens) || 0);
          const cachedTok = Math.min(inTok, Math.max(0, Number(last.cached_input_tokens) || 0));
          const uncachedIn = Math.max(0, inTok - cachedTok);
          const outTok = Math.max(0, Number(last.output_tokens) || 0);
          const cacheWriteTok = Math.max(0, Number(last.cache_write_input_tokens) || 0);
          deltaWeight = weightedUnits({
            inputTokens: uncachedIn,
            cacheReadTokens: cachedTok,
            cacheWriteTokens: cacheWriteTok,
            outputTokens: outTok
          }) || deltaTokens;
        } else {
          deltaTokens = diffTotal;
          const totIn = Math.max(0, Number(tot.input_tokens) || 0);
          const totCached = Math.min(totIn, Math.max(0, Number(tot.cached_input_tokens) || 0));
          const totOut = Math.max(0, Number(tot.output_tokens) || 0);
          const dIn = Math.max(0, totIn - (fileState.lastTotalInput || 0));
          const dCached = Math.min(dIn, Math.max(0, totCached - (fileState.lastTotalCached || 0)));
          const dOut = Math.max(0, totOut - (fileState.lastTotalOutput || 0));
          deltaWeight = weightedUnits({
            inputTokens: Math.max(0, dIn - dCached),
            cacheReadTokens: dCached,
            cacheWriteTokens: 0,
            outputTokens: dOut
          }) || deltaTokens;
        }
        deltaMessages = 1;
        fileState.lastTotalTokens = totTotal;
        fileState.lastTotalInput = Math.max(0, Number(tot.input_tokens) || 0);
        fileState.lastTotalCached = Math.max(0, Number(tot.cached_input_tokens) || 0);
        fileState.lastTotalOutput = Math.max(0, Number(tot.output_tokens) || 0);
      } else if (totTotal < fileState.lastTotalTokens) {
        if (last && Number.isFinite(lastTotal) && lastTotal > 0) {
          deltaTokens = lastTotal;
          const inTok = Math.max(0, Number(last.input_tokens) || 0);
          const cachedTok = Math.min(inTok, Math.max(0, Number(last.cached_input_tokens) || 0));
          const outTok = Math.max(0, Number(last.output_tokens) || 0);
          deltaWeight = weightedUnits({
            inputTokens: Math.max(0, inTok - cachedTok),
            cacheReadTokens: cachedTok,
            cacheWriteTokens: Math.max(0, Number(last.cache_write_input_tokens) || 0),
            outputTokens: outTok
          }) || deltaTokens;
          deltaMessages = 1;
        }
        fileState.lastTotalTokens = totTotal;
        fileState.lastTotalInput = Math.max(0, Number(tot.input_tokens) || 0);
        fileState.lastTotalCached = Math.max(0, Number(tot.cached_input_tokens) || 0);
        fileState.lastTotalOutput = Math.max(0, Number(tot.output_tokens) || 0);
      }
    } else if (last && Number.isFinite(lastTotal) && lastTotal > 0) {
      deltaTokens = lastTotal;
      const inTok = Math.max(0, Number(last.input_tokens) || 0);
      const cachedTok = Math.min(inTok, Math.max(0, Number(last.cached_input_tokens) || 0));
      const outTok = Math.max(0, Number(last.output_tokens) || 0);
      deltaWeight = weightedUnits({
        inputTokens: Math.max(0, inTok - cachedTok),
        cacheReadTokens: cachedTok,
        cacheWriteTokens: Math.max(0, Number(last.cache_write_input_tokens) || 0),
        outputTokens: outTok
      }) || deltaTokens;
      deltaMessages = 1;
    }
  }

  const rl = obj.payload.rate_limits;
  if (!rl || typeof rl !== 'object') return;

  const plan = formatCodexPlan(rl.plan_type);
  if (plan) fileState.plan = plan;
  const { pool, poolLabel } = normalizeCodexPool(rl.limit_id, rl.limit_name);
  const dateKey = deltaTokens > 0 ? localDateKey(evSec * 1000, timeZone) : '';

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
    if (resetSec < cutoffSec || resetSec > nowSec + FUTURE_MAX_SEC) continue;

    touchedKinds.add(kind);
    const w = findOrCreateFileWindow(fileState.windows, pool, poolLabel, kind, windowMin, resetSec);
    if (plan) w.plan = plan;
    const startSec = w.resetSec - w.windowMin * 60;
    const dtMin = Math.round(clamp((evSec - startSec) / 60, 0, w.windowMin + 15));
    const usedTenths = Math.round(clamp(usedPct, 0, 100) * 10);
    w.pts.push([dtMin, usedTenths]);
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
  } else {
    fileState = {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      byteOffset: 0,
      accountKey: '',
      plan: '',
      currentModel: '',
      lastTotalTokens: 0,
      lastTotalInput: 0,
      lastTotalCached: 0,
      lastTotalOutput: 0,
      windows: {}
    };
  }

  let fd;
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
              processCodexLine(joined, fileState, nowSec, cutoffSec, timeZone);
            }
          }
          carry = null;
          carryOversized = false;
        } else if (segLen >= CODEX_MIN_LINE_BYTES && segLen <= CODEX_MAX_LINE_BYTES) {
          processCodexLine(readBuf.subarray(lineStart, nl), fileState, nowSec, cutoffSec, timeZone);
        }

        lastCompleteOffset = filePos + nl + 1;
        lineStart = nl + 1;
        chunkPos = nl + 1;
      }

      // Preserve trailing partial line across chunk boundary (discarding lines > 65536 bytes)
      if (lineStart < bytesRead) {
        const remLen = bytesRead - lineStart;
        if (carryOversized) {
          // stay oversized until next newline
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

    // Handle EOF without trailing newline only if valid complete JSON (avoid consuming mid-write truncations)
    if (!carryOversized && carry && carry.length >= CODEX_MIN_LINE_BYTES && carry.length <= CODEX_MAX_LINE_BYTES) {
      let validTail = false;
      try {
        JSON.parse(carry.toString('utf8'));
        validTail = true;
      } catch {}
      if (validTail) {
        processCodexLine(carry, fileState, nowSec, cutoffSec, timeZone);
        lastCompleteOffset = filePos;
      }
    }

    // Compact per-file pts & prune expired windows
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
    cache = { version: CODEX_CACHE_VERSION, files: {} };
  }
  mem.codexCache = cache;
  mem.codexCacheStamp = stamp;
  mem.codexCacheGen += 1;
  return { cache, cacheFile };
}

function codexDailyCostForDay(tsDay) {
  if (!tsDay || typeof tsDay !== 'object') return null;
  const cc = tsDay.perClient?.codex;
  if (cc && Number(cc.cost) > 0 && Number(cc.tokens) > 0) {
    return { cost: Number(cc.cost), tokens: Number(cc.tokens) };
  }
  // Fallback: sum Codex/GPT/O-series models in perModel when perClient.codex isn't present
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
  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const cutoffMs = nowMs - RETENTION_SEC * 1000;
  const cutoffSec = nowSec - RETENTION_SEC;
  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const codexHome = options.codexHome || resolveCodexHome(options);
  const sessionsDir = path.join(codexHome, 'sessions');

  const authInfo = readCodexAuth(codexHome);
  const { cache, cacheFile } = loadCodexCache(stateDir, mem);

  const liveFiles = [];
  walkJsonlFiles(sessionsDir, cutoffMs, liveFiles);
  const liveSet = new Set();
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
      cacheDirty = true;
    }
  }

  for (const fp of Object.keys(cache.files)) {
    if (!liveSet.has(fp)) {
      delete cache.files[fp];
      cacheDirty = true;
    }
  }

  if (cacheDirty) {
    mem.codexCacheGen += 1;
    mem.codexAggMemo = null;
    if (options.persist !== false) {
      try {
        writeJsonAtomic(cacheFile, cache);
        mem.codexCacheStamp = fileStamp(cacheFile);
      } catch {}
    }
  }

  const dailyRows = Array.isArray(options.historyDaily) ? options.historyDaily : [];
  const lastDaily = dailyRows.length > 0 ? dailyRows[dailyRows.length - 1] : null;
  const aggKey = `${mem.codexCacheGen}|${authInfo.accountKey}|${authInfo.hint}|${authInfo.plan}|${dailyRows.length}|${lastDaily?.date || ''}:${lastDaily?.cost || 0}:${lastDaily?.tokens || 0}`;
  if (
    !cacheDirty
    && mem.codexAggMemo
    && mem.codexAggMemo.key === aggKey
    && Math.abs(nowSec - mem.codexAggMemo.nowSec) < 300
  ) {
    return mem.codexAggMemo.result;
  }

  // Group per-file windows by (accountKey, pool, kind)
  const grouped = new Map();
  const accounts = {};
  const recordAccount = (key, hint, plan) => {
    if (!CODEX_KEY_RE.test(key)) return;
    const prev = accounts[key];
    accounts[key] = {
      provider: 'codex',
      hint: hint || prev?.hint || '',
      plan: plan || prev?.plan || ''
    };
  };

  for (const fileEntry of Object.values(cache.files)) {
    const acctKey = CODEX_KEY_RE.test(fileEntry.accountKey || '') ? fileEntry.accountKey : authInfo.accountKey;
    if (!CODEX_KEY_RE.test(acctKey || '')) continue;
    const hint = acctKey === authInfo.accountKey ? authInfo.hint : '';
    const defaultPlan = fileEntry.plan || (acctKey === authInfo.accountKey ? authInfo.plan : '');

    for (const w of Object.values(fileEntry.windows || {})) {
      if (!w || !Array.isArray(w.pts) || w.pts.length === 0) continue;
      if (w.resetSec < cutoffSec || w.resetSec > nowSec + FUTURE_MAX_SEC) continue;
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

  // Cluster cross-file windows within jitter tolerance and apply monotonic upper envelope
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

      recordAccount(first.accountKey, first.hint, plan);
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
        observedAtSec: observedAtSec || canonStartSec,
        pts,
        tokens: Math.max(0, Math.round(tokens)),
        cost: 0,
        messages: Math.max(0, Math.round(messages)),
        _perDay: perDay
      });
    }
  }

  // Scale USD cost proportionally from latestHistoryDaily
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

// --- Antigravity Multi-Account Live Probes + 429 Anchors + Persistent State ---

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

  // Legacy OAuth fallback pools (when grouped retrieveUserQuotaSummary isn't available)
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

function mergeAgyObservationIntoState(state, obs, nowSec, cutoffSec) {
  if (!obs || !AGY_KEY_RE.test(obs.accountKey || '')) return false;
  if (obs.resetSec < cutoffSec || obs.resetSec > nowSec + FUTURE_MAX_SEC) return false;

  let dirty = false;
  const prevAcct = state.accounts[obs.accountKey];
  const nextHint = preferBetterHint(obs.hint, prevAcct?.hint || '');
  const nextPlan = obs.plan || prevAcct?.plan || '';
  if (!prevAcct || prevAcct.hint !== nextHint || prevAcct.plan !== nextPlan) {
    state.accounts[obs.accountKey] = {
      provider: 'antigravity',
      hint: nextHint,
      plan: nextPlan,
      lastSeenSec: Math.max(prevAcct?.lastSeenSec || 0, obs.observedAtSec || nowSec)
    };
    dirty = true;
  }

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

  // Merge into existing window
  const shiftMin = Math.round((obs.startSec - target.startSec) / 60);
  const dtMin = Math.round(clamp(obs.dtMin + shiftMin, 0, target.windowMin + 15));
  const usedTenths = Math.round(clamp(obs.usedTenths, 0, 1000));
  const incomingPrio = SOURCE_PRIORITY[obs.source] || 0;
  const existingPrio = SOURCE_PRIORITY[target.source] || 0;

  if (incomingPrio > existingPrio) {
    target.source = obs.source;
    dirty = true;
  }
  if (obs.plan && !target.plan) {
    target.plan = obs.plan;
    dirty = true;
  }
  if (obs.poolLabel && target.poolLabel !== obs.poolLabel && incomingPrio >= existingPrio) {
    target.poolLabel = obs.poolLabel;
    dirty = true;
  }

  const lastPt = target.pts.length > 0 ? target.pts[target.pts.length - 1] : null;
  // Idle heartbeat preservation: if official curve has not increased (same monotonic plateau),
  // defer the flat corner locally without mutating pts until usage actually increases.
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

async function probeAgyLiveSnapshots(sources, options = {}) {
  const env = options.env || process.env;
  const homeDir = options.homeDir || os.homedir();
  const platform = options.platform || process.platform;
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const fetchFn = options.fetchFn || globalThis.fetch;

  const { oauthMod, probeMod, cliQuotaMod } = loadTokenMonitorAgyHelpers(options);
  const readings = [];
  const tasks = [];

  // Tier 1: Direct OAuth HTTPS in parallel across all discovered OAuth files (read-only, in-memory refresh only)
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
          const snap = await oauthMod.fetchRemoteSnapshot(
            { accountEmail: email, credential },
            {
              fetch: fetchFn,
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
          const finalSnap = snap ? { ...snap, accountEmail: snap.accountEmail || email } : null;
          return { tier: 'oauth', items: extractAgyWindowsFromSnapshot(finalSnap, 'oauth', nowSec) };
        })());
      }
    }
  }

  // Tier 2: Local RPC in parallel with Tier 1 (covers desktop agy1/agy2 with Keyring / Keychain / safeStorage)
  if (
    probeMod
    && typeof probeMod.probe === 'function'
    && (options.probeMod || hasLocalAgyArtifacts(sources, homeDir))
  ) {
    tasks.push((async () => {
      const snap = await probeMod.probe({
        probeTimeoutMs: options.rpcTimeoutMs ?? RPC_TIMEOUT_MS,
        homeDir,
        env,
        platform
      });
      if (!snap) return { tier: 'rpc', items: [] };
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
      return {
        tier: 'rpc',
        items: extractAgyWindowsFromSnapshot({ ...snap, accountEmail }, 'rpc', nowSec)
      };
    })());
  }

  const settled = await Promise.allSettled(tasks);
  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value?.items)) {
      readings.push(...res.value.items);
    }
  }

  // Tier 3: Optional opt-in CLI fallback (default OFF: TOKEN_MONITOR_QUOTA_CLI_FALLBACK=1)
  if (
    String(env.TOKEN_MONITOR_QUOTA_CLI_FALLBACK || '0') === '1'
    && cliQuotaMod
    && typeof cliQuotaMod.readAntigravityCliQuota === 'function'
    && sources.ideStates.length > 0
  ) {
    const desktopEmail = resolveIdeFallbackEmail(sources);
    const desktopKey = agyAccountKey(desktopEmail);
    const alreadyCovered = desktopKey && readings.some((r) => r.accountKey === desktopKey);
    if (desktopKey && !alreadyCovered) {
      try {
        const signal = typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(options.cliTimeoutMs ?? CLI_TIMEOUT_MS)
          : undefined;
        const cliSnap = await cliQuotaMod.readAntigravityCliQuota({ env, signal });
        if (cliSnap) {
          readings.push(...extractAgyWindowsFromSnapshot({ ...cliSnap, accountEmail: desktopEmail }, 'cli', nowSec));
        }
      } catch {}
    }
  }

  // Deduplicate live readings by (accountKey, pool, kind), preferring higher source priority (oauth > rpc > cli)
  const deduped = new Map();
  for (const r of readings) {
    const k = `${r.accountKey}|${r.pool}|${r.kind}`;
    const prev = deduped.get(k);
    if (!prev || (SOURCE_PRIORITY[r.source] || 0) > (SOURCE_PRIORITY[prev.source] || 0)) {
      deduped.set(k, r);
    }
  }
  return [...deduped.values()];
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
    minTsSec,
    maxTsSec
  });
  if (!Array.isArray(gens) || gens.length === 0) return;

  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const dailyRows = Array.isArray(options.historyDaily) ? options.historyDaily : [];
  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));

  // Precompute per-day weight & token totals matching agy-accounts.cjs cost scaling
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

  // Compute exact cost per weight unit for each (date, model)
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

  // Group windows by accountKey for fast single-pass attribution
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

  // 1. Incremental 429 anchor scan across cli-*.log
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

  // 2. Live multi-account official probes (Tier 1 OAuth + Tier 2 RPC + optional Tier 3 CLI)
  // Memoized for 60s per stateDir so back-to-back flushes (e.g. 409 retry) never double-probe OAuth/RPC
  const skipLive = Boolean(options.skipLiveProbes) || String(env.TOKEN_MONITOR_QUOTA_LIVE_PROBES ?? '1') === '0';
  if (!skipLive) {
    const memoTtlMs = options.bypassMemo ? 0 : (options.memoTtlMs ?? MEMO_TTL_MS);
    const hasInjectedMocks = Boolean(options.oauthMod || options.probeMod || options.cliQuotaMod);
    const probeKey = `${options.homeDir || ''}|${sources.cliOauthFiles.join(',')}|${sources.ideStates.join(',')}`;
    let liveReadings;
    if (
      memoTtlMs > 0
      && !hasInjectedMocks
      && mem.liveProbeMemo
      && mem.liveProbeMemo.key === probeKey
      && nowMs >= mem.liveProbeMemo.atMs
      && (nowMs - mem.liveProbeMemo.atMs) < memoTtlMs
    ) {
      liveReadings = mem.liveProbeMemo.readings;
    } else {
      liveReadings = await probeAgyLiveSnapshots(sources, { ...options, stateDir, nowMs });
      if (memoTtlMs > 0 && !hasInjectedMocks) {
        mem.liveProbeMemo = { key: probeKey, atMs: nowMs, readings: liveReadings };
      }
    }
    for (const obs of liveReadings) {
      if (mergeAgyObservationIntoState(state, obs, nowSec, cutoffSec)) {
        stateDirty = true;
      }
    }
  }

  // One-time local auth fallback upgrade if any persisted account still holds a legacy or short-prefix hint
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

  // 3. Prune expired windows (> 60d old)
  const beforeLen = state.windows.length;
  state.windows = state.windows.filter((w) => w && w.resetSec >= cutoffSec && w.resetSec <= nowSec + FUTURE_MAX_SEC && Array.isArray(w.pts) && w.pts.length > 0);
  if (state.windows.length !== beforeLen) stateDirty = true;

  if (stateDirty && options.persist !== false) {
    try {
      writeJsonAtomic(stateFile, state);
      mem.agyStateStamp = fileStamp(stateFile);
    } catch {}
  }

  // 4. Build output windows and attribute exact (tokens, cost, messages) from agy-accounts cache
  const accounts = {};
  const windows = [];
  for (const w of state.windows) {
    if (!AGY_KEY_RE.test(w.accountKey || '')) continue;
    const acct = state.accounts[w.accountKey] || {};
    accounts[w.accountKey] = {
      provider: 'antigravity',
      hint: acct.hint || '',
      plan: w.plan || acct.plan || ''
    };
    windows.push({
      provider: 'antigravity',
      accountKey: w.accountKey,
      pool: w.pool,
      poolLabel: w.poolLabel || 'Gemini',
      kind: w.kind,
      windowMin: w.windowMin,
      startSec: w.startSec,
      resetSec: w.resetSec,
      plan: w.plan || acct.plan || '',
      source: w.source,
      observedAtSec: w.observedAtSec || w.startSec,
      pts: w.pts.map(([dt, u]) => [dt, u]),
      tokens: 0,
      cost: 0,
      messages: 0
    });
  }

  attributeAgyWindowUsage(windows, { ...options, stateDir });
  return { accounts, windows };
}

// --- Validation, Content Hashing, Delta Filtering & Budget Trimming ---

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

function hashWindowEntry(w, accountHint = '') {
  const sig = JSON.stringify([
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
  ]);
  return crypto.createHash('sha256').update(sig).digest('base64url').slice(0, 16);
}

function getAckedHash(ackedWindowHashes, key) {
  if (!ackedWindowHashes) return undefined;
  return ackedWindowHashes instanceof Map ? ackedWindowHashes.get(key) : ackedWindowHashes[key];
}

function trimQuotaWindowsToBudget(payload, maxBytes, collectWindowHashes) {
  const allAccounts = payload.accounts || {};
  let windows = payload.windows.slice();

  // Enforce hard server request window cap (128), keeping newest resetSec windows
  if (windows.length > MAX_WINDOWS_PER_REQ) {
    const dropped = windows.slice(0, windows.length - MAX_WINDOWS_PER_REQ);
    if (collectWindowHashes instanceof Map) {
      for (const w of dropped) collectWindowHashes.delete(windowIdentityKey(w));
    }
    windows = windows.slice(windows.length - MAX_WINDOWS_PER_REQ);
  }

  // Filter accounts to those referenced by remaining windows (and enforce 64-account cap)
  const buildReferencedAccounts = (winList) => {
    const out = {};
    const keptKeys = new Set();
    // Walk newest-first so if >64 accounts ever exist, newest windows' accounts win
    for (let i = winList.length - 1; i >= 0; i -= 1) {
      const k = winList[i].accountKey;
      if (keptKeys.has(k)) continue;
      if (keptKeys.size >= MAX_ACCOUNTS_PER_REQ) continue;
      keptKeys.add(k);
      const meta = allAccounts[k] || {};
      out[k] = {
        provider: winList[i].provider,
        hint: String(meta.hint || '').slice(0, 80),
        plan: cleanLabel(meta.plan || winList[i].plan || '', '')
      };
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

  // Sort oldest -> newest by resetSec so newest windows survive any budget trimming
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
    const digest = hashWindowEntry(w, rawCollected.accounts[w.accountKey]?.hint || '');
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
  agyAccountKey,
  codexAccountKey,
  maskEmailHint,
  preferBetterHint,
  decodeJwtPayload,
  classifyCodexWindowMin,
  formatCodexPlan,
  normalizeCodexPool,
  normalizeAgyPool,
  classifyAgyModelPool,
  matchesAgyPool,
  normalizePoints,
  parseDurationSec,
  parseLog429File,
  readCodexAuth,
  scanCodexQuotaWindows,
  resolveIdeFallbackEmail,
  extractAgyWindowsFromSnapshot,
  collectAgyQuotaWindows,
  windowIdentityKey,
  hashWindowEntry,
  trimQuotaWindowsToBudget,
  collectQuotaWindowsPayload,
  resetMemoryCaches
};
