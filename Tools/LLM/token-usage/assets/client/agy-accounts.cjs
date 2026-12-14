'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const HASH_SALT = 'token-usage-agy-v1:';
const ACCOUNT_KEY_RE = /^agy_[0-9a-f]{12}$/;
const CODEX_KEY_RE = /^codex_[0-9a-f]{12}$/;
const MERGED_ACCOUNT_KEY_RE = /^(?:agy|codex)_[0-9a-f]{12}$/;
const FULL_DOMAIN_MASK_RE = /^[a-z0-9._%+-]{0,2}\*{3}[a-z0-9._%+-]{0,2}@[a-z0-9.-]+\.[a-z]{2,}$/;
const LEGACY_MASKED_HINT_RE = /@[^\s@]*\*{3}$/;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const CLI_LOG_FILE_RE = /^cli-(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.log$/;
const AUTH_EMAIL_RE = /(?:applyAuthResult:\s*email=|authenticated successfully as\s+)([^\s,;"'<>]+)/;
const CONV_LINE_MARKERS = [
  'Resuming conversation ',
  'Streaming conversation ',
  'Sending user message to conversation ',
  'Forwarding user message to conversation ',
  'Starting conversation update stream for ',
  'Created conversation ',
  'Starting new conversation ',
  'GetConversationDetail: found conversation ',
  'conversation_manager.go'
];
const MAX_RECORD_BYTES = 16 * 1024 * 1024;
const MAX_TIMELINE_EVENTS = 5000;
const AUTH_WATCH_INTERVAL_MS = 30_000;
const SOURCE_REDISCOVER_INTERVAL_MS = 5 * 60 * 1000;
const SCAN_MEMO_TTL_MS = 15_000;
const DEFAULT_TIME_ZONE = 'Asia/Shanghai';
const CACHE_VERSION = 2;
const TIMELINE_VERSION = 1;
const MAX_DATE_BUCKET_ENTRIES = 8192;

let sqliteModule;
function loadSqlite() {
  if (sqliteModule !== undefined) return sqliteModule;
  try {
    sqliteModule = require('node:sqlite');
  } catch {
    sqliteModule = null;
  }
  return sqliteModule;
}

const syncSleepBuf = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(syncSleepBuf, 0, 0, ms); } catch {}
}

function normalizeEmail(raw) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim().toLowerCase().replace(/^<|>$/g, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return '';
  if (value.endsWith('@googlemail.com')) value = value.slice(0, -15) + '@gmail.com';
  return value;
}

function accountKeyForEmail(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return '';
  return 'agy_' + crypto.createHash('sha256').update(HASH_SALT + normalized).digest('hex').slice(0, 12);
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

function compactRespId(respId) {
  if (!respId) return '';
  return crypto.createHash('sha256').update(String(respId)).digest('base64url').slice(0, 10);
}

function expandHome(rawPath, homeDir) {
  const value = String(rawPath || '').trim();
  if (!value) return '';
  if (value === '~') return homeDir;
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homeDir, value.slice(2));
  return path.resolve(value);
}

function safeRealpath(target) {
  try {
    return fs.realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

function fileStamp(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return '';
  }
}

function databaseStamp(dbPath) {
  const main = fileStamp(dbPath);
  if (!main) return '';
  try {
    const walStat = fs.statSync(`${dbPath}-wal`);
    if (walStat.size > 0) return `${main}|${walStat.size}:${walStat.mtimeMs}`;
  } catch {}
  return main;
}

function uniqueExistingDirs(candidates) {
  const seen = new Set();
  const result = [];
  for (const dir of candidates) {
    if (!dir) continue;
    try {
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
      const real = safeRealpath(dir);
      if (seen.has(real)) continue;
      seen.add(real);
      result.push(real);
    } catch {}
  }
  return result;
}

function uniqueExistingFiles(candidates) {
  const seen = new Set();
  const result = [];
  for (const file of candidates) {
    if (!file) continue;
    try {
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
      const real = safeRealpath(file);
      if (seen.has(real)) continue;
      seen.add(real);
      result.push(real);
    } catch {}
  }
  return result;
}

function hasNonEmptyIdeSessions(tokscaleDir) {
  try {
    const sessionsDir = path.join(tokscaleDir, 'antigravity-cache', 'sessions');
    if (!fs.existsSync(sessionsDir) || !fs.statSync(sessionsDir).isDirectory()) return false;
    return fs.readdirSync(sessionsDir).length > 0;
  } catch {
    return false;
  }
}

function tokscaleConfigDirs({ homeDir, env, platform }) {
  const dirs = [];
  if (typeof env.TOKSCALE_CONFIG_DIR === 'string' && env.TOKSCALE_CONFIG_DIR.trim()) {
    const customDir = expandHome(env.TOKSCALE_CONFIG_DIR, homeDir);
    if (customDir) {
      if (hasNonEmptyIdeSessions(customDir)) {
        return uniqueExistingDirs([customDir]);
      }
      dirs.push(customDir);
    }
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
    dirs.push(path.join(appData, 'tokscale'));
  } else if (platform === 'darwin') {
    dirs.push(path.join(homeDir, '.config', 'tokscale'));
    dirs.push(path.join(homeDir, 'Library', 'Application Support', 'tokscale'));
  } else {
    const xdg = typeof env.XDG_CONFIG_HOME === 'string' && path.isAbsolute(env.XDG_CONFIG_HOME)
      ? env.XDG_CONFIG_HOME : path.join(homeDir, '.config');
    dirs.push(path.join(xdg, 'tokscale'));
  }
  return uniqueExistingDirs(dirs);
}

function ideStatePaths({ homeDir, env, platform }) {
  const candidates = [];
  if (typeof env.TOKEN_MONITOR_AGY_IDE_STATE === 'string' && env.TOKEN_MONITOR_AGY_IDE_STATE.trim()) {
    for (const part of env.TOKEN_MONITOR_AGY_IDE_STATE.split(/[,;]/)) {
      const p = expandHome(part, homeDir);
      if (p) candidates.push(p);
    }
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
    candidates.push(path.join(appData, 'Antigravity', 'User', 'globalStorage', 'state.vscdb'));
    candidates.push(path.join(appData, 'Antigravity', 'app_storage.json'));
  } else if (platform === 'darwin') {
    const appSupport = path.join(homeDir, 'Library', 'Application Support', 'Antigravity');
    candidates.push(path.join(appSupport, 'User', 'globalStorage', 'state.vscdb'));
    candidates.push(path.join(appSupport, 'app_storage.json'));
  } else {
    const xdg = typeof env.XDG_CONFIG_HOME === 'string' && path.isAbsolute(env.XDG_CONFIG_HOME)
      ? env.XDG_CONFIG_HOME : path.join(homeDir, '.config');
    candidates.push(path.join(xdg, 'Antigravity', 'User', 'globalStorage', 'state.vscdb'));
    candidates.push(path.join(xdg, 'Antigravity', 'app_storage.json'));
  }
  return uniqueExistingFiles(candidates);
}

function discoverAgySources(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const homeDir = options.homeDir || os.homedir();
  const primaryGemini = typeof env.GEMINI_CLI_HOME === 'string' && env.GEMINI_CLI_HOME.trim()
    ? expandHome(env.GEMINI_CLI_HOME, homeDir)
    : path.join(homeDir, '.gemini');

  const extraHomes = [];
  if (typeof env.TOKEN_MONITOR_AGY_HOMES === 'string' && env.TOKEN_MONITOR_AGY_HOMES.trim()) {
    for (const part of env.TOKEN_MONITOR_AGY_HOMES.split(/[,;]/)) {
      const expanded = expandHome(part, homeDir);
      if (expanded) extraHomes.push(expanded);
    }
  }
  // Auto-discover sibling multi-profile home directories such as ~/.agy2-home
  try {
    for (const entry of fs.readdirSync(homeDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (!/^\.agy[^/\\]*-home$/i.test(entry.name)) continue;
      const candidate = path.join(homeDir, entry.name);
      if (fs.existsSync(path.join(candidate, '.gemini', 'antigravity-cli'))) {
        extraHomes.push(candidate);
      }
    }
  } catch {}

  const geminiRoots = [primaryGemini];
  for (const extra of extraHomes) {
    if (fs.existsSync(path.join(extra, 'antigravity-cli'))) {
      geminiRoots.push(extra);
    } else {
      geminiRoots.push(path.join(extra, '.gemini'));
    }
  }
  const uniqueGeminiRoots = uniqueExistingDirs(geminiRoots);

  const cliLogDirs = uniqueExistingDirs(uniqueGeminiRoots.map((root) => path.join(root, 'antigravity-cli', 'log')));
  const cliConvDirs = uniqueExistingDirs(uniqueGeminiRoots.map((root) => path.join(root, 'antigravity-cli', 'conversations')));
  const cliOauthFiles = uniqueExistingFiles(uniqueGeminiRoots.flatMap((root) => [
    path.join(root, 'antigravity-cli', 'antigravity-oauth-token'),
    path.join(root, 'jetski-standalone-oauth-token')
  ]));
  const ideStates = ideStatePaths({ homeDir, env, platform });
  const ideCacheDirs = uniqueExistingDirs(tokscaleConfigDirs({ homeDir, env, platform })
    .map((dir) => path.join(dir, 'antigravity-cache', 'sessions')));

  return { homeDir, geminiRoots: uniqueGeminiRoots, cliLogDirs, cliConvDirs, cliOauthFiles, ideStates, ideCacheDirs };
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

function readOauthEmail(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return normalizeEmail(data?.id_token_email || data?.email || '');
  } catch {
    return '';
  }
}

function readIdeStateEmail(file) {
  if (typeof file === 'string' && file.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!parsed || typeof parsed !== 'object') return '';
      let authStatusEmail = '';
      if (typeof parsed.antigravityAuthStatus === 'string') {
        try { authStatusEmail = JSON.parse(parsed.antigravityAuthStatus)?.email || ''; } catch {}
      } else if (parsed.antigravityAuthStatus && typeof parsed.antigravityAuthStatus === 'object') {
        authStatusEmail = parsed.antigravityAuthStatus.email || '';
      }
      const raw = parsed['agy.onboarding.lastLoginUsername']
        || authStatusEmail
        || parsed.email
        || '';
      return normalizeEmail(raw);
    } catch {
      return '';
    }
  }
  const sqlite = loadSqlite();
  if (!sqlite) return '';
  let db;
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true });
    try { db.exec('PRAGMA busy_timeout=250; PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;'); } catch {}
    const row = db.prepare("SELECT value FROM ItemTable WHERE key = 'antigravityAuthStatus'").get();
    if (!row?.value) return '';
    const parsed = JSON.parse(String(row.value));
    return normalizeEmail(parsed?.email || '');
  } catch {
    return '';
  } finally {
    try { db?.close(); } catch {}
  }
}

