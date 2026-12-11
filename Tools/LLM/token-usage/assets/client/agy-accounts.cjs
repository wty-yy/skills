'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const HASH_SALT = 'token-usage-agy-v1:';
const ACCOUNT_KEY_RE = /^agy_[0-9a-f]{12}$/;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const CLI_LOG_FILE_RE = /^cli-(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.log$/;
const GLOG_TS_RE = /^[IWEF](\d{2})(\d{2}) (\d{2}:\d{2}:\d{2})/;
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
const DEFAULT_TIME_ZONE = 'Asia/Shanghai';
const CACHE_VERSION = 1;
const TIMELINE_VERSION = 1;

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

function maskEmailHint(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return '';
  const at = normalized.indexOf('@');
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  const maskedLocal = local.length <= 1 ? '*'
    : local.length === 2 ? local[0] + '***'
      : local[0] + '***' + local[local.length - 1];
  const maskedDomain = domain ? domain[0] + '***' : '***';
  return `${maskedLocal}@${maskedDomain}`;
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

function tokscaleConfigDirs({ homeDir, env, platform }) {
  const dirs = [];
  if (typeof env.TOKSCALE_CONFIG_DIR === 'string' && env.TOKSCALE_CONFIG_DIR.trim()) {
    dirs.push(expandHome(env.TOKSCALE_CONFIG_DIR, homeDir));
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
  } else if (platform === 'darwin') {
    candidates.push(path.join(homeDir, 'Library', 'Application Support', 'Antigravity', 'User', 'globalStorage', 'state.vscdb'));
  } else {
    const xdg = typeof env.XDG_CONFIG_HOME === 'string' && path.isAbsolute(env.XDG_CONFIG_HOME)
      ? env.XDG_CONFIG_HOME : path.join(homeDir, '.config');
    candidates.push(path.join(xdg, 'Antigravity', 'User', 'globalStorage', 'state.vscdb'));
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
  fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(temp, file);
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
  const sqlite = loadSqlite();
  if (!sqlite) return '';
  let db;
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true });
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

function sampleAuthSources(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const sources = options.sources || discoverAgySources(options);
  const stateDir = defaultStateDir(options);
  const timelineFile = path.join(stateDir, 'agy-auth-timeline.json');
  const timeline = readJsonSafe(timelineFile, null) || {
    version: TIMELINE_VERSION,
    trackingSinceMs: nowMs,
    sources: {},
    events: []
  };
  if (timeline.version !== TIMELINE_VERSION || !Array.isArray(timeline.events)) {
    timeline.version = TIMELINE_VERSION;
    timeline.trackingSinceMs = nowMs;
    timeline.sources = {};
    timeline.events = [];
  }
  let dirty = !fs.existsSync(timelineFile);

  const checkSource = (kind, filePath, reader) => {
    let stat;
    try { stat = fs.statSync(filePath); } catch { return; }
    const prev = timeline.sources[filePath];
    if (prev && prev.mtimeMs === stat.mtimeMs && prev.size === stat.size) return;
    const email = reader(filePath);
    const accountKey = accountKeyForEmail(email);
    const hint = maskEmailHint(email);
    const changed = accountKey && (!prev || prev.accountKey !== accountKey);
    timeline.sources[filePath] = {
      kind,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      accountKey: accountKey || prev?.accountKey || '',
      hint: hint || prev?.hint || '',
      observedAtMs: nowMs
    };
    dirty = true;
    if (changed) {
      const eventTs = prev ? Math.min(nowMs, Math.max(stat.mtimeMs, prev.observedAtMs || 0)) : nowMs;
      timeline.events.push({ tsMs: eventTs, kind, source: path.basename(filePath), accountKey, hint });
      if (timeline.events.length > MAX_TIMELINE_EVENTS) {
        timeline.events = timeline.events.slice(-MAX_TIMELINE_EVENTS);
      }
    }
  };

  for (const file of sources.ideStates) checkSource('ide', file, readIdeStateEmail);
  for (const file of sources.cliOauthFiles) checkSource('cli', file, readOauthEmail);

  if (dirty && options.persist !== false) {
    try { writeJsonAtomic(timelineFile, timeline); } catch {}
  }
  return timeline;
}

// --- Protobuf binary decoding (matches tokscale & token-monitor/sessionDetail.js) ---
function readVarint(buf, offset) {
  let value = 0n;
  for (let shift = 0n; offset < buf.length && shift <= 63n; shift += 7n) {
    const byte = buf[offset++];
    if (shift === 63n && byte > 1) break;
    value |= BigInt(byte & 127) << shift;
    if (byte < 128) return { value, offset };
  }
  return null;
}

function readPackedVarints(buf) {
  const values = [];
  let offset = 0;
  while (offset < buf.length) {
    const res = readVarint(buf, offset);
    if (!res) break;
    offset = res.offset;
    if (res.value <= BigInt(Number.MAX_SAFE_INTEGER)) values.push(Number(res.value));
  }
  return values;
}

function parseProtoAll(buf) {
  const fields = [];
  if (!buf || !buf.length) return fields;
  let offset = 0;
  while (offset < buf.length) {
    const key = readVarint(buf, offset);
    if (!key) break;
    offset = key.offset;
    const tag = Number(key.value);
    const num = Math.floor(tag / 8);
    if (num < 1 || num > 0x1fffffff) break;
    const wire = tag % 8;
    if (wire === 0) {
      const val = readVarint(buf, offset);
      if (!val) break;
      offset = val.offset;
      fields.push([num, 0, val.value]);
    } else if (wire === 2) {
      const len = readVarint(buf, offset);
      if (!len) break;
      const size = Number(len.value);
      offset = len.offset;
      if (size < 0 || offset + size > buf.length) break;
      fields.push([num, 2, buf.subarray(offset, offset + size)]);
      offset += size;
    } else if (wire === 1) {
      if (offset + 8 > buf.length) break;
      offset += 8;
    } else if (wire === 5) {
      if (offset + 4 > buf.length) break;
      offset += 4;
    } else {
      break;
    }
  }
  return fields;
}

function safeInt(val) {
  return typeof val === 'bigint' && val >= 0n && val <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(val) : 0;
}

function readStepTimestampMs(metadataBytes) {
  if (!(metadataBytes instanceof Uint8Array) || !metadataBytes.length) return 0;
  for (const [fn, wire, val] of parseProtoAll(metadataBytes)) {
    if (fn === 1 && wire === 2) {
      for (const [sfn, swire, sval] of parseProtoAll(val)) {
        if (sfn === 1 && swire === 0) {
          const sec = safeInt(sval);
          if (sec >= 1_500_000_000 && sec <= 2_500_000_000) return sec * 1000;
        }
      }
    }
  }
  return 0;
}

function readTrajectoryTimestampMs(blobBytes) {
  if (!(blobBytes instanceof Uint8Array) || !blobBytes.length) return 0;
  for (const [fn, wire, val] of parseProtoAll(blobBytes)) {
    if (fn === 2 && wire === 2) {
      for (const [sfn, swire, sval] of parseProtoAll(val)) {
        if (sfn === 1 && swire === 0) {
          const sec = safeInt(sval);
          if (sec >= 1_500_000_000 && sec <= 2_500_000_000) return sec * 1000;
        }
      }
    }
  }
  return 0;
}

function parseGenMetadataRow(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return null;
  let modelBytes = null;
  const linkedSteps = [];
  for (const [fn, wire, val] of parseProtoAll(bytes)) {
    if (fn === 1 && wire === 2) modelBytes = val;
    else if (fn === 2 && wire === 0) linkedSteps.push(safeInt(val));
    else if (fn === 2 && wire === 2) linkedSteps.push(...readPackedVarints(val));
  }
  if (!modelBytes) return null;

  let usageBytes = null;
  let modelId = '';
  let rootCascadeId = '';
  let trajectorySource = '';
  let lastStepIndex = -1;
  let genTsMs = 0;

  for (const [fn, wire, val] of parseProtoAll(modelBytes)) {
    if (fn === 4 && wire === 2) {
      usageBytes = val;
    } else if (fn === 19 && wire === 2) {
      modelId = Buffer.from(val).toString('utf8').trim();
    } else if (fn === 9 && wire === 2) {
      for (const [sfn, swire, sval] of parseProtoAll(val)) {
        if (sfn === 4 && swire === 2) {
          for (const [tsFn, tsWire, tsVal] of parseProtoAll(sval)) {
            if (tsFn === 1 && tsWire === 0) {
              const sec = safeInt(tsVal);
              if (sec >= 1_500_000_000 && sec <= 2_500_000_000) genTsMs = sec * 1000;
            }
          }
        }
      }
    } else if (fn === 20 && wire === 2) {
      let k = '';
      let v = '';
      for (const [kvFn, kvWire, kvVal] of parseProtoAll(val)) {
        if (kvFn === 1 && kvWire === 2) k = Buffer.from(kvVal).toString('utf8');
        else if (kvFn === 2 && kvWire === 2) v = Buffer.from(kvVal).toString('utf8');
      }
      if (k === 'root_cascade_id' && UUID_RE.test(v)) rootCascadeId = v.toLowerCase();
      else if (k === 'trajectory_source') trajectorySource = v;
      else if (k === 'last_step_index') {
        const parsed = Number(v);
        if (Number.isInteger(parsed) && parsed >= 0) lastStepIndex = parsed;
      }
    }
  }
  if (!usageBytes) return null;

  let input = 0;
  let outputRaw = 0;
  let cacheWrite = 0;
  let cacheRead = 0;
  let reasoning = 0;
  let completion = 0;
  let responseId = '';

  for (const [fn, wire, val] of parseProtoAll(usageBytes)) {
    if (fn === 2 && wire === 0) input = safeInt(val);
    else if (fn === 3 && wire === 0) outputRaw = safeInt(val);
    else if (fn === 4 && wire === 0) cacheWrite = safeInt(val);
    else if (fn === 5 && wire === 0) cacheRead = safeInt(val);
    else if (fn === 9 && wire === 0) reasoning = safeInt(val);
    else if (fn === 10 && wire === 0) completion = safeInt(val);
    else if (fn === 11 && wire === 2) responseId = Buffer.from(val).toString('utf8').trim();
  }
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

// --- CLI log parser ---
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
  // Map `${convId}\0${segmentIdx}` -> { convId, startTs, endTs, accountKey, touchTimes }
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

  for (const line of text.split(/\r?\n/)) {
    let ts = 0;
    const tm = GLOG_TS_RE.exec(line);
    if (tm) {
      const mo = Number(tm[1]);
      const da = Number(tm[2]);
      const [hh, mm, ss] = tm[3].split(':').map(Number);
      const yr = (fileMonth === 12 && mo === 1) ? fileYear + 1
        : (fileMonth === 1 && mo === 12) ? fileYear - 1 : fileYear;
      ts = new Date(yr, mo - 1, da, hh, mm, ss).getTime();
      if (Number.isFinite(ts)) {
        if (!firstTs) firstTs = ts;
        lastTs = ts;
      } else {
        ts = 0;
      }
    }

    if (line.includes('applyAuthResult:') || line.includes('authenticated successfully as ')) {
      const am = AUTH_EMAIL_RE.exec(line);
      if (am) {
        const email = normalizeEmail(am[1]);
        const key = accountKeyForEmail(email);
        if (key) {
          const hint = maskEmailHint(email);
          accounts[key] = { hint, lastSeenMs: Math.max(accounts[key]?.lastSeenMs || 0, ts || lastTs || Date.now()) };
          if (!currentAccount) {
            currentAccount = key;
            for (const seg of openSegments.values()) {
              if (!seg.accountKey) seg.accountKey = key;
            }
          } else if (currentAccount !== key) {
            closeAllSegments(ts || lastTs);
            segmentIdx += 1;
            currentAccount = key;
          }
        }
      }
    }

    let matchedMarker = false;
    for (let i = 0; i < CONV_LINE_MARKERS.length; i += 1) {
      if (line.includes(CONV_LINE_MARKERS[i])) {
        matchedMarker = true;
        break;
      }
    }
    if (matchedMarker) {
      const cm = UUID_RE.exec(line);
      if (cm) {
        const convId = cm[0].toLowerCase();
        const t = ts || lastTs || firstTs;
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
  closeAllSegments(lastTs);

  const windows = [];
  for (const seg of completedSegments) {
    if (!seg.accountKey) continue;
    const startTs = (seg.startTs || firstTs || 0) - 60_000;
    const endTs = (seg.endTs || lastTs || seg.startTs || 0) + 120_000;
    windows.push([seg.convId, startTs, endTs, seg.accountKey]);
  }
  return { windows, accounts };
}

function parseConversationDb(filePath) {
  const sqlite = loadSqlite();
  if (!sqlite) return [];
  const convId = path.basename(filePath, '.db').toLowerCase();
  if (!UUID_RE.test(convId)) return [];
  let db;
  try {
    db = new sqlite.DatabaseSync(filePath, { readOnly: true });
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
    return [];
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
  try { text = fs.readFileSync(filePath, 'utf8'); } catch { return []; }
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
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

const dateFormatters = new Map();
function localDateKey(tsMs, timeZone = DEFAULT_TIME_ZONE) {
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
  const parts = fmt.formatToParts(new Date(tsMs));
  let y = '', m = '', d = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
  }
  return `${y}-${m}-${d}`;
}

function matchCliWindow(windowsByConv, convId, tsMs) {
  const wins = windowsByConv.get(convId);
  if (!wins || wins.length === 0) return '';
  const exact = wins.filter((w) => tsMs >= w[0] && tsMs <= w[1]);
  if (exact.length === 1) return exact[0][2];
  if (exact.length > 1) {
    // Narrowest window containing tsMs wins
    exact.sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]) || b[0] - a[0]);
    return exact[0][2];
  }
  const uniqueAccounts = new Set(wins.map((w) => w[2]));
  if (uniqueAccounts.size === 1) return [...uniqueAccounts][0];
  // Multiple accounts used this conversation; pick nearest boundary if within 12 hours
  let best = null;
  let bestDist = Infinity;
  for (const w of wins) {
    const dist = Math.min(Math.abs(tsMs - w[0]), Math.abs(tsMs - w[1]));
    if (dist < bestDist) {
      bestDist = dist;
      best = w;
    }
  }
  return best && bestDist <= 12 * 3600 * 1000 ? best[2] : '';
}

function matchIdeTimeline(timeline, tsMs) {
  if (!timeline || !Array.isArray(timeline.events) || !tsMs) return '';
  const ideEvents = timeline.events.filter((e) => e.kind === 'ide' && ACCOUNT_KEY_RE.test(e.accountKey || ''));
  if (ideEvents.length === 0) return '';
  // Only attribute IDE generations at or after tracking began (with 5-minute startup grace)
  if (tsMs < (timeline.trackingSinceMs || 0) - 300_000) return '';
  let chosen = '';
  for (const ev of ideEvents) {
    if (ev.tsMs <= tsMs + 120_000) chosen = ev.accountKey;
    else break;
  }
  return chosen || ideEvents[0].accountKey;
}

function scanAgyAccounts(options = {}) {
  const timeZone = options.timeZone || process.env.TZ || DEFAULT_TIME_ZONE;
  const sources = options.sources || discoverAgySources(options);
  const stateDir = defaultStateDir(options);
  const timeline = sampleAuthSources({ ...options, sources });

  const cacheFile = path.join(stateDir, 'agy-account-cache.json');
  const cache = readJsonSafe(cacheFile, null) || { version: CACHE_VERSION, logs: {}, dbs: {}, ide: {} };
  if (cache.version !== CACHE_VERSION) {
    cache.version = CACHE_VERSION;
    cache.logs = {};
    cache.dbs = {};
    cache.ide = {};
  }
  let cacheDirty = false;

  // 1. Scan CLI logs incrementally
  const liveLogs = new Set();
  const windowsByConv = new Map();
  const accountsMeta = {};

  const recordMeta = (key, hint, tsMs) => {
    if (!ACCOUNT_KEY_RE.test(key || '')) return;
    const prev = accountsMeta[key];
    accountsMeta[key] = {
      hint: hint || prev?.hint || '',
      lastSeenMs: Math.max(prev?.lastSeenMs || 0, tsMs || 0)
    };
  };

  for (const ev of timeline.events || []) recordMeta(ev.accountKey, ev.hint, ev.tsMs);
  for (const src of Object.values(timeline.sources || {})) recordMeta(src.accountKey, src.hint, src.observedAtMs);

  for (const dir of sources.cliLogDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (const name of entries) {
      if (!CLI_LOG_FILE_RE.test(name)) continue;
      const fp = path.join(dir, name);
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      liveLogs.add(fp);
      let cached = cache.logs[fp];
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
        const parsed = parseCliLogFile(fp);
        cached = { mtimeMs: stat.mtimeMs, size: stat.size, ...parsed };
        cache.logs[fp] = cached;
        cacheDirty = true;
      }
      for (const [key, meta] of Object.entries(cached.accounts || {})) {
        recordMeta(key, meta.hint, meta.lastSeenMs);
      }
      for (const [convId, startTs, endTs, accountKey] of cached.windows || []) {
        let list = windowsByConv.get(convId);
        if (!list) { list = []; windowsByConv.set(convId, list); }
        list.push([startTs, endTs, accountKey]);
      }
    }
  }
  for (const fp of Object.keys(cache.logs)) {
    if (!liveLogs.has(fp)) { delete cache.logs[fp]; cacheDirty = true; }
  }

  // 2. Scan CLI .db files incrementally
  const liveDbs = new Set();
  const seenResponseIds = new Set();
  const dailyMap = new Map(); // date -> Map(accountKey -> { tokens, messages, cacheReadTokens, cacheWriteTokens, outputTokens, inputTokens, perModel })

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
    const m = bucket.perModel[mKey] || { tokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, messages: 0 };
    m.tokens += total;
    m.inputTokens += input;
    m.outputTokens += output;
    m.cacheReadTokens += cacheRead;
    m.cacheWriteTokens += cacheWrite;
    m.messages += 1;
    bucket.perModel[mKey] = m;
  };

  for (const dir of sources.cliConvDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (const name of entries) {
      if (!name.endsWith('.db')) continue;
      const fp = path.join(dir, name);
      const convId = name.slice(0, -3).toLowerCase();
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      liveDbs.add(fp);
      let cached = cache.dbs[fp];
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
        const records = parseConversationDb(fp);
        cached = { mtimeMs: stat.mtimeMs, size: stat.size, records };
        cache.dbs[fp] = cached;
        cacheDirty = true;
      }
      for (const rec of cached.records || []) {
        const [respId, tsMs, model, rootId, isCli, input, output, cacheRead, cacheWrite] = rec;
        if (respId) {
          if (seenResponseIds.has(respId)) continue;
          seenResponseIds.add(respId);
        }
        if (!tsMs) continue;
        let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
        if (!accountKey && rootId) accountKey = matchCliWindow(windowsByConv, rootId, tsMs);
        if (!accountKey && !isCli) accountKey = matchIdeTimeline(timeline, tsMs);
        if (!accountKey) accountKey = 'unattributed';
        const date = localDateKey(tsMs, timeZone);
        addGen(date, accountKey, model, input, output, cacheRead, cacheWrite);
      }
    }
  }
  for (const fp of Object.keys(cache.dbs)) {
    if (!liveDbs.has(fp)) { delete cache.dbs[fp]; cacheDirty = true; }
  }

  // 3. Scan IDE tokscale cache sessions incrementally
  const liveIde = new Set();
  for (const dir of sources.ideCacheDirs) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { continue; }
    for (const name of entries) {
      if (!name.endsWith('.jsonl')) continue;
      const fp = path.join(dir, name);
      let stat;
      try { stat = fs.statSync(fp); } catch { continue; }
      liveIde.add(fp);
      let cached = cache.ide[fp];
      if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
        const records = parseIdeCacheFile(fp);
        cached = { mtimeMs: stat.mtimeMs, size: stat.size, records };
        cache.ide[fp] = cached;
        cacheDirty = true;
      }
      for (const rec of cached.records || []) {
        const [respId, tsMs, model, , , input, output, cacheRead, cacheWrite, convId] = rec;
        if (respId) {
          if (seenResponseIds.has(respId)) continue;
          seenResponseIds.add(respId);
        }
        if (!tsMs) continue;
        let accountKey = matchCliWindow(windowsByConv, convId, tsMs);
        if (!accountKey) accountKey = matchIdeTimeline(timeline, tsMs);
        if (!accountKey) accountKey = 'unattributed';
        const date = localDateKey(tsMs, timeZone);
        addGen(date, accountKey, model, input, output, cacheRead, cacheWrite);
      }
    }
  }
  for (const fp of Object.keys(cache.ide)) {
    if (!liveIde.has(fp)) { delete cache.ide[fp]; cacheDirty = true; }
  }

  if (cacheDirty && options.persist !== false) {
    try { writeJsonAtomic(cacheFile, cache); } catch {}
  }

  return { accountsMeta, dailyMap };
}