function defaultStateDir(options = {}) {
  if (options.stateDir) return options.stateDir;
  if (typeof options.env?.TOKEN_MONITOR_AGY_STATE_DIR === 'string' && options.env.TOKEN_MONITOR_AGY_STATE_DIR.trim()) {
    return path.resolve(options.env.TOKEN_MONITOR_AGY_STATE_DIR.trim());
  }
  return path.join(__dirname, 'state');
}

// Per-stateDir in-memory cache (eliminates warm JSON.parse & watcher disk churn)
const memStateByDir = new Map();
function getMemState(stateDir) {
  const key = path.resolve(stateDir);
  let state = memStateByDir.get(key);
  if (!state) {
    state = {
      timeline: null,
      timelineFileStamp: '',
      timelineDirtyOnDisk: false,
      cache: null,
      cacheFileStamp: '',
      cacheDirtyOnDisk: false,
      modelIndex: null,
      cacheGen: 0,
      lastScan: null
    };
    memStateByDir.set(key, state);
  }
  return state;
}

function timelineSignature(timeline) {
  const events = Array.isArray(timeline?.events) ? timeline.events : [];
  const lastEv = events.length > 0 ? events[events.length - 1] : null;
  const srcParts = [];
  for (const [k, v] of Object.entries(timeline?.sources || {})) {
    srcParts.push(`${k}=${v?.accountKey || ''}:${v?.hint || ''}`);
  }
  srcParts.sort();
  return `${timeline?.trackingSinceMs || 0}|${events.length}|${lastEv?.tsMs || 0}:${lastEv?.accountKey || ''}|${srcParts.join(',')}`;
}

function sourceStatWithWal(kind, filePath) {
  let mainStat;
  try { mainStat = fs.statSync(filePath); } catch { return null; }
  let mtimeMs = mainStat.mtimeMs;
  let size = mainStat.size;
  let stamp = `${mainStat.size}:${mainStat.mtimeMs}`;
  if (kind === 'ide' && !String(filePath).toLowerCase().endsWith('.json')) {
    try {
      const walStat = fs.statSync(`${filePath}-wal`);
      if (walStat.size > 0) {
        stamp = `${stamp}|${walStat.size}:${walStat.mtimeMs}`;
        if (walStat.mtimeMs > mtimeMs) mtimeMs = walStat.mtimeMs;
      }
    } catch {}
  }
  return { mtimeMs, size, stamp };
}

function latestIdeEvent(timeline) {
  const events = Array.isArray(timeline?.events) ? timeline.events : [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i];
    if (ev && ev.kind === 'ide' && ACCOUNT_KEY_RE.test(ev.accountKey || '')) return ev;
  }
  return null;
}

function loadOrInitTimeline(stateDir, mem, nowMs) {
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const diskStamp = fileStamp(timelineFile);
  let timeline = mem.timeline;
  if (!timeline || mem.timelineFileStamp !== diskStamp) {
    timeline = diskStamp ? readJsonSafe(timelineFile, null) : null;
    if (!timeline || timeline.version !== TIMELINE_VERSION || !Array.isArray(timeline.events)) {
      timeline = {
        version: TIMELINE_VERSION,
        trackingSinceMs: nowMs,
        sources: {},
        events: []
      };
    }
    if (!timeline.sources || typeof timeline.sources !== 'object') {
      timeline.sources = {};
    }
    mem.timeline = timeline;
    mem.timelineFileStamp = diskStamp;
    mem.timelineDirtyOnDisk = false;
  }
  return { timeline, timelineFile, diskStamp };
}

function upgradeTimelineLegacyHints(timeline, accountKey, hint) {
  if (!accountKey || !hint || !isFullDomainMaskedHint(hint)) return false;
  let upgraded = false;
  for (const ev of timeline.events || []) {
    if (ev && ev.accountKey === accountKey && isStrictlyBetterHint(hint, ev.hint)) {
      ev.hint = hint;
      upgraded = true;
    }
  }
  for (const src of Object.values(timeline.sources || {})) {
    if (src && src.accountKey === accountKey && isStrictlyBetterHint(hint, src.hint)) {
      src.hint = hint;
      upgraded = true;
    }
  }
  return upgraded;
}

function sampleAuthSources(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const sources = options.sources || discoverAgySources(options);
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const { timeline, timelineFile, diskStamp } = loadOrInitTimeline(stateDir, mem, nowMs);

  let persistDirty = !diskStamp;

  // Prioritize IDE state files by freshest mtimeMs descending (preferring .json on equal mtime)
  // so Antigravity 2.0 app_storage.json wins over stale legacy 1.x state.vscdb.
  const ideCandidates = [];
  for (const filePath of sources.ideStates || []) {
    const info = sourceStatWithWal('ide', filePath);
    if (!info) continue;
    ideCandidates.push({
      filePath,
      info,
      isJson: String(filePath).toLowerCase().endsWith('.json') ? 1 : 0
    });
  }
  if (ideCandidates.length > 1) {
    ideCandidates.sort((a, b) => (b.info.mtimeMs - a.info.mtimeMs) || (b.isJson - a.isJson));
  }

  for (let i = 0; i < ideCandidates.length; i += 1) {
    const { filePath, info } = ideCandidates[i];
    const prev = timeline.sources[filePath];
    const needsHintUpgrade = Boolean(prev && isUpgradeableHint(prev.hint));
    const stampUnchanged = Boolean(
      prev && (prev.stamp ? prev.stamp === info.stamp : (prev.mtimeMs === info.mtimeMs && prev.size === info.size))
    );

    if (stampUnchanged && !needsHintUpgrade) {
      if (prev.accountKey && ACCOUNT_KEY_RE.test(prev.accountKey)) {
        break;
      }
      continue;
    }

    const email = readIdeStateEmail(filePath);
    const accountKey = accountKeyForEmail(email);
    if (!accountKey) {
      if (prev?.accountKey && ACCOUNT_KEY_RE.test(prev.accountKey)) {
        // Keep previous valid state on transient mid-write truncation without falling back to stale files.
        break;
      }
      continue;
    }

    const hint = maskEmailHint(email);
    const changed = Boolean(!prev || prev.accountKey !== accountKey);
    const prevHintForAccount = prev && prev.accountKey === accountKey ? (prev.hint || '') : '';
    const resolvedHint = preferBetterHint(hint, prevHintForAccount);
    const hintChanged = Boolean(resolvedHint && prev && prev.accountKey === accountKey && prev.hint !== resolvedHint);
    timeline.sources[filePath] = {
      kind: 'ide',
      mtimeMs: info.mtimeMs,
      size: info.size,
      stamp: info.stamp,
      accountKey,
      hint: resolvedHint,
      observedAtMs: nowMs
    };
    if (upgradeTimelineLegacyHints(timeline, accountKey, hint)) {
      persistDirty = true;
    }
    if (changed) {
      persistDirty = true;
      const latestIde = latestIdeEvent(timeline);
      if (!latestIde || latestIde.accountKey !== accountKey) {
        const eventTs = prev ? Math.min(nowMs, Math.max(info.mtimeMs, prev.observedAtMs || 0)) : nowMs;
        timeline.events.push({ tsMs: eventTs, kind: 'ide', source: path.basename(filePath), accountKey, hint: resolvedHint });
        if (timeline.events.length > MAX_TIMELINE_EVENTS) {
          timeline.events = timeline.events.slice(-MAX_TIMELINE_EVENTS);
        }
      }
    } else if (hintChanged) {
      persistDirty = true;
    }
    break;
  }

  const checkCliSource = (filePath) => {
    const info = sourceStatWithWal('cli', filePath);
    if (!info) return;
    const prev = timeline.sources[filePath];
    const needsHintUpgrade = Boolean(prev && isUpgradeableHint(prev.hint));
    if (prev && !needsHintUpgrade) {
      if (prev.stamp ? prev.stamp === info.stamp : (prev.mtimeMs === info.mtimeMs && prev.size === info.size)) {
        return;
      }
    }
    const email = readOauthEmail(filePath);
    const accountKey = accountKeyForEmail(email);
    const hint = maskEmailHint(email);
    const changed = Boolean(accountKey && (!prev || prev.accountKey !== accountKey));
    const prevHintForAccount = prev && (!accountKey || prev.accountKey === accountKey) ? (prev.hint || '') : '';
    const resolvedHint = preferBetterHint(hint, prevHintForAccount);
    const hintChanged = Boolean(resolvedHint && prev && prev.accountKey === accountKey && prev.hint !== resolvedHint);
    timeline.sources[filePath] = {
      kind: 'cli',
      mtimeMs: info.mtimeMs,
      size: info.size,
      stamp: info.stamp,
      accountKey: accountKey || prev?.accountKey || '',
      hint: resolvedHint,
      observedAtMs: nowMs
    };
    if (upgradeTimelineLegacyHints(timeline, accountKey, hint)) {
      persistDirty = true;
    }
    if (changed) {
      persistDirty = true;
      const eventTs = prev ? Math.min(nowMs, Math.max(info.mtimeMs, prev.observedAtMs || 0)) : nowMs;
      timeline.events.push({ tsMs: eventTs, kind: 'cli', source: path.basename(filePath), accountKey, hint: resolvedHint });
      if (timeline.events.length > MAX_TIMELINE_EVENTS) {
        timeline.events = timeline.events.slice(-MAX_TIMELINE_EVENTS);
      }
    } else if (hintChanged) {
      persistDirty = true;
    }
  };

  for (const file of sources.cliOauthFiles || []) checkCliSource(file);

  if (persistDirty) mem.timelineDirtyOnDisk = true;
  if (mem.timelineDirtyOnDisk && options.persist !== false) {
    try {
      writeJsonAtomic(timelineFile, timeline);
      mem.timelineFileStamp = fileStamp(timelineFile);
      mem.timelineDirtyOnDisk = false;
    } catch {}
  }
  return timeline;
}

function recordObservedIdeAccount(options = {}) {
  const normalized = normalizeEmail(options.email || '');
  const accountKey = accountKeyForEmail(normalized);
  if (!accountKey) return null;

  const nowMs = options.nowMs ?? Date.now();
  const sourceLabel = String(options.source || 'rpc').trim() || 'rpc';
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const { timeline, timelineFile, diskStamp } = loadOrInitTimeline(stateDir, mem, nowMs);

  let persistDirty = !diskStamp;
  const sourceKey = 'rpc:antigravity';
  const prev = timeline.sources[sourceKey];
  const hint = maskEmailHint(normalized);
  const prevHintForAccount = prev && prev.accountKey === accountKey ? (prev.hint || '') : '';
  const resolvedHint = preferBetterHint(hint, prevHintForAccount);
  const sourceChanged = !prev || prev.accountKey !== accountKey || prev.hint !== resolvedHint;
  const latestIde = latestIdeEvent(timeline);
  const eventNeeded = !latestIde || latestIde.accountKey !== accountKey;

  if (sourceChanged || eventNeeded) {
    persistDirty = true;
  }

  timeline.sources[sourceKey] = {
    kind: 'ide',
    mtimeMs: nowMs,
    size: 0,
    stamp: `${sourceLabel}:${accountKey}`,
    accountKey,
    hint: resolvedHint,
    observedAtMs: nowMs
  };

  if (upgradeTimelineLegacyHints(timeline, accountKey, hint)) {
    persistDirty = true;
  }

  if (eventNeeded) {
    timeline.events.push({
      tsMs: nowMs,
      kind: 'ide',
      source: sourceLabel,
      accountKey,
      hint: resolvedHint
    });
    if (timeline.events.length > MAX_TIMELINE_EVENTS) {
      timeline.events = timeline.events.slice(-MAX_TIMELINE_EVENTS);
    }
  }

  if (persistDirty) mem.timelineDirtyOnDisk = true;
  const persisted = Boolean(mem.timelineDirtyOnDisk && options.persist !== false);
  if (persisted) {
    try {
      writeJsonAtomic(timelineFile, timeline);
      mem.timelineFileStamp = fileStamp(timelineFile);
      mem.timelineDirtyOnDisk = false;
    } catch {}
  }

  return { accountKey, hint: resolvedHint, changed: eventNeeded, persisted, timeline };
}

// --- Zero-alloc numeric varint protobuf scanner (matches tokscale & sessionDetail.js) ---
function utf8Slice(buf, start, end) {
  if (end <= start) return '';
  return Buffer.from(buf.buffer, buf.byteOffset + start, end - start).toString('utf8');
}

function scanProto(buf, start, end, onField) {
  let offset = start;
  while (offset < end) {
    let b = buf[offset++];
    let tag;
    if (b < 128) {
      tag = b;
    } else {
      tag = b & 0x7f;
      let mult = 128;
      let count = 1;
      while (true) {
        if (offset >= end || count >= 5) return;
        b = buf[offset++];
        tag += (b & 0x7f) * mult;
        mult *= 128;
        count += 1;
        if (b < 128) break;
      }
    }
    const wire = tag % 8;
    const num = Math.floor(tag / 8);
    if (num < 1 || num > 0x1fffffff) return;

    if (wire === 0) {
      if (offset >= end) return;
      b = buf[offset++];
      let val;
      if (b < 128) {
        val = b;
      } else {
        val = b & 0x7f;
        let mult = 128;
        let count = 1;
        let overflow = false;
        while (true) {
          if (offset >= end || count >= 10) return;
          b = buf[offset++];
          if (count < 7) {
            val += (b & 0x7f) * mult;
            mult *= 128;
          } else if (count === 7) {
            if (b > 0x0f) overflow = true;
            else val += b * 562949953421312;
          } else {
            if (count === 9 && b > 1) return;
            overflow = true;
          }
          count += 1;
          if (b < 128) break;
        }
        if (overflow) val = -1;
      }
      onField(num, 0, val, 0, 0);
    } else if (wire === 2) {
      if (offset >= end) return;
      b = buf[offset++];
      let size;
      if (b < 128) {
        size = b;
      } else {
        size = b & 0x7f;
        let mult = 128;
        let count = 1;
        let overflow = false;
        while (true) {
          if (offset >= end || count >= 10) return;
          b = buf[offset++];
          if (count < 7) {
            size += (b & 0x7f) * mult;
            mult *= 128;
          } else {
            if (count === 9 && b > 1) return;
            overflow = true;
          }
          count += 1;
          if (b < 128) break;
        }
        if (overflow) return;
      }
      if (size < 0 || offset + size > end) return;
      onField(num, 2, size, offset, offset + size);
      offset += size;
    } else if (wire === 1) {
      if (offset + 8 > end) return;
      offset += 8;
    } else if (wire === 5) {
      if (offset + 4 > end) return;
      offset += 4;
    } else {
      return;
    }
  }
}

function readPackedVarintsInto(buf, start, end, out) {
  let offset = start;
  while (offset < end) {
    let b = buf[offset++];
    let val;
    if (b < 128) {
      val = b;
    } else {
      val = b & 0x7f;
      let mult = 128;
      let count = 1;
      let overflow = false;
      while (true) {
        if (offset >= end || count >= 10) return;
        b = buf[offset++];
        if (count < 7) {
          val += (b & 0x7f) * mult;
          mult *= 128;
        } else if (count === 7) {
          if (b > 0x0f) overflow = true;
          else val += b * 562949953421312;
        } else {
          if (count === 9 && b > 1) return;
          overflow = true;
        }
        count += 1;
        if (b < 128) break;
      }
      if (overflow) val = -1;
    }
    if (val >= 0) out.push(val);
  }
}

function safeNonNeg(val) {
  return val >= 0 ? val : 0;
}

function readStepTimestampMs(metadataBytes) {
  if (!(metadataBytes instanceof Uint8Array) || !metadataBytes.length) return 0;
  let result = 0;
  scanProto(metadataBytes, 0, metadataBytes.length, (fn, wire, _val, s, e) => {
    if (result || fn !== 1 || wire !== 2) return;
    scanProto(metadataBytes, s, e, (sfn, swire, sval) => {
      if (!result && sfn === 1 && swire === 0 && sval >= 1_500_000_000 && sval <= 2_500_000_000) {
        result = sval * 1000;
      }
    });
  });
  return result;
}

function readTrajectoryTimestampMs(blobBytes) {
  if (!(blobBytes instanceof Uint8Array) || !blobBytes.length) return 0;
  let result = 0;
  scanProto(blobBytes, 0, blobBytes.length, (fn, wire, _val, s, e) => {
    if (result || fn !== 2 || wire !== 2) return;
    scanProto(blobBytes, s, e, (sfn, swire, sval) => {
      if (!result && sfn === 1 && swire === 0 && sval >= 1_500_000_000 && sval <= 2_500_000_000) {
        result = sval * 1000;
      }
    });
  });
  return result;
}

function parseGenMetadataRow(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return null;
  let modelStart = -1;
  let modelEnd = -1;
  const linkedSteps = [];
  scanProto(bytes, 0, bytes.length, (fn, wire, val, s, e) => {
    if (fn === 1 && wire === 2) { modelStart = s; modelEnd = e; }
    else if (fn === 2 && wire === 0) linkedSteps.push(safeNonNeg(val));
    else if (fn === 2 && wire === 2) readPackedVarintsInto(bytes, s, e, linkedSteps);
  });
  if (modelStart < 0) return null;

  let usageStart = -1;
  let usageEnd = -1;
  let modelId = '';
  let rootCascadeId = '';
  let trajectorySource = '';
  let lastStepIndex = -1;
  let genTsMs = 0;

  scanProto(bytes, modelStart, modelEnd, (fn, wire, _val, s, e) => {
    if (fn === 4 && wire === 2) {
      usageStart = s;
      usageEnd = e;
    } else if (fn === 19 && wire === 2) {
      modelId = utf8Slice(bytes, s, e).trim();
    } else if (fn === 9 && wire === 2) {
      scanProto(bytes, s, e, (sfn, swire, _sval, ss, se) => {
        if (sfn === 4 && swire === 2) {
          scanProto(bytes, ss, se, (tsFn, tsWire, tsVal) => {
            if (tsFn === 1 && tsWire === 0 && tsVal >= 1_500_000_000 && tsVal <= 2_500_000_000) {
              genTsMs = tsVal * 1000;
            }
          });
        }
      });
    } else if (fn === 20 && wire === 2) {
      let kStart = -1, kEnd = -1, vStart = -1, vEnd = -1;
      scanProto(bytes, s, e, (kvFn, kvWire, _kvVal, ks, ke) => {
        if (kvFn === 1 && kvWire === 2) { kStart = ks; kEnd = ke; }
        else if (kvFn === 2 && kvWire === 2) { vStart = ks; vEnd = ke; }
      });
      if (kStart < 0 || vStart < 0) return;
      const kLen = kEnd - kStart;
      // Fast length check before decoding utf8
      if (kLen === 15 || kLen === 17) {
        const k = utf8Slice(bytes, kStart, kEnd);
        if (k === 'root_cascade_id') {
          const v = utf8Slice(bytes, vStart, vEnd);
          if (UUID_RE.test(v)) rootCascadeId = v.toLowerCase();
        } else if (k === 'trajectory_source') {
          trajectorySource = utf8Slice(bytes, vStart, vEnd);
        } else if (k === 'last_step_index') {
          const parsed = Number(utf8Slice(bytes, vStart, vEnd));
          if (Number.isInteger(parsed) && parsed >= 0) lastStepIndex = parsed;
        }
      }
    }
  });
  if (usageStart < 0) return null;

  let input = 0;
  let outputRaw = 0;
  let cacheWrite = 0;
  let cacheRead = 0;
  let reasoning = 0;
  let completion = 0;
  let responseId = '';

  scanProto(bytes, usageStart, usageEnd, (fn, wire, val, s, e) => {
    if (wire === 0) {
      if (fn === 2) input = safeNonNeg(val);
      else if (fn === 3) outputRaw = safeNonNeg(val);
      else if (fn === 4) cacheWrite = safeNonNeg(val);
      else if (fn === 5) cacheRead = safeNonNeg(val);
      else if (fn === 9) reasoning = safeNonNeg(val);
      else if (fn === 10) completion = safeNonNeg(val);
    } else if (fn === 11 && wire === 2) {
      responseId = utf8Slice(bytes, s, e).trim();
    }
  });

  const output = Math.max(outputRaw, completion + reasoning);
  const total = input + output + cacheRead + cacheWrite;
  if (!total || !Number.isSafeInteger(total)) return null;

  return {
    responseId,
    modelId: modelId || 'unknown',
    rootCascadeId,
    isCli: trajectorySource ? trajectorySource.includes('CLI') : true,
    linkedSteps,
    lastStepIndex,
    genTsMs,
    input,
    output,
    cacheRead,
    cacheWrite
  };
}