function weightedUnits(entry) {
  // Standard LLM relative pricing weight: input=1, cacheRead=0.1, cacheWrite=1.25, output=5
  return (entry.inputTokens || 0) * 1.0
    + (entry.cacheReadTokens || 0) * 0.1
    + (entry.cacheWriteTokens || 0) * 1.25
    + (entry.outputTokens || 0) * 5.0;
}

function buildAgyAccountsPayload(ingestPayload, options = {}) {
  const { accountsMeta, dailyMap } = scanAgyAccounts(options);
  const dailyRows = Array.isArray(ingestPayload?.history?.daily) ? ingestPayload.history.daily : [];
  const tokscaleByDate = new Map(dailyRows.map((row) => [row.date, row]));
  const dates = [...dailyMap.keys()].sort();
  const usedAccounts = new Set();
  const daily = [];

  for (const date of dates) {
    const byAcct = dailyMap.get(date);
    if (!byAcct || byAcct.size === 0) continue;
    const tsDay = tokscaleByDate.get(date);
    const agyClient = tsDay?.perClient?.antigravity || null;
    const tsModels = tsDay?.perModel || {};

    // Compute per-model weighted sum across all accounts on this day so costs reconcile cleanly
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

    // First estimate each account's model costs from tokscale's daily perModel cost rate
    const rawAccountEntries = {};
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
          // If this model is used by multiple clients on the same day, cap to our AGY share of model tokens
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

    // Scale gently to match tokscale's authoritative daily antigravity cost when available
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

    for (const key of Object.keys(rawAccountEntries)) {
      if (ACCOUNT_KEY_RE.test(key)) usedAccounts.add(key);
    }
    daily.push({ date, accounts: rawAccountEntries });
  }

  const accounts = {};
  for (const key of new Set([...Object.keys(accountsMeta), ...usedAccounts])) {
    if (!ACCOUNT_KEY_RE.test(key)) continue;
    const meta = accountsMeta[key] || {};
    accounts[key] = {
      hint: meta.hint || '',
      lastSeen: meta.lastSeenMs ? new Date(meta.lastSeenMs).toISOString() : null
    };
  }

  return { version: 1, accounts, daily };
}