// --- Fast CLI log parser ---
function parseGlogTs(line, fileYear, fileMonth) {
  if (line.length < 14) return 0;
  const c0 = line.charCodeAt(0);
  if (c0 !== 73 && c0 !== 87 && c0 !== 69 && c0 !== 70) return 0; // I, W, E, F
  if (line.charCodeAt(5) !== 32 || line.charCodeAt(8) !== 58 || line.charCodeAt(11) !== 58) return 0;
  const d1 = line.charCodeAt(1) - 48, d2 = line.charCodeAt(2) - 48;
  const d3 = line.charCodeAt(3) - 48, d4 = line.charCodeAt(4) - 48;
  const d6 = line.charCodeAt(6) - 48, d7 = line.charCodeAt(7) - 48;
  const d9 = line.charCodeAt(9) - 48, d10 = line.charCodeAt(10) - 48;
  const d12 = line.charCodeAt(12) - 48, d13 = line.charCodeAt(13) - 48;
  if ((d1 | d2 | d3 | d4 | d6 | d7 | d9 | d10 | d12 | d13) < 0
    || d1 > 9 || d2 > 9 || d3 > 9 || d4 > 9
    || d6 > 9 || d7 > 9 || d9 > 9 || d10 > 9 || d12 > 9 || d13 > 9) return 0;
  const mo = d1 * 10 + d2;
  const da = d3 * 10 + d4;
  const hh = d6 * 10 + d7;
  const mm = d9 * 10 + d10;
  const ss = d12 * 10 + d13;
  const yr = (fileMonth === 12 && mo === 1) ? fileYear + 1
    : (fileMonth === 1 && mo === 12) ? fileYear - 1 : fileYear;
  const ts = new Date(yr, mo - 1, da, hh, mm, ss).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function parseCliLogFile(filePath) {
  const base = path.basename(filePath);
  const fnMatch = CLI_LOG_FILE_RE.exec(base);
  if (!fnMatch) return { windows: [], accounts: {} };
  const fileYear = Number(fnMatch[1]);
  const fileMonth = Number(fnMatch[2]);

  const accounts = {};
  let currentAccount = '';
  let firstTs = 0;
  let lastTs = 0;
  let segmentIdx = 0;
  const openSegments = new Map();
  const completedSegments = [];

  let lastConvKey = '';
  const closeAllSegments = (endTs) => {
    for (const [k, seg] of openSegments.entries()) {
      if (endTs && (openSegments.size === 1 || k === lastConvKey) && (!seg.endTs || endTs > seg.endTs)) {
        seg.endTs = endTs;
      }
      completedSegments.push(seg);
    }
    openSegments.clear();
    lastConvKey = '';
  };

  let text;
  try { text = fs.readFileSync(filePath, 'utf8'); } catch { return { windows: [], accounts: {} }; }

  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const ts = parseGlogTs(lines[i], fileYear, fileMonth);
    if (ts) { firstTs = ts; lastTs = ts; break; }
  }

  let lastScannedTsIdx = -1;
  const resolveNearestTs = (idx) => {
    const direct = parseGlogTs(lines[idx], fileYear, fileMonth);
    if (direct) {
      if (!firstTs) firstTs = direct;
      lastTs = direct;
      lastScannedTsIdx = idx;
      return direct;
    }
    for (let j = idx - 1; j > lastScannedTsIdx && j >= 0; j -= 1) {
      const prev = parseGlogTs(lines[j], fileYear, fileMonth);
      if (prev) {
        if (!firstTs) firstTs = prev;
        lastTs = prev;
        lastScannedTsIdx = idx;
        return prev;
      }
    }
    return lastTs || firstTs;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const hasAuth = line.includes('applyAuthResult:') || line.includes('authenticated successfully as ');
    const hasConvHint = line.includes('conversation');
    if (!hasAuth && !hasConvHint) continue;

    let ts = 0;
    let tsResolved = false;
    const getTs = () => {
      if (!tsResolved) { ts = resolveNearestTs(i); tsResolved = true; }
      return ts;
    };

    if (hasAuth) {
      const am = AUTH_EMAIL_RE.exec(line);
      if (am) {
        const email = normalizeEmail(am[1]);
        const key = accountKeyForEmail(email);
        if (key) {
          const t = getTs();
          const hint = maskEmailHint(email);
          accounts[key] = { hint, lastSeenMs: Math.max(accounts[key]?.lastSeenMs || 0, t || Date.now()) };
          if (!currentAccount) {
            currentAccount = key;
            for (const seg of openSegments.values()) {
              if (!seg.accountKey) seg.accountKey = key;
            }
          } else if (currentAccount !== key) {
            closeAllSegments(t);
            segmentIdx += 1;
            currentAccount = key;
          }
        }
      }
    }

    if (hasConvHint) {
      let matchedMarker = false;
      for (let m = 0; m < CONV_LINE_MARKERS.length; m += 1) {
        if (line.includes(CONV_LINE_MARKERS[m])) {
          matchedMarker = true;
          break;
        }
      }
      if (matchedMarker) {
        const cm = UUID_RE.exec(line);
        if (cm) {
          const convId = cm[0].toLowerCase();
          const t = getTs();
          const mapKey = `${convId}\0${segmentIdx}`;
          lastConvKey = mapKey;
          let seg = openSegments.get(mapKey);
          if (!seg) {
            seg = { convId, startTs: t, endTs: t, accountKey: currentAccount };
            openSegments.set(mapKey, seg);
          } else {
            if (t && (!seg.startTs || t < seg.startTs)) seg.startTs = t;
            if (t && (!seg.endTs || t > seg.endTs)) seg.endTs = t;
            if (currentAccount && !seg.accountKey) seg.accountKey = currentAccount;
          }
        }
      }
    }
  }

  let eofLastTs = lastTs;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const t = parseGlogTs(lines[i], fileYear, fileMonth);
    if (t) { eofLastTs = t; break; }
  }
  closeAllSegments(eofLastTs);

  const windows = [];
  for (const seg of completedSegments) {
    if (!seg.accountKey) continue;
    const startTs = (seg.startTs || firstTs || 0) - 60_000;
    const endTs = (seg.endTs || eofLastTs || seg.startTs || 0) + 120_000;
    windows.push([seg.convId, startTs, endTs, seg.accountKey]);
  }
  return { windows, accounts };
}

function parseConversationDb(filePath) {
  const sqlite = loadSqlite();
  if (!sqlite) return null;
  const convId = path.basename(filePath, '.db').toLowerCase();
  if (!UUID_RE.test(convId)) return [];
  let db;
  try {
    db = new sqlite.DatabaseSync(filePath, { readOnly: true });
    try { db.exec('PRAGMA busy_timeout=250; PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;'); } catch {}
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('gen_metadata', 'steps', 'trajectory_metadata_blob')").all().map((r) => r.name));
    if (!tables.has('gen_metadata')) return [];

    let fallbackTsMs = 0;
    try { fallbackTsMs = fs.statSync(filePath).mtimeMs; } catch {}
    if (tables.has('trajectory_metadata_blob')) {
      try {
        const trow = db.prepare('SELECT data FROM trajectory_metadata_blob WHERE length(data) <= ? LIMIT 1').get(MAX_RECORD_BYTES);
        const trajTs = readTrajectoryTimestampMs(trow?.data);
        if (trajTs) fallbackTsMs = trajTs;
      } catch {}
    }

    const stepTsMap = new Map();
    if (tables.has('steps')) {
      const hasMeta = db.prepare("SELECT 1 FROM pragma_table_info('steps') WHERE name = 'metadata' COLLATE NOCASE").get();
      if (hasMeta) {
        for (const row of db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL AND length(metadata) <= ?').iterate(MAX_RECORD_BYTES)) {
          const ts = readStepTimestampMs(row.metadata);
          if (ts) stepTsMap.set(row.idx, ts);
        }
      }
    }

    const records = [];
    for (const row of db.prepare('SELECT data FROM gen_metadata WHERE length(data) <= ? ORDER BY idx').iterate(MAX_RECORD_BYTES)) {
      const gen = parseGenMetadataRow(row.data);
      if (!gen) continue;
      let tsMs = gen.genTsMs;
      if (!tsMs && gen.linkedSteps.length > 0) {
        for (const sIdx of gen.linkedSteps) {
          const ts = stepTsMap.get(sIdx);
          if (ts && ts > tsMs) tsMs = ts;
        }
      }
      if (!tsMs && gen.lastStepIndex >= 0) {
        tsMs = stepTsMap.get(gen.lastStepIndex) || stepTsMap.get(gen.lastStepIndex + 1) || stepTsMap.get(gen.lastStepIndex - 1) || 0;
        if (!tsMs && stepTsMap.size > 0) {
          let bestIdx = -1;
          for (const [sIdx, sTs] of stepTsMap.entries()) {
            if (sIdx <= gen.lastStepIndex && sIdx > bestIdx) { bestIdx = sIdx; tsMs = sTs; }
          }
        }
      }
      if (!tsMs) tsMs = fallbackTsMs;

      records.push([
        gen.responseId || '',
        Math.round(tsMs),
        gen.modelId,
        gen.rootCascadeId && gen.rootCascadeId !== convId ? gen.rootCascadeId : '',
        gen.isCli ? 1 : 0,
        gen.input,
        gen.output,
        gen.cacheRead,
        gen.cacheWrite
      ]);
    }
    return records;
  } catch {
    return null;
  } finally {
    try { db?.close(); } catch {}
  }
}

function parseIdeCacheFile(filePath) {
  const base = path.basename(filePath);
  const cm = UUID_RE.exec(base);
  const convId = cm ? cm[0].toLowerCase() : base;
  const records = [];
  let text;
  try { text = fs.readFileSync(filePath, 'utf8'); } catch { return null; }
  for (const line of text.split('\n')) {
    if (!line || !line.trim()) continue;
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (obj.type === 'session_meta') continue;
    const input = Math.max(0, Number(obj.input) || 0);
    const output = Math.max(0, Number(obj.output) || 0);
    const cacheRead = Math.max(0, Number(obj.cacheRead) || 0);
    const cacheWrite = Math.max(0, Number(obj.cacheWrite) || 0);
    if (input + output + cacheRead + cacheWrite <= 0) continue;
    const tsMs = typeof obj.timestamp === 'number' ? obj.timestamp
      : typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : 0;
    const respId = String(obj.responseId || obj.messageId || '').trim();
    records.push([
      respId,
      Number.isFinite(tsMs) && tsMs > 0 ? Math.round(tsMs) : 0,
      String(obj.modelId || 'unknown'),
      '',
      0, // isCli = 0 (IDE)
      input,
      output,
      cacheRead,
      cacheWrite,
      convId
    ]);
  }
  return records;
}

// 15-minute UTC bucket memoization (lossless across every IANA timezone)
const dateFormatters = new Map();
const dateBucketCaches = new Map();
function localDateKey(tsMs, timeZone = DEFAULT_TIME_ZONE) {
  let bucketCache = dateBucketCaches.get(timeZone);
  if (!bucketCache) {
    bucketCache = new Map();
    dateBucketCaches.set(timeZone, bucketCache);
  }
  const bucket = Math.floor(tsMs / 900_000);
  let dateStr = bucketCache.get(bucket);
  if (dateStr !== undefined) return dateStr;
  let fmt = dateFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    dateFormatters.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(new Date(bucket * 900_000));
  let y = '', m = '', d = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
  }
  dateStr = `${y}-${m}-${d}`;
  if (bucketCache.size >= MAX_DATE_BUCKET_ENTRIES) bucketCache.clear();
  bucketCache.set(bucket, dateStr);
  return dateStr;
}

function matchCliWindow(windowsByConv, convId, tsMs) {
  const wins = windowsByConv.get(convId);
  if (!wins || wins.length === 0) return '';
  let exactSingle = '';
  let exactList = null;
  for (let i = 0; i < wins.length; i += 1) {
    const w = wins[i];
    if (tsMs >= w[0] && tsMs <= w[1]) {
      if (!exactSingle && !exactList) {
        exactSingle = w[2];
      } else {
        if (!exactList) {
          exactList = [];
          for (let j = 0; j < i; j += 1) {
            if (tsMs >= wins[j][0] && tsMs <= wins[j][1]) exactList.push(wins[j]);
          }
        }
        exactList.push(w);
      }
    }
  }
  if (exactList) {
    exactList.sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]) || b[0] - a[0]);
    return exactList[0][2];
  }
  if (exactSingle) return exactSingle;

  const firstAcct = wins[0][2];
  let allSame = true;
  for (let i = 1; i < wins.length; i += 1) {
    if (wins[i][2] !== firstAcct) { allSame = false; break; }
  }
  if (allSame) return firstAcct;

  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < wins.length; i += 1) {
    const w = wins[i];
    const dist = Math.min(Math.abs(tsMs - w[0]), Math.abs(tsMs - w[1]));
    if (dist < bestDist) {
      bestDist = dist;
      best = w;
    }
  }
  return best && bestDist <= 12 * 3600 * 1000 ? best[2] : '';
}

function extractIdeEvents(timeline) {
  if (!timeline || !Array.isArray(timeline.events)) return [];
  const out = [];
  for (let i = 0; i < timeline.events.length; i += 1) {
    const e = timeline.events[i];
    if (e && e.kind === 'ide' && ACCOUNT_KEY_RE.test(e.accountKey || '')) out.push(e);
  }
  return out;
}

function matchIdeTimeline(timeline, tsMs, prefilteredIdeEvents) {
  if (!timeline || !tsMs) return '';
  const ideEvents = prefilteredIdeEvents || extractIdeEvents(timeline);
  if (ideEvents.length === 0) return '';
  // Only attribute IDE generations at or after tracking began (with 5-minute startup grace)
  if (tsMs < (timeline.trackingSinceMs || 0) - 300_000) return '';
  let chosen = '';
  for (let i = 0; i < ideEvents.length; i += 1) {
    const ev = ideEvents[i];
    if (ev.tsMs <= tsMs + 120_000) chosen = ev.accountKey;
    else break;
  }
  return chosen || ideEvents[0].accountKey;
}

// --- Lossless v2 cache helpers ---
function internModel(cache, modelIndex, model) {
  const m = String(model || 'unknown').slice(0, 160);
  let idx = modelIndex.get(m);
  if (idx === undefined) {
    idx = cache.models.length;
    cache.models.push(m);
    modelIndex.set(m, idx);
  }
  return idx;
}

function encodeDbCacheEntry(cache, modelIndex, records, stamp) {
  let sharedRoot = undefined;
  let uniformRoot = true;
  for (let i = 0; i < records.length; i += 1) {
    const rRoot = records[i][3] || '';
    if (sharedRoot === undefined) sharedRoot = rRoot;
    else if (rRoot !== sharedRoot) { uniformRoot = false; break; }
  }
  const hoistedRoot = uniformRoot ? (sharedRoot || '') : null;
  const compact = new Array(records.length);
  for (let i = 0; i < records.length; i += 1) {
    const [respId, tsMs, model, rootId, isCli, input, output, cacheRead, cacheWrite] = records[i];
    const respHash = compactRespId(respId);
    const tsSec = tsMs ? Math.round(tsMs / 1000) : 0;
    const mIdx = internModel(cache, modelIndex, model);
    if (hoistedRoot === null) {
      compact[i] = [respHash, tsSec, mIdx, isCli ? 1 : 0, input, output, cacheRead, cacheWrite, rootId || ''];
    } else {
      compact[i] = [respHash, tsSec, mIdx, isCli ? 1 : 0, input, output, cacheRead, cacheWrite];
    }
  }
  return { stamp, rootId: hoistedRoot, records: compact };
}

function encodeIdeCacheEntry(cache, modelIndex, records, mtimeMs, size, filePath) {
  const base = path.basename(filePath);
  const cm = UUID_RE.exec(base);
  const convId = cm ? cm[0].toLowerCase() : base;
  const compact = new Array(records.length);
  for (let i = 0; i < records.length; i += 1) {
    const [respId, tsMs, model, , , input, output, cacheRead, cacheWrite] = records[i];
    const respHash = compactRespId(respId);
    const tsSec = tsMs ? Math.round(tsMs / 1000) : 0;
    const mIdx = internModel(cache, modelIndex, model);
    compact[i] = [respHash, tsSec, mIdx, input, output, cacheRead, cacheWrite];
  }
  return { mtimeMs, size, convId, records: compact };
}

function loadOrCreateCache(stateDir, mem) {
  const cacheFile = path.join(stateDir, 'agy-account-cache.json');
  const diskStamp = fileStamp(cacheFile);
  if (mem.cache && mem.cacheFileStamp === diskStamp) {
    return { cache: mem.cache, modelIndex: mem.modelIndex, cacheFile };
  }
  let cache = diskStamp ? readJsonSafe(cacheFile, null) : null;
  if (!cache || cache.version !== CACHE_VERSION || !Array.isArray(cache.models)
    || !cache.logs || !cache.dbs || !cache.ide) {
    cache = { version: CACHE_VERSION, models: [], logs: {}, dbs: {}, ide: {} };
  }
  const modelIndex = new Map();
  for (let i = 0; i < cache.models.length; i += 1) {
    modelIndex.set(cache.models[i], i);
  }
  mem.cache = cache;
  mem.modelIndex = modelIndex;
  mem.cacheFileStamp = diskStamp;
  mem.cacheDirtyOnDisk = false;
  mem.cacheGen += 1;
  return { cache, modelIndex, cacheFile };
}