function enrichIngestPayload(payload, options = {}) {
  if (!payload || typeof payload !== 'object') return payload;
  if (String(options.env?.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') === '0') {
    return payload;
  }
  const agyAccounts = buildAgyAccountsPayload(payload, options);
  if (Object.keys(agyAccounts.accounts).length === 0 && agyAccounts.daily.length === 0) return payload;
  const maxBytes = options.maxBytes ?? 512 * 1024;
  if (Buffer.byteLength(JSON.stringify(agyAccounts)) > maxBytes && agyAccounts.daily.length > 90) {
    agyAccounts.daily = agyAccounts.daily.slice(-180);
    while (agyAccounts.daily.length > 31 && Buffer.byteLength(JSON.stringify(agyAccounts)) > maxBytes) {
      agyAccounts.daily = agyAccounts.daily.slice(Math.ceil(agyAccounts.daily.length / 4));
    }
  }
  return { ...payload, agyAccounts };
}

function startAuthWatcher(options = {}) {
  if (String(options.env?.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') === '0') {
    return { stop() {} };
  }
  try { sampleAuthSources(options); } catch {}
  const intervalMs = options.intervalMs ?? AUTH_WATCH_INTERVAL_MS;
  const timer = setInterval(() => {
    try { sampleAuthSources(options); } catch {}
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

module.exports = {
  ACCOUNT_KEY_RE,
  normalizeEmail,
  accountKeyForEmail,
  maskEmailHint,
  discoverAgySources,
  sampleAuthSources,
  parseCliLogFile,
  parseConversationDb,
  parseIdeCacheFile,
  scanAgyAccounts,
  buildAgyAccountsPayload,
  enrichIngestPayload,
  startAuthWatcher,
  summarizeLocalAccounts
};