function scanAgyAccounts(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const sources = options.sources || discoverAgySources(options);
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  const timeline = sampleAuthSources({ ...options, sources, nowMs });

  const { cache, modelIndex, cacheFile } = loadOrCreateCache(stateDir, mem);
  let cacheDirty = false;

  // 1. Validate & incrementally update CLI logs
  const liveLogs = new Set();
  for (const dir of sources.cliLogDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (let i = 0; i < entries.length; i += 1) {
      const name = entries[i];
      if (!CLI_LOG_FILE_RE.test(name)) continue;
      const fp = path.join(dir, name);
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      liveLogs.add(fp);
      let cached = cache.logs[fp];
      const hasLegacyLogHint = Boolean(
        cached?.accounts
        && Object.values(cached.accounts).some((m) => isUpgradeableHint(m?.hint))
      );
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size || hasLegacyLogHint) {
        const parsed = parseCliLogFile(fp);
        cached = { mtimeMs: stat.mtimeMs, size: stat.size, ...parsed };
        cache.logs[fp] = cached;
        cacheDirty = true;
      }
    }
  }
  for (const fp of Object.keys(cache.logs)) {
    if (!liveLogs.has(fp)) { delete cache.logs[fp]; cacheDirty = true; }
  }

  // 2. Validate & incrementally update CLI .db files (WAL-aware + non-poisoning)
  const liveDbs = new Set();
  const liveDbList = []; // [fp, convId]
  for (const dir of sources.cliConvDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (let i = 0; i < entries.length; i += 1) {
      const name = entries[i];
      if (!name.endsWith('.db')) continue;
      const fp = path.join(dir, name);
      const stamp = databaseStamp(fp);
      if (!stamp) continue;
      liveDbs.add(fp);
      liveDbList.push([fp, name.slice(0, -3).toLowerCase()]);
      const cached = cache.dbs[fp];
      if (!cached || cached.stamp !== stamp) {
        const records = parseConversationDb(fp);
        if (records !== null) {
          cache.dbs[fp] = encodeDbCacheEntry(cache, modelIndex, records, stamp);
          cacheDirty = true;
        }
        // On SQLite transient/read error (records === null), NEVER poison cache with []!
      }
    }
  }
  for (const fp of Object.keys(cache.dbs)) {
    if (!liveDbs.has(fp)) { delete cache.dbs[fp]; cacheDirty = true; }
  }

  // 3. Validate & incrementally update IDE tokscale cache sessions
  const liveIde = new Set();
  const liveIdeList = [];
  for (const dir of sources.ideCacheDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (let i = 0; i < entries.length; i += 1) {
      const name = entries[i];
      if (!name.endsWith('.jsonl')) continue;
      const fp = path.join(dir, name);
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      liveIde.add(fp);
      liveIdeList.push(fp);
      const cached = cache.ide[fp];
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
        const records = parseIdeCacheFile(fp);
        if (records !== null) {
          cache.ide[fp] = encodeIdeCacheEntry(cache, modelIndex, records, stat.mtimeMs, stat.size, fp);
          cacheDirty = true;
        }
      }
    }
  }
  for (const fp of Object.keys(cache.ide)) {
    if (!liveIde.has(fp)) { delete cache.ide[fp]; cacheDirty = true; }
  }

  if (cacheDirty) {
    mem.cacheGen += 1;
    mem.cacheDirtyOnDisk = true;
  }
  if (mem.cacheDirtyOnDisk && options.persist !== false) {
    try {
      writeJsonAtomic(cacheFile, cache);
      mem.cacheFileStamp = fileStamp(cacheFile);
      mem.cacheDirtyOnDisk = false;
    } catch {}
  }

  // 15s scan memoization when zero files, timeline, timezone, or source dirs changed
  const sourcesKey = [
    ...sources.cliLogDirs, '|',
    ...sources.cliConvDirs, '|',
    ...sources.ideCacheDirs
  ].join(';');
  const tlSig = timelineSignature(timeline);
  const prevScan = mem.lastScan;
  if (
    !cacheDirty
    && prevScan
    && nowMs >= prevScan.atMs
    && (nowMs - prevScan.atMs) < SCAN_MEMO_TTL_MS
    && prevScan.cacheGen === mem.cacheGen
    && prevScan.timeZone === timeZone
    && prevScan.sourcesKey === sourcesKey
    && prevScan.tlSig === tlSig
    && prevScan.logCount === liveLogs.size
    && prevScan.dbCount === liveDbs.size
    && prevScan.ideCount === liveIde.size
  ) {
    return prevScan.result;
  }

  // 4. Aggregate from v2 cache
  const models = cache.models;
  const windowsByConv = new Map();
  const accountsMeta = {};

  const recordMeta = (key, hint, tsMs) => {
    if (!ACCOUNT_KEY_RE.test(key || '')) return;
    const prev = accountsMeta[key];
    accountsMeta[key] = {
      hint: preferBetterHint(hint, prev?.hint || ''),
      lastSeenMs: Math.max(prev?.lastSeenMs || 0, tsMs || 0)
    };
  };

  for (const ev of timeline.events || []) recordMeta(ev.accountKey, ev.hint, ev.tsMs);
  for (const src of Object.values(timeline.sources || {})) recordMeta(src.accountKey, src.hint, src.observedAtMs);

  for (const fp of liveLogs) {
    const cached = cache.logs[fp];
    if (!cached) continue;
    for (const [key, meta] of Object.entries(cached.accounts || {})) {
      recordMeta(key, meta.hint, meta.lastSeenMs);
    }
    const wins = cached.windows || [];
    for (let i = 0; i < wins.length; i += 1) {
      const w = wins[i];
      let list = windowsByConv.get(w[0]);
      if (!list) { list = []; windowsByConv.set(w[0], list); }
      list.push([w[1], w[2], w[3]]);
    }
  }

  const ideEvents = extractIdeEvents(timeline);
  const seenResponseIds = new Set();
  const dailyMap = new Map();

  const addGen = (date, accountKey, model, input, output, cacheRead, cacheWrite) => {
    const total = input + output + cacheRead + cacheWrite;
    if (total <= 0) return;
    let byAcct = dailyMap.get(date);
    if (!byAcct) { byAcct = new Map(); dailyMap.set(date, byAcct); }
    let bucket = byAcct.get(accountKey);
    if (!bucket) {
      bucket = { tokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, messages: 0, perModel: {} };
      byAcct.set(accountKey, bucket);
    }
    bucket.tokens += total;
    bucket.inputTokens += input;
    bucket.outputTokens += output;
    bucket.cacheReadTokens += cacheRead;
    bucket.cacheWriteTokens += cacheWrite;
    bucket.messages += 1;
    const mKey = String(model || 'unknown').slice(0, 160);
    let m = bucket.perModel[mKey];
    if (!m) {
      m = { tokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, messages: 0 };
      bucket.perModel[mKey] = m;
    }
    m.tokens += total;
    m.inputTokens += input;
    m.outputTokens += output;
    m.cacheReadTokens += cacheRead;
    m.cacheWriteTokens += cacheWrite;
    m.messages += 1;
  };

  for (let d = 0; d < liveDbList.length; d += 1) {
    const [fp, convId] = liveDbList[d];
    const cached = cache.dbs[fp];
    if (!cached || !Array.isArray(cached.records)) continue;
    const hoistedRoot = cached.rootId;
    const recs = cached.records;
    for (let i = 0; i < recs.length; i += 1) {
      const rec = recs[i];
      const respHash = rec[0];
      if (respHash) {
        if (seenResponseIds.has(respHash)) continue;
        seenResponseIds.add(respHash);
      }
      const tsSec = rec[1];
      if (!tsSec) continue;
      const tsMs = tsSec * 1000;
      const model = models[rec[2]] || 'unknown';
      const isCli = rec[3];
      const input = rec[4];
      const output = rec[5];
      const cacheRead = rec[6];
      const cacheWrite = rec[7];
      const rootId = hoistedRoot === null ? (rec[8] || '') : hoistedRoot;

      let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
      if (!accountKey && rootId) accountKey = matchCliWindow(windowsByConv, rootId, tsMs);
      if (!accountKey && !isCli) accountKey = matchIdeTimeline(timeline, tsMs, ideEvents);
      if (!accountKey) accountKey = 'unattributed';
      const date = localDateKey(tsMs, timeZone);
      addGen(date, accountKey, model, input, output, cacheRead, cacheWrite);
    }
  }

  for (let f = 0; f < liveIdeList.length; f += 1) {
    const fp = liveIdeList[f];
    const cached = cache.ide[fp];
    if (!cached || !Array.isArray(cached.records)) continue;
    const convId = cached.convId || '';
    const recs = cached.records;
    for (let i = 0; i < recs.length; i += 1) {
      const rec = recs[i];
      const respHash = rec[0];
      if (respHash) {
        if (seenResponseIds.has(respHash)) continue;
        seenResponseIds.add(respHash);
      }
      const tsSec = rec[1];
      if (!tsSec) continue;
      const tsMs = tsSec * 1000;
      const model = models[rec[2]] || 'unknown';
      const input = rec[3];
      const output = rec[4];
      const cacheRead = rec[5];
      const cacheWrite = rec[6];

      let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
      if (!accountKey) accountKey = matchIdeTimeline(timeline, tsMs, ideEvents);
      if (!accountKey) accountKey = 'unattributed';
      const date = localDateKey(tsMs, timeZone);
      addGen(date, accountKey, model, input, output, cacheRead, cacheWrite);
    }
  }

  const result = { accountsMeta, dailyMap };
  mem.lastScan = {
    atMs: nowMs,
    cacheGen: mem.cacheGen,
    timeZone,
    sourcesKey,
    tlSig,
    logCount: liveLogs.size,
    dbCount: liveDbs.size,
    ideCount: liveIde.size,
    result
  };
  return result;
}

function weightedUnits(entry) {
  // Standard LLM relative pricing weight: input=1, cacheRead=0.1, cacheWrite=1.25, output=5
  return (entry.inputTokens || 0) * 1.0
    + (entry.cacheReadTokens || 0) * 0.1
    + (entry.cacheWriteTokens || 0) * 1.25
    + (entry.outputTokens || 0) * 5.0;
}

function hashDayEntry(dayEntry) {
  return crypto.createHash('sha256').update(JSON.stringify(dayEntry)).digest('base64url').slice(0, 16);
}

function cleanPlanLabel(raw) {
  const s = String(raw || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s.includes('@')) return '';
  return s.slice(0, 48);
}

function cleanIsoTimestamp(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : '';
}

function hashAccountsMeta(accounts) {
  const rows = Object.keys(accounts).sort().map((k) => [
    k,
    accounts[k]?.hint || '',
    accounts[k]?.provider || '',
    accounts[k]?.plan || '',
    accounts[k]?.planUpdatedAt || ''
  ]);
  return JSON.stringify(rows);
}

function getAckedHash(ackedDayHashes, date) {
  if (!ackedDayHashes) return undefined;
  return ackedDayHashes instanceof Map ? ackedDayHashes.get(date) : ackedDayHashes[date];
}

function buildAgyAccountsPayload(ingestPayload, options = {}) {
  const { accountsMeta, dailyMap } = scanAgyAccounts(options);
  const extraAccounts = (options.extraAccounts && typeof options.extraAccounts === 'object')
    ? options.extraAccounts
    : {};
  const extraDailyMap = new Map();
  if (options.extraDailyByDate instanceof Map) {
    for (const [d, entry] of options.extraDailyByDate.entries()) {
      if (typeof d === 'string' && d && entry && typeof entry === 'object') extraDailyMap.set(d, entry);
    }
  } else if (options.extraDailyByDate && typeof options.extraDailyByDate === 'object') {
    for (const [d, entry] of Object.entries(options.extraDailyByDate)) {
      if (typeof d === 'string' && d && entry && typeof entry === 'object') extraDailyMap.set(d, entry);
    }
  }
  const getAgyPlanInfo = (key) => {
    if (!options.agyPlans) return { plan: '', planUpdatedAt: '' };
    const raw = options.agyPlans instanceof Map ? options.agyPlans.get(key) : options.agyPlans[key];
    if (typeof raw === 'string') {
      return { plan: cleanPlanLabel(raw), planUpdatedAt: '' };
    }
    if (raw && typeof raw === 'object') {
      const plan = cleanPlanLabel(raw.plan);
      const planUpdatedAt = plan ? cleanIsoTimestamp(raw.planUpdatedAt) : '';
      return { plan, planUpdatedAt };
    }
    return { plan: '', planUpdatedAt: '' };
  };
  const agyPlanKeys = [];
  if (options.agyPlans instanceof Map) {
    for (const key of options.agyPlans.keys()) {
      if (ACCOUNT_KEY_RE.test(key) && getAgyPlanInfo(key).plan) agyPlanKeys.push(key);
    }
  } else if (options.agyPlans && typeof options.agyPlans === 'object') {
    for (const key of Object.keys(options.agyPlans)) {
      if (ACCOUNT_KEY_RE.test(key) && getAgyPlanInfo(key).plan) agyPlanKeys.push(key);
    }
  }

  const dailyRows = Array.isArray(ingestPayload?.history?.daily) ? ingestPayload.history.daily : [];
  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));
  const dates = [...new Set([...dailyMap.keys(), ...extraDailyMap.keys()])].sort();
  const usedAccounts = new Set();
  const daily = [];
  const ackedDayHashes = options.ackedDayHashes || null;
  const collectDayHashes = options.collectDayHashes instanceof Map ? options.collectDayHashes : null;

  for (const date of dates) {
    const byAcct = dailyMap.get(date);
    const extraDay = extraDailyMap.get(date);
    const rawAccountEntries = {};

    if (byAcct && byAcct.size > 0) {
      const tsDay = tokscaleByDate.get(date);
      const agyClient = tsDay?.perClient?.antigravity || null;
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

      let rawDayCostSum = 0;
      for (const [accountKey, bucket] of byAcct.entries()) {
        const perModelOut = {};
        let acctCost = 0;
        for (const [model, m] of Object.entries(bucket.perModel)) {
          const tsModel = tsModels[model];
          let mCost = 0;
          if (tsModel && tsModel.cost > 0 && tsModel.tokens > 0) {
            const totalMWeight = modelWeightTotals.get(model) || 1;
            const totalMTokens = modelTokenTotals.get(model) || 1;
            const agyModelCost = tsModel.tokens > totalMTokens
              ? tsModel.cost * (totalMTokens / tsModel.tokens)
              : tsModel.cost;
            const w = weightedUnits(m) || m.tokens;
            mCost = agyModelCost * (w / totalMWeight);
          } else if (agyClient && agyClient.cost > 0 && dayWeightTotal > 0) {
            const w = weightedUnits(m) || m.tokens;
            mCost = agyClient.cost * (w / dayWeightTotal);
          }
          acctCost += mCost;
          perModelOut[model] = {
            tokens: m.tokens,
            cost: mCost,
            cacheReadTokens: m.cacheReadTokens,
            cacheWriteTokens: m.cacheWriteTokens,
            outputTokens: m.outputTokens,
            unclassifiedTokens: 0
          };
        }
        rawDayCostSum += acctCost;
        rawAccountEntries[accountKey] = {
          tokens: bucket.tokens,
          cost: acctCost,
          messages: bucket.messages,
          cacheReadTokens: bucket.cacheReadTokens,
          cacheWriteTokens: bucket.cacheWriteTokens,
          outputTokens: bucket.outputTokens,
          unclassifiedTokens: 0,
          perModel: perModelOut
        };
      }

      if (agyClient && agyClient.cost > 0 && rawDayCostSum > 0) {
        const scale = agyClient.cost / rawDayCostSum;
        for (const entry of Object.values(rawAccountEntries)) {
          entry.cost = Math.round(entry.cost * scale * 1e8) / 1e8;
          for (const m of Object.values(entry.perModel)) {
            m.cost = Math.round(m.cost * scale * 1e8) / 1e8;
          }
        }
      } else {
        for (const entry of Object.values(rawAccountEntries)) {
          entry.cost = Math.round(entry.cost * 1e8) / 1e8;
          for (const m of Object.values(entry.perModel)) {
            m.cost = Math.round(m.cost * 1e8) / 1e8;
          }
        }
      }
    }

    // Merge extra (e.g. Codex) account stats into the same day BEFORE hashing, delta filtering, and budget trimming
    if (extraDay && typeof extraDay === 'object') {
      for (const [k, stats] of Object.entries(extraDay)) {
        if (!MERGED_ACCOUNT_KEY_RE.test(k) || !stats || typeof stats !== 'object') continue;
        if (Object.hasOwn(rawAccountEntries, k)) continue;
        const tokens = Math.max(0, Math.round(Number(stats.tokens) || 0));
        if (tokens <= 0) continue;
        const perModelClean = {};
        if (stats.perModel && typeof stats.perModel === 'object') {
          for (const [mName, mStats] of Object.entries(stats.perModel)) {
            if (!mName || !mStats || typeof mStats !== 'object') continue;
            const mTok = Math.max(0, Math.round(Number(mStats.tokens) || 0));
            if (mTok <= 0) continue;
            perModelClean[mName] = {
              tokens: mTok,
              cost: Math.round((Number(mStats.cost) || 0) * 1e8) / 1e8,
              cacheReadTokens: Math.max(0, Math.round(Number(mStats.cacheReadTokens) || 0)),
              cacheWriteTokens: Math.max(0, Math.round(Number(mStats.cacheWriteTokens) || 0)),
              outputTokens: Math.max(0, Math.round(Number(mStats.outputTokens) || 0)),
              unclassifiedTokens: Math.max(0, Math.round(Number(mStats.unclassifiedTokens) || 0))
            };
          }
        }
        rawAccountEntries[k] = {
          tokens,
          cost: Math.round((Number(stats.cost) || 0) * 1e8) / 1e8,
          messages: Math.max(0, Math.round(Number(stats.messages) || 0)),
          cacheReadTokens: Math.max(0, Math.round(Number(stats.cacheReadTokens) || 0)),
          cacheWriteTokens: Math.max(0, Math.round(Number(stats.cacheWriteTokens) || 0)),
          outputTokens: Math.max(0, Math.round(Number(stats.outputTokens) || 0)),
          unclassifiedTokens: Math.max(0, Math.round(Number(stats.unclassifiedTokens) || 0)),
          perModel: perModelClean
        };
      }
    }

    const acctKeys = Object.keys(rawAccountEntries);
    if (acctKeys.length === 0) continue;

    for (const key of acctKeys) {
      if (MERGED_ACCOUNT_KEY_RE.test(key)) usedAccounts.add(key);
    }

    const dayEntry = { date, accounts: rawAccountEntries };
    if (ackedDayHashes || collectDayHashes) {
      const digest = hashDayEntry(dayEntry);
      if (ackedDayHashes && getAckedHash(ackedDayHashes, date) === digest) {
        continue;
      }
      if (collectDayHashes) collectDayHashes.set(date, digest);
    }
    daily.push(dayEntry);
  }

  const accounts = {};
  for (const key of new Set([...Object.keys(accountsMeta), ...Object.keys(extraAccounts), ...agyPlanKeys, ...usedAccounts])) {
    if (!MERGED_ACCOUNT_KEY_RE.test(key)) continue;
    if (CODEX_KEY_RE.test(key)) {
      const extra = extraAccounts[key] || {};
      const rawHint = typeof extra.hint === 'string' ? extra.hint.trim() : '';
      const safeHint = rawHint && (!rawHint.includes('@') || rawHint.includes('***')) ? rawHint.slice(0, 80) : '';
      const planUpdatedAt = cleanIsoTimestamp(extra.planUpdatedAt);
      const entry = {
        provider: 'codex',
        hint: safeHint,
        plan: cleanPlanLabel(extra.plan),
        firstSeen: typeof extra.firstSeen === 'string' && extra.firstSeen ? extra.firstSeen : null,
        lastSeen: typeof extra.lastSeen === 'string' && extra.lastSeen ? extra.lastSeen : null
      };
      if (planUpdatedAt) entry.planUpdatedAt = planUpdatedAt;
      accounts[key] = entry;
    } else {
      const meta = accountsMeta[key] || {};
      const { plan, planUpdatedAt } = getAgyPlanInfo(key);
      const entry = {
        provider: 'antigravity',
        hint: meta.hint || '',
        lastSeen: meta.lastSeenMs ? new Date(meta.lastSeenMs).toISOString() : null
      };
      if (plan) entry.plan = plan;
      if (planUpdatedAt) entry.planUpdatedAt = planUpdatedAt;
      accounts[key] = entry;
    }
  }

  const accountsKey = hashAccountsMeta(accounts);
  if (typeof options.onAccountsKey === 'function') options.onAccountsKey(accountsKey);

  // When doing incremental delta filtering and neither daily rows nor account roster/hints changed,
  // emit an empty envelope so callers skip attaching agyAccounts on idle ticks.
  if (ackedDayHashes && daily.length === 0 && options.ackedAccountsKey === accountsKey) {
    return { version: 1, accounts: {}, daily: [] };
  }

  return { version: 1, accounts, daily };
}

function trimAgyAccountsSinglePass(agyAccounts, maxBytes, collectDayHashes) {
  const headerBytes = Buffer.byteLength(JSON.stringify({
    version: agyAccounts.version,
    accounts: agyAccounts.accounts,
    daily: []
  }), 'utf8');
  if (headerBytes > maxBytes) return null;
  const daily = agyAccounts.daily;
  if (daily.length === 0) return agyAccounts;

  const budget = maxBytes - headerBytes;
  let used = 0;
  let keepFrom = daily.length;
  for (let i = daily.length - 1; i >= 0; i -= 1) {
    const rowBytes = Buffer.byteLength(JSON.stringify(daily[i]), 'utf8') + (keepFrom < daily.length ? 1 : 0);
    if (used + rowBytes > budget) break;
    used += rowBytes;
    keepFrom = i;
  }
  if (keepFrom === 0) return agyAccounts;
  if (collectDayHashes instanceof Map) {
    for (let i = 0; i < keepFrom; i += 1) {
      collectDayHashes.delete(daily[i].date);
    }
  }
  if (keepFrom >= daily.length) return null;
  agyAccounts.daily = daily.slice(keepFrom);
  return agyAccounts;
}

function enrichIngestPayload(payload, options = {}) {
  if (!payload || typeof payload !== 'object') return payload;
  if (String(options.env?.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') === '0') {
    return payload;
  }
  const agyAccounts = buildAgyAccountsPayload(payload, options);
  if (Object.keys(agyAccounts.accounts).length === 0 && agyAccounts.daily.length === 0) return payload;
  const maxBytes = options.maxBytes ?? 512 * 1024;
  const trimmed = trimAgyAccountsSinglePass(agyAccounts, maxBytes, options.collectDayHashes);
  if (!trimmed || (Object.keys(trimmed.accounts).length === 0 && trimmed.daily.length === 0)) return payload;
  return { ...payload, agyAccounts: trimmed };
}

function startAuthWatcher(options = {}) {
  if (String(options.env?.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') === '0') {
    return { stop() {} };
  }
  const rediscoverMs = options.rediscoverIntervalMs ?? SOURCE_REDISCOVER_INTERVAL_MS;
  let cachedSources = options.sources || null;
  let lastDiscoverAt = cachedSources ? Date.now() : 0;

  const tick = () => {
    const now = Date.now();
    if (!options.sources && (!cachedSources || now - lastDiscoverAt >= rediscoverMs)) {
      cachedSources = discoverAgySources(options);
      lastDiscoverAt = now;
    }
    sampleAuthSources({ ...options, sources: cachedSources || discoverAgySources(options), nowMs: now });
  };

  try { tick(); } catch {}
  const intervalMs = options.intervalMs ?? AUTH_WATCH_INTERVAL_MS;
  const timer = setInterval(() => {
    try { tick(); } catch {}
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return { stop() { clearInterval(timer); } };
}

function summarizeLocalAccounts(options = {}) {
  const { accountsMeta, dailyMap } = scanAgyAccounts(options);
  const totals = new Map();
  for (const [date, byAcct] of dailyMap.entries()) {
    for (const [key, bucket] of byAcct.entries()) {
      const cur = totals.get(key) || { accountKey: key, hint: accountsMeta[key]?.hint || '', tokens: 0, messages: 0, days: 0, lastDate: '' };
      cur.tokens += bucket.tokens;
      cur.messages += bucket.messages;
      cur.days += 1;
      if (date > cur.lastDate) cur.lastDate = date;
      totals.set(key, cur);
    }
  }
  for (const [key, meta] of Object.entries(accountsMeta)) {
    if (!totals.has(key)) {
      totals.set(key, { accountKey: key, hint: meta.hint || '', tokens: 0, messages: 0, days: 0, lastDate: '' });
    }
  }
  return [...totals.values()].sort((a, b) => b.tokens - a.tokens || a.accountKey.localeCompare(b.accountKey));
}

function loadTimelineReadOnly(stateDir, mem) {
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const diskStamp = fileStamp(timelineFile);
  if (mem.timeline && mem.timelineFileStamp === diskStamp) {
    return mem.timeline;
  }
  if (!diskStamp) return mem.timeline || { version: TIMELINE_VERSION, trackingSinceMs: 0, sources: {}, events: [] };
  const timeline = readJsonSafe(timelineFile, null);
  if (timeline && timeline.version === TIMELINE_VERSION && Array.isArray(timeline.events)) {
    mem.timeline = timeline;
    mem.timelineFileStamp = diskStamp;
    return timeline;
  }
  return mem.timeline || { version: TIMELINE_VERSION, trackingSinceMs: 0, sources: {}, events: [] };
}

function getCachedGenerations(options = {}) {
  const stateDir = defaultStateDir(options);
  const mem = getMemState(stateDir);
  if (options.ensureFresh === true) {
    scanAgyAccounts({ ...options, persist: options.persist ?? false });
  }
  const cacheFile = path.join(stateDir, 'agy-account-cache.json');
  let cache = mem.cache;
  if (!cache) {
    if (!fileStamp(cacheFile)) return [];
    cache = loadOrCreateCache(stateDir, mem).cache;
  } else if (options.checkDiskStamp === true) {
    const diskStamp = fileStamp(cacheFile);
    if (diskStamp && mem.cacheFileStamp !== diskStamp) {
      cache = loadOrCreateCache(stateDir, mem).cache;
    }
  }
  if (!cache || cache.version !== CACHE_VERSION || !Array.isArray(cache.models)) return [];

  const timeline = loadTimelineReadOnly(stateDir, mem);
  const minTsSec = Number.isFinite(options.minTsSec) ? options.minTsSec : 0;
  const maxTsSec = Number.isFinite(options.maxTsSec) ? options.maxTsSec : Infinity;
  const models = cache.models;

  const windowsByConv = new Map();
  for (const cached of Object.values(cache.logs || {})) {
    const wins = cached?.windows || [];
    for (let i = 0; i < wins.length; i += 1) {
      const w = wins[i];
      let list = windowsByConv.get(w[0]);
      if (!list) { list = []; windowsByConv.set(w[0], list); }
      list.push([w[1], w[2], w[3]]);
    }
  }

  const ideEvents = extractIdeEvents(timeline);
  const seenResponseIds = new Set();
  const out = [];

  for (const [fp, cached] of Object.entries(cache.dbs || {})) {
    if (!cached || !Array.isArray(cached.records)) continue;
    const convId = path.basename(fp, '.db').toLowerCase();
    const hoistedRoot = cached.rootId;
    const recs = cached.records;
    for (let i = 0; i < recs.length; i += 1) {
      const rec = recs[i];
      const respHash = rec[0];
      if (respHash) {
        if (seenResponseIds.has(respHash)) continue;
        seenResponseIds.add(respHash);
      }
      const tsSec = rec[1];
      if (!tsSec || tsSec < minTsSec || tsSec > maxTsSec) continue;
      const inputTokens = rec[4] || 0;
      const outputTokens = rec[5] || 0;
      const cacheReadTokens = rec[6] || 0;
      const cacheWriteTokens = rec[7] || 0;
      const tokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
      if (tokens <= 0) continue;
      const tsMs = tsSec * 1000;
      const model = models[rec[2]] || 'unknown';
      const isCli = rec[3];
      const rootId = hoistedRoot === null ? (rec[8] || '') : hoistedRoot;

      let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
      if (!accountKey && rootId) accountKey = matchCliWindow(windowsByConv, rootId, tsMs);
      if (!accountKey && !isCli) accountKey = matchIdeTimeline(timeline, tsMs, ideEvents);
      if (!accountKey) accountKey = 'unattributed';
      out.push({ tsSec, accountKey, model, tokens, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });
    }
  }

  for (const cached of Object.values(cache.ide || {})) {
    if (!cached || !Array.isArray(cached.records)) continue;
    const convId = cached.convId || '';
    const recs = cached.records;
    for (let i = 0; i < recs.length; i += 1) {
      const rec = recs[i];
      const respHash = rec[0];
      if (respHash) {
        if (seenResponseIds.has(respHash)) continue;
        seenResponseIds.add(respHash);
      }
      const tsSec = rec[1];
      if (!tsSec || tsSec < minTsSec || tsSec > maxTsSec) continue;
      const inputTokens = rec[3] || 0;
      const outputTokens = rec[4] || 0;
      const cacheReadTokens = rec[5] || 0;
      const cacheWriteTokens = rec[6] || 0;
      const tokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
      if (tokens <= 0) continue;
      const tsMs = tsSec * 1000;
      const model = models[rec[2]] || 'unknown';

      let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
      if (!accountKey) accountKey = matchIdeTimeline(timeline, tsMs, ideEvents);
      if (!accountKey) accountKey = 'unattributed';
      out.push({ tsSec, accountKey, model, tokens, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });
    }
  }

  return out;
}

function resetMemoryCaches(stateDir) {
  if (stateDir) memStateByDir.delete(path.resolve(stateDir));
  else memStateByDir.clear();
}

module.exports = {
  ACCOUNT_KEY_RE,
  CACHE_VERSION,
  normalizeEmail,
  accountKeyForEmail,
  maskEmailHint,
  preferBetterHint,
  compactRespId,
  databaseStamp,
  discoverAgySources,
  readIdeStateEmail,
  readOauthEmail,
  sourceStatWithWal,
  parseGlogTs,
  weightedUnits,
  sampleAuthSources,
  recordObservedIdeAccount,
  parseCliLogFile,
  parseConversationDb,
  parseIdeCacheFile,
  localDateKey,
  scanAgyAccounts,
  getCachedGenerations,
  buildAgyAccountsPayload,
  enrichIngestPayload,
  startAuthWatcher,
  summarizeLocalAccounts,
  resetMemoryCaches
};
