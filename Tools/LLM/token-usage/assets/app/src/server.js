'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const util = require('node:util');
const zlib = require('node:zlib');
const { createHub } = require('../vendor/token-monitor/src/hub/server');
const { currentHubBuild } = require('../vendor/token-monitor/src/shared/hubBuildIdentity');
const { MAX_JSON_BODY_BYTES } = require('../vendor/token-monitor/src/shared/http');
const { readJson, writeJsonAtomic } = require('../vendor/token-monitor/src/shared/config');
const { wantsMinimalResponse, headerValue } = require('../vendor/token-monitor/src/shared/hubProtocol');
const { UPLOAD_HEADER, UPLOAD_VERSION } = require('../vendor/token-monitor/src/shared/uploadDelta');
const { applyStatsPatch } = require('../vendor/token-monitor/src/shared/hubDelta');
const { isPeriodExpired, stripSessionTextFromDeviceRecord } = require('../vendor/token-monitor/src/shared/usage');
const {
  ACCOUNT_KEY_RE,
  QUOTA_ACCOUNT_KEY_RE,
  QUOTA_PROVIDERS,
  QUOTA_WINDOW_KINDS,
  QUOTA_SOURCES,
  QUOTA_POOL_RE,
  providerForAccountKey,
  cleanLabel,
  isUltraPlanDowngrade,
  isUltraPlanUpgrade,
  mergeMaskedEmailHint,
  publicUser,
  publicDeviceId,
  combinePeriods,
  buildPublicQuotaWindows,
  projectPublicStats,
  buildPublicAccounts,
  normalizeGroupsConfig,
  currentMonthInTimeZone,
  buildMonthlyShareSnapshot
} = require('./public-data');
const { HistoryArchive } = require('./archive');

const gunzipAsync = util.promisify(zlib.gunzip);
const ROOT = path.resolve(__dirname, '..');
const deploymentFile = path.join(ROOT, 'config/deployment.json');
const deployment = fs.existsSync(deploymentFile) ? JSON.parse(fs.readFileSync(deploymentFile, 'utf8')) : {};
const PUBLIC_URL = deployment.publicUrl || 'https://usage.example.com';
const TIME_ZONE = deployment.timeZone || 'Asia/Shanghai';
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
const DEFAULT_USER_UPLOAD_LIMIT_BYTES = 500 * 1024 * 1024;
const MAX_DELTA_PATCH_OPS = 5000;
const MAX_DELTA_POINTER_DEPTH = 32;
const PUBLIC_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=60';
const SERVER_CAPABILITIES = Object.freeze({ gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1 });
const QUOTA_MAX_WINDOWS = 128;
const QUOTA_MAX_ACCOUNTS = 64;
const QUOTA_MAX_PTS_INCOMING = 48;
const QUOTA_PAST_WINDOW_SEC = 65 * 86400;
const QUOTA_FUTURE_WINDOW_SEC = 14 * 86400;
const CLIENT_FILE_RE = /^[a-z0-9][a-z0-9._-]*\.cjs$/;
const CLIENT_VERSION_RE = /^[0-9a-f]{16,64}$/;
const CLIENT_SHA256_RE = /^[0-9a-f]{64}$/;
const CLIENT_RELEASE_MAX_FILES = 16;
const CLIENT_RELEASE_MAX_BYTES = 1024 * 1024;
const REQUIRED_CLIENT_FILES = ['run.cjs', 'agy-accounts.cjs'];
const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
  ['/figtree.woff2', ['figtree.woff2', 'font/woff2']],
  ['/figtree-OFL.txt', ['figtree-OFL.txt', 'text/plain; charset=utf-8']]
]);

function json(res, status, value, cache = 'no-store', extraHeaders = {}, onEnd) {
  const raw = Buffer.from(JSON.stringify(value));
  const compressed = /\bgzip\b/.test(res.req.headers['accept-encoding'] || '') && raw.length > 1024;
  const body = compressed ? zlib.gzipSync(raw, { level: 1 }) : raw;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': cache,
    'content-length': body.length,
    'x-content-type-options': 'nosniff',
    ...(compressed ? { 'content-encoding': 'gzip', vary: 'Accept-Encoding' } : {}),
    ...extraHeaders
  });
  res.end(body, onEnd);
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const stripWeak = (v) => v.trim().replace(/^W\//, '');
  const target = stripWeak(etag);
  return String(ifNoneMatch).split(',').some((part) => {
    const trimmed = part.trim();
    return trimmed === '*' || trimmed === etag || stripWeak(trimmed) === target;
  });
}

function sendCachedJson(req, res, entry, cacheControl = PUBLIC_CACHE_CONTROL) {
  res.setHeader('etag', entry.etag);
  res.setHeader('vary', 'Accept-Encoding');
  if (etagMatches(req.headers['if-none-match'], entry.etag)) {
    res.writeHead(304, { 'cache-control': cacheControl });
    return res.end();
  }
  const wantsGzip = Boolean(entry.gzipBuf) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = wantsGzip ? entry.gzipBuf : entry.rawBuf;
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': cacheControl,
    'content-length': body.length,
    'x-content-type-options': 'nosniff',
    ...(wantsGzip ? { 'content-encoding': 'gzip' } : {})
  });
  res.end(body);
}

function computeContentEtag(rawStr, generatedAt) {
  const token = `"generatedAt":${JSON.stringify(generatedAt)},`;
  const stable = rawStr.replace(token, '');
  return 'W/"' + crypto.createHash('sha256').update(stable).digest('hex').slice(0, 24) + '"';
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const PLAN_TS_FUTURE_SKEW_MS = 5 * 60 * 1000;

function parseOptionalIsoTs(raw, clampNowMs = null) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64 || !ISO_TS_RE.test(trimmed)) return '';
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  if (typeof clampNowMs === 'number' && Number.isFinite(clampNowMs) && ms > clampNowMs + PLAN_TS_FUTURE_SKEW_MS) {
    return new Date(clampNowMs).toISOString();
  }
  return trimmed;
}

function compareIsoTs(a, b) {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const am = Date.parse(a);
  const bm = Date.parse(b);
  if (Number.isFinite(am) && Number.isFinite(bm)) {
    return am < bm ? -1 : am > bm ? 1 : 0;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function computeCanonicalClientVersion(fileHashes) {
  const sortedNames = Object.keys(fileHashes).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const payload = sortedNames.map((name) => `${name}:${fileHashes[name]}\n`).join('');
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 16);
}

function readClientReleaseFromDir(releaseDir) {
  const manifestPath = path.join(releaseDir, 'manifest.json');
  const manifestStat = fs.lstatSync(manifestPath);
  if (!manifestStat.isFile() || manifestStat.size > 64 * 1024) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!isPlainObject(manifest) || manifest.schemaVersion !== 1) return null;
  if (typeof manifest.version !== 'string' || !CLIENT_VERSION_RE.test(manifest.version)) return null;
  if (!isPlainObject(manifest.files)) return null;
  const minNodeMajor = manifest.minNodeMajor;
  if (typeof minNodeMajor !== 'number' || !Number.isSafeInteger(minNodeMajor) || minNodeMajor < 1) return null;

  const names = Object.keys(manifest.files);
  if (names.length < REQUIRED_CLIENT_FILES.length || names.length > CLIENT_RELEASE_MAX_FILES) return null;
  for (const required of REQUIRED_CLIENT_FILES) {
    if (!Object.hasOwn(manifest.files, required)) return null;
  }
  for (const name of names) {
    if (!CLIENT_FILE_RE.test(name)) return null;
  }

  const sortedNames = names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const fileHashes = {};
  const files = {};
  let totalBytes = 0;

  for (const name of sortedNames) {
    const meta = manifest.files[name];
    if (!isPlainObject(meta)) return null;
    if (typeof meta.sha256 !== 'string' || !CLIENT_SHA256_RE.test(meta.sha256)) return null;
    if (typeof meta.size !== 'number' || !Number.isSafeInteger(meta.size) || meta.size < 0) return null;

    const filePath = path.join(releaseDir, name);
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile()) return null;
    if (stat.size !== meta.size || totalBytes + stat.size > CLIENT_RELEASE_MAX_BYTES) return null;

    const buf = fs.readFileSync(filePath);
    if (buf.byteLength !== meta.size) return null;
    totalBytes += buf.byteLength;
    if (totalBytes > CLIENT_RELEASE_MAX_BYTES) return null;

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    if (sha256 !== meta.sha256) return null;

    const content = buf.toString('utf8');
    if (!Buffer.from(content, 'utf8').equals(buf)) return null;

    fileHashes[name] = sha256;
    files[name] = { sha256, size: buf.byteLength, content };
  }

  const canonicalVersion = computeCanonicalClientVersion(fileHashes);
  if (canonicalVersion !== manifest.version) return null;

  const payload = {
    schemaVersion: 1,
    version: manifest.version,
    commit: typeof manifest.commit === 'string' ? manifest.commit : 'local',
    updatedAt: typeof manifest.updatedAt === 'string' ? manifest.updatedAt : '',
    minNodeMajor,
    files
  };
  const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const gzipBuf = zlib.gzipSync(rawBuf, { level: 6 });
  const etag = `W/"${manifest.version}"`;
  const capabilities = Object.freeze({ ...SERVER_CAPABILITIES, clientVersion: manifest.version });
  return { version: manifest.version, etag, rawBuf, gzipBuf, capabilities };
}

function uploadError(code, status, message = code) {
  return Object.assign(new Error(message), { code, status });
}

function createGzipUploadBaselines({ maxEntries = 256, maxBytes = 8 * 1024 * 1024 } = {}) {
  const entries = new Map();
  let totalBytes = 0;

  function forget(key) {
    const prev = entries.get(key);
    if (prev) {
      totalBytes -= prev.bytes;
      entries.delete(key);
    }
  }

  function matches(key, revision) {
    const prev = entries.get(key);
    if (!prev || prev.revision !== revision) return false;
    entries.delete(key);
    entries.set(key, prev);
    return true;
  }

  function commit(key, payload) {
    forget(key);
    if (maxEntries < 1) return undefined;
    const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
    if (rawBuf.byteLength > MAX_JSON_BODY_BYTES) return undefined;
    const gzipBuf = zlib.gzipSync(rawBuf, { level: zlib.constants.Z_BEST_SPEED });
    const size = gzipBuf.byteLength;
    if (size > maxBytes) return undefined;
    while (entries.size >= maxEntries || totalBytes + size > maxBytes) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      forget(oldest);
    }
    const revision = crypto.randomUUID();
    entries.set(key, { gzipBuf, bytes: size, revision });
    totalBytes += size;
    return { version: 1, revision };
  }

  async function prepare(key, incoming) {
    if (!incoming || typeof incoming.deviceId !== 'string' || !incoming.deviceId
      || typeof incoming.baseRevision !== 'string' || !incoming.baseRevision
      || !Array.isArray(incoming.patch) || incoming.patch.length > MAX_DELTA_PATCH_OPS) {
      throw uploadError('invalid_upload_delta', 400);
    }
    for (const op of incoming.patch) {
      if (!op || typeof op.path !== 'string') throw uploadError('invalid_upload_delta', 400);
      if (op.path !== '') {
        let depth = 0;
        for (let i = 0; i < op.path.length; i++) {
          if (op.path.charCodeAt(i) === 47) {
            depth += 1;
            if (depth > MAX_DELTA_POINTER_DEPTH) throw uploadError('invalid_upload_delta', 400);
          }
        }
      }
    }
    const prev = entries.get(key);
    if (!prev || incoming.baseRevision !== prev.revision) {
      throw uploadError('upload_baseline_mismatch', 409);
    }
    const baseBuf = await gunzipAsync(prev.gzipBuf, { maxOutputLength: MAX_JSON_BODY_BYTES });
    let next;
    try {
      next = applyStatsPatch(JSON.parse(baseBuf.toString('utf8')), incoming.patch);
    } catch {
      throw uploadError('invalid_upload_delta', 400);
    }
    if (!next || Array.isArray(next) || typeof next !== 'object'
      || String(next.deviceId || next.id || '') !== incoming.deviceId) {
      throw uploadError('invalid_upload_delta', 400);
    }
    if (Buffer.byteLength(JSON.stringify(next), 'utf8') > MAX_JSON_BODY_BYTES) {
      throw uploadError('payload_too_large', 413);
    }
    return next;
  }

  return {
    prepare,
    commit,
    forget,
    matches,
    clear() { entries.clear(); totalBytes = 0; }
  };
}

function parseContentEncoding(req) {
  const raw = req.headers['content-encoding'];
  if (raw === undefined || raw === null) return { ok: true, encoding: 'identity' };
  const parts = (Array.isArray(raw) ? raw.join(',') : String(raw))
    .split(',')
    .map((segment) => segment.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return { ok: true, encoding: 'identity' };
  if (parts.length === 1 && (parts[0] === 'identity' || parts[0] === 'gzip')) {
    return { ok: true, encoding: parts[0] };
  }
  return { ok: false, encoding: parts.join(', ') };
}

function readRawBody(req, maxBytes, onChunkBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      reject(error);
    };
    req.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buf.length;
      if (onChunkBytes) onChunkBytes(buf.length);
      if (settled) return;
      if (bytes > maxBytes) {
        const error = new Error('Request body too large');
        error.code = 'payload_too_large';
        req.pause();
        fail(error);
        return;
      }
      chunks.push(buf);
    });
    req.once('end', () => {
      if (settled) return;
      settled = true;
      resolve(chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, bytes));
    });
    req.once('aborted', () => {
      const error = new Error('Request aborted');
      error.code = 'request_aborted';
      fail(error);
    });
    req.once('error', fail);
  });
}

function stripWrapperFields(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if (!Object.hasOwn(payload, 'displayName')
    && !Object.hasOwn(payload, 'agyAccounts')
    && !Object.hasOwn(payload, 'quotaWindows')) return payload;
  const copy = { ...payload };
  delete copy.displayName;
  delete copy.agyAccounts;
  delete copy.quotaWindows;
  return copy;
}

function readConfig(filename) {
  const { users } = JSON.parse(fs.readFileSync(filename, 'utf8'));
  if (!Array.isArray(users) || users.length === 0) throw new Error('Configure at least one user');
  const ids = new Set();
  const tokens = new Set();
  for (const user of users) {
    if (!/^[a-z0-9-]{1,40}$/.test(user.id) || ids.has(user.id)) throw new Error('User IDs must be unique lowercase identifiers');
    if (typeof user.token !== 'string' || user.token.length < 24 || tokens.has(user.token)) throw new Error('Each user needs a unique random token of at least 24 characters');
    if (typeof user.name !== 'string' || !user.name.trim()) throw new Error('Each user needs a display name');
    ids.add(user.id);
    tokens.add(user.token);
  }
  return users;
}

async function createApp(options = {}) {
  const dailyUploadLimitBytes = options.dailyUploadLimitBytes
    ?? (process.env.DAILY_UPLOAD_LIMIT_BYTES ? Number(process.env.DAILY_UPLOAD_LIMIT_BYTES) : 5_000_000_000);
  if (!Number.isSafeInteger(dailyUploadLimitBytes) || dailyUploadLimitBytes <= 0) throw new Error('Daily upload limit must be a positive integer');
  const dailyUserUploadLimitBytes = options.dailyUserUploadLimitBytes
    ?? (process.env.DAILY_USER_UPLOAD_LIMIT_BYTES
      ? Number(process.env.DAILY_USER_UPLOAD_LIMIT_BYTES)
      : Math.min(dailyUploadLimitBytes, DEFAULT_USER_UPLOAD_LIMIT_BYTES));
  if (!Number.isSafeInteger(dailyUserUploadLimitBytes) || dailyUserUploadLimitBytes <= 0) throw new Error('Daily per-user upload limit must be a positive integer');
  const persistIntervalMs = options.persistIntervalMs
    ?? (process.env.HUB_PERSIST_INTERVAL_MS !== undefined && process.env.HUB_PERSIST_INTERVAL_MS !== ''
      ? Number(process.env.HUB_PERSIST_INTERVAL_MS)
      : 0);
  if (!Number.isFinite(persistIntervalMs) || persistIntervalMs < 0 || persistIntervalMs > 2147483647) {
    throw new RangeError('persistIntervalMs must be a finite number between 0 and 2147483647 milliseconds');
  }
  const publicStatsSchema = Number(options.publicStatsSchema ?? process.env.PUBLIC_STATS_SCHEMA ?? 1) === 2 ? 2 : 1;

  const dataDir = options.dataDir || path.join(ROOT, 'data');
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const users = options.users || readConfig(options.configFile || process.env.TOKEN_USAGE_CONFIG || path.join(ROOT, 'config/users.json'));
  const userTokenDigests = users.map((user) => ({
    user,
    digest: crypto.createHash('sha256').update(user.token).digest()
  }));

  const archive = new HistoryArchive(path.join(dataDir, 'history.sqlite'));
  const currentTime = () => (options.now ? options.now() : Date.now());
  archive.startUploadTracking(currentTime());
  const namesFile = path.join(dataDir, 'device-names.json');
  const deviceNames = readJson(namesFile, {});
  const clientVersionsFile = path.join(dataDir, 'client-versions.json');
  const clientVersions = new Map();
  {
    const rawVersions = readJson(clientVersionsFile, {});
    if (isPlainObject(rawVersions)) {
      for (const [k, val] of Object.entries(rawVersions)) {
        const ver = typeof val === 'string' ? val : (isPlainObject(val) && typeof val.v === 'string' ? val.v : '');
        if (CLIENT_VERSION_RE.test(ver)) clientVersions.set(k, ver);
      }
    }
  }
  const privateAccountsFile = path.join(dataDir, 'agy-accounts-private.json');
  const privateAccounts = readJson(privateAccountsFile, {});
  const groupsFile = options.groupsFile || process.env.TOKEN_USAGE_GROUPS || path.join(ROOT, 'config/groups.json');
  let cachedGroups = { mtimeMs: -1, checkedAt: -Infinity, value: options.groupsConfig || { accounts: {}, groups: [] } };
  const clientReleaseDir = options.clientReleaseDir !== undefined ? options.clientReleaseDir : path.join(ROOT, 'client-release');
  let cachedClientRelease = { statKey: null, checkedAt: -Infinity, value: null };
  const nameKey = (userId, deviceId) => `${userId}\u0000${deviceId}`;
  const versionKey = (userId, deviceId) => `${userId}:${deviceId}`;
  const hubs = new Map();
  const heartbeats = new Map();
  const uploadBaselines = createGzipUploadBaselines({ maxEntries: 256, maxBytes: 8 * 1024 * 1024 });
  const staticAssetCache = new Map();
  let cachedIndexHtml = null;
  let publicCache = null;
  let stopping = false;

  function invalidatePublicCache() {
    publicCache = null;
  }

  function persistClientVersions() {
    writeJsonAtomic(clientVersionsFile, Object.fromEntries(clientVersions));
    try { fs.chmodSync(clientVersionsFile, 0o600); } catch {}
  }

  function parseClientVersionHeader(req) {
    const raw = headerValue(req, 'x-token-usage-client-version');
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    return CLIENT_VERSION_RE.test(trimmed) ? trimmed : '';
  }

  function recordClientVersion(userId, targetDeviceId, reportedVersion) {
    if (!reportedVersion || !targetDeviceId) return false;
    const vKey = versionKey(userId, targetDeviceId);
    if (clientVersions.get(vKey) === reportedVersion) return false;
    clientVersions.set(vKey, reportedVersion);
    persistClientVersions();
    return true;
  }

  function loadGroupsConfig() {
    if (options.groupsConfig) return options.groupsConfig;
    const nowWall = Date.now();
    if (nowWall - cachedGroups.checkedAt < 5000) return cachedGroups.value;
    cachedGroups.checkedAt = nowWall;
    try {
      const stat = fs.statSync(groupsFile);
      if (stat.mtimeMs !== cachedGroups.mtimeMs) {
        cachedGroups = { mtimeMs: stat.mtimeMs, checkedAt: nowWall, value: JSON.parse(fs.readFileSync(groupsFile, 'utf8')) || {} };
        invalidatePublicCache();
      }
    } catch {
      if (cachedGroups.mtimeMs !== 0) {
        cachedGroups = { mtimeMs: 0, checkedAt: nowWall, value: { accounts: {}, groups: [] } };
        invalidatePublicCache();
      }
    }
    return cachedGroups.value;
  }

  function loadClientRelease() {
    if (!clientReleaseDir) return null;
    const nowMs = currentTime();
    if (nowMs >= cachedClientRelease.checkedAt && nowMs - cachedClientRelease.checkedAt < 5000) return cachedClientRelease.value;
    cachedClientRelease.checkedAt = nowMs;
    const manifestPath = path.join(clientReleaseDir, 'manifest.json');
    try {
      const stat = fs.lstatSync(manifestPath);
      if (!stat.isFile()) {
        if (cachedClientRelease.value !== null) invalidatePublicCache();
        cachedClientRelease = { statKey: null, checkedAt: nowMs, value: null };
        return null;
      }
      const statKey = `${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
      if (statKey !== cachedClientRelease.statKey) {
        let loaded = null;
        try {
          loaded = readClientReleaseFromDir(clientReleaseDir);
        } catch {
          loaded = null;
        }
        const prevVersion = cachedClientRelease.value?.version || '';
        const nextVersion = loaded?.version || '';
        cachedClientRelease = { statKey, checkedAt: nowMs, value: loaded };
        if (prevVersion !== nextVersion) invalidatePublicCache();
      }
    } catch {
      if (cachedClientRelease.statKey !== null || cachedClientRelease.value !== null) {
        const hadVersion = Boolean(cachedClientRelease.value?.version);
        cachedClientRelease = { statKey: null, checkedAt: nowMs, value: null };
        if (hadVersion) invalidatePublicCache();
      }
    }
    return cachedClientRelease.value;
  }

  function currentCapabilities() {
    const release = loadClientRelease();
    return release ? release.capabilities : SERVER_CAPABILITIES;
  }

  function readStaticAsset(filename) {
    const fullPath = path.join(ROOT, 'public', filename);
    const stat = fs.statSync(fullPath);
    const cached = staticAssetCache.get(filename);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached;
    const buf = fs.readFileSync(fullPath);
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
    const entry = { mtimeMs: stat.mtimeMs, size: stat.size, buf, hash };
    staticAssetCache.set(filename, entry);
    return entry;
  }

  function readStaticResponseBody(filename) {
    if (filename !== 'index.html') return readStaticAsset(filename).buf;
    const idx = readStaticAsset('index.html');
    const appJs = readStaticAsset('app.js');
    const styleCss = readStaticAsset('style.css');
    const key = `${idx.mtimeMs}:${idx.size}:${appJs.hash}:${styleCss.hash}`;
    if (cachedIndexHtml && cachedIndexHtml.key === key) return cachedIndexHtml.buf;
    const html = idx.buf.toString('utf8')
      .replace('/app.js', '/app.js?v=' + appJs.hash)
      .replace('/style.css', '/style.css?v=' + styleCss.hash);
    const buf = Buffer.from(html);
    cachedIndexHtml = { key, buf };
    return buf;
  }

  try {
    for (const user of users) {
      const hub = createHub({
        host: '127.0.0.1',
        port: 0,
        secret: user.token,
        dataFile: path.join(dataDir, `${user.id}.json`),
        syncSessionTitles: false,
        staleAfterMs: STALE_AFTER_MS,
        persistIntervalMs
      });
      await hub.start();
      hubs.set(user.id, hub);
      archive.capture(user.id, hub.getDevices());
    }
  } catch (error) {
    await Promise.all([...hubs.values()].map((hub) => hub.stop()));
    archive.close();
    throw error;
  }

  function getPublicCache() {
    const groupsConfig = loadGroupsConfig();
    const latestClientVersion = loadClientRelease()?.version || '';
    const now = currentTime();
    if (publicCache && now < publicCache.nextExpiryAt) return publicCache;

    const bulk = archive.readAllSnapshotData();
    const quotaRows = archive.readQuotaWindows(now);
    const accounts = buildPublicAccounts(bulk.accountKeys, groupsConfig, privateAccounts);
    const validUserIds = new Set(users.map((u) => u.id));
    const quotaWindows = buildPublicQuotaWindows(quotaRows, groupsConfig, privateAccounts, validUserIds, accounts);
    if (quotaWindows && Array.isArray(quotaWindows.accounts)) {
      const qwPlanById = new Map(quotaWindows.accounts.filter((a) => a.plan).map((a) => [a.id, cleanLabel(a.plan, 40)]));
      for (const acct of accounts) {
        const qwPlan = qwPlanById.get(acct.id);
        if (qwPlan && (!acct.plan || isUltraPlanUpgrade(acct.plan, qwPlan))) acct.plan = qwPlan;
      }
    }
    const groups = normalizeGroupsConfig(groupsConfig, users, accounts);
    let nextExpiryAt = Infinity;
    const trackExpiry = (ts) => {
      if (ts < nextExpiryAt) nextExpiryAt = ts;
    };

    const people = users.map((user) => publicUser(
      user,
      hubs.get(user.id),
      (deviceId) => deviceNames[nameKey(user.id, deviceId)],
      (deviceId) => bulk.deviceHistory[user.id]?.[deviceId] || { daily: [], monthly: [] },
      (deviceId) => bulk.deviceAccountHistory[user.id]?.[deviceId] || {},
      {
        now,
        staleAfterMs: STALE_AFTER_MS,
        heartbeats: (deviceId) => heartbeats.get(nameKey(user.id, deviceId)),
        clientVersion: (deviceId) => clientVersions.get(versionKey(user.id, deviceId)) || '',
        onDeviceExpiry: trackExpiry
      }
    ));

    const generatedAt = new Date(now).toISOString();
    const internal = {
      generatedAt,
      timeZone: TIME_ZONE,
      ...(latestClientVersion ? { latestClientVersion } : {}),
      users: people,
      accounts,
      groups,
      periods: Object.fromEntries(['today', 'month', 'allTime'].map((period) => [period, combinePeriods(people.map((person) => person.periods[period]))])),
      history: Object.fromEntries(users.map((user) => {
        const uHist = bulk.userHistory[user.id] || { daily: [], monthly: [] };
        const uAcct = bulk.userAccountHistory[user.id] || { daily: {}, monthly: {} };
        const hasAccounts = Object.keys(uAcct.daily).length > 0 || Object.keys(uAcct.monthly).length > 0;
        return [user.id, {
          daily: uHist.daily,
          monthly: uHist.monthly,
          ...(hasAccounts ? { accounts: { daily: uAcct.daily, monthly: uAcct.monthly } } : {})
        }];
      })),
      ...(quotaWindows ? { quotaWindows } : {})
    };

    const value = projectPublicStats(internal, publicStatsSchema);
    const rawStr = JSON.stringify(value);
    const etag = computeContentEtag(rawStr, value.generatedAt);
    const rawBuf = Buffer.from(rawStr);
    const gzipBuf = rawBuf.length > 1024 ? zlib.gzipSync(rawBuf, { level: 1 }) : null;

    publicCache = {
      internal,
      value,
      rawBuf,
      gzipBuf,
      etag,
      defaultMonthlyShare: null,
      nextExpiryAt
    };
    return publicCache;
  }

  function getDefaultMonthlyShareEntry(cacheEntry, now) {
    const currentMonth = currentMonthInTimeZone(now, TIME_ZONE);
    if (cacheEntry.defaultMonthlyShare && cacheEntry.defaultMonthlyShare.currentMonth === currentMonth) {
      return cacheEntry.defaultMonthlyShare;
    }
    const value = buildMonthlyShareSnapshot(cacheEntry.internal, { now });
    const rawStr = JSON.stringify(value);
    const etag = computeContentEtag(rawStr, value.generatedAt);
    const rawBuf = Buffer.from(rawStr);
    const gzipBuf = rawBuf.length > 1024 ? zlib.gzipSync(rawBuf, { level: 1 }) : null;
    cacheEntry.defaultMonthlyShare = { currentMonth, value, etag, rawBuf, gzipBuf };
    return cacheEntry.defaultMonthlyShare;
  }

  function publicSnapshot() {
    return getPublicCache().value;
  }

  function authorizedUser(req) {
    const auth = req.headers.authorization || '';
    const token = /^bearer /i.test(auth) ? auth.slice(7).trim() : String(req.headers['x-token-monitor-secret'] || '').trim();
    if (!token) return undefined;
    const digest = crypto.createHash('sha256').update(token).digest();
    for (const entry of userTokenDigests) {
      if (crypto.timingSafeEqual(digest, entry.digest)) return entry.user;
    }
    return undefined;
  }

  function uploadSnapshot() {
    const now = currentTime();
    const day = new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { details, ...totals } = archive.readUploads(day);
    const sum = (rows) => Object.fromEntries(['todayBytes', 'monthBytes', 'totalBytes'].map((key) => [key, rows.reduce((total, row) => total + row[key], 0)]));
    return {
      generatedAt: new Date(now).toISOString(), timeZone: 'Asia/Shanghai', day, month: day.slice(0, 7),
      ...totals, dailyLimitBytes: dailyUploadLimitBytes,
      remainingBytes: Math.max(0, dailyUploadLimitBytes - totals.todayBytes),
      users: users.map((user) => {
        const rows = details.filter((row) => row.user_id === user.id);
        const devices = hubs.get(user.id).getDevices().sort((a, b) => String(a.deviceId || '').localeCompare(String(b.deviceId || '')));
        return {
          id: user.id, name: user.name, ...sum(rows),
          devices: devices.map((device, index) => ({
            id: publicDeviceId(user.id, device.deviceId),
            name: user.devices?.[device.deviceId] || deviceNames[nameKey(user.id, device.deviceId)] || `设备 ${String(index + 1).padStart(2, '0')}`,
            ...sum(rows.filter((row) => row.device_id === device.deviceId))
          }))
        };
      })
    };
  }

  function proxyToHub(req, res, user) {
    const upstream = http.request({
      host: '127.0.0.1',
      port: hubs.get(user.id).server.address().port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: 'localhost', authorization: `Bearer ${user.token}` }
    }, (incoming) => {
      res.writeHead(incoming.statusCode, incoming.headers);
      incoming.pipe(res);
    });
    upstream.on('error', () => {
      if (!res.headersSent) json(res, 502, { error: 'hub_unavailable' });
      else res.destroy();
    });
    req.on('aborted', () => upstream.destroy());
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  }

  function applyDeviceSidecars(user, targetDeviceId, incoming, now) {
    let changed = false;
    let metaChanged = false;
    const nowIso = new Date(now).toISOString();
    const key = nameKey(user.id, targetDeviceId);
    if (Object.hasOwn(incoming, 'displayName')) {
      const name = cleanLabel(incoming.displayName, 80);
      const prev = deviceNames[key];
      if (name) {
        if (prev !== name) {
          deviceNames[key] = name;
          writeJsonAtomic(namesFile, deviceNames);
          changed = true;
        }
      } else if (Object.hasOwn(deviceNames, key)) {
        delete deviceNames[key];
        writeJsonAtomic(namesFile, deviceNames);
        changed = true;
      }
    }
    function mergePrivateAccountMeta(acctKey, meta, { nextProvider, planMaxLen, fallbackLastSeen = '' }) {
      const existing = privateAccounts[acctKey];
      const prev = existing || { hint: '', firstSeen: nowIso, lastSeen: '', seenBy: {} };
      const nextHint = mergeMaskedEmailHint(meta?.hint, prev.hint);
      const explicitLast = parseOptionalIsoTs(meta?.lastSeen);
      const nextLast = explicitLast || parseOptionalIsoTs(fallbackLastSeen);
      const prevLastSeen = prev.lastSeen || '';
      const mergedLastSeen = nextLast
        ? (compareIsoTs(nextLast, prevLastSeen) > 0 ? nextLast : prevLastSeen)
        : prevLastSeen;
      const prevSeenByMap = isPlainObject(prev.seenBy) ? prev.seenBy : {};
      const prevSeenBy = prevSeenByMap[user.id] || '';
      const mergedSeenBy = nextLast
        ? (compareIsoTs(nextLast, prevSeenBy) > 0 ? nextLast : prevSeenBy)
        : prevSeenBy;
      const prevPlan = prev.plan || '';
      const hasPrevPlanUpdatedAt = Boolean(prev.planUpdatedAt);
      const prevPlanUpdatedAt = prev.planUpdatedAt || (prevPlan ? prevLastSeen : '');
      const incomingPlan = cleanLabel(meta?.plan, planMaxLen);
      const validPlanUpdatedAt = parseOptionalIsoTs(meta?.planUpdatedAt, now);
      const incomingPlanTs = validPlanUpdatedAt || nextLast;
      let nextPlan = prevPlan;
      let nextPlanUpdatedAt = prev.planUpdatedAt || '';
      if (incomingPlan) {
        const downgradingUltra = isUltraPlanDowngrade(prevPlan, incomingPlan);
        const upgradingUltra = isUltraPlanUpgrade(prevPlan, incomingPlan);
        const cmp = compareIsoTs(incomingPlanTs, prevPlanUpdatedAt);
        if (!downgradingUltra) {
          if (!prevPlan || (!hasPrevPlanUpdatedAt && validPlanUpdatedAt) || cmp > 0 || (cmp === 0 && incomingPlan !== prevPlan)) {
            nextPlan = incomingPlan;
            nextPlanUpdatedAt = incomingPlanTs;
          } else if (upgradingUltra) {
            nextPlan = incomingPlan;
            if (!nextPlanUpdatedAt && prevPlanUpdatedAt) nextPlanUpdatedAt = prevPlanUpdatedAt;
          } else if (cmp === 0 && !prev.planUpdatedAt && incomingPlanTs) {
            nextPlanUpdatedAt = incomingPlanTs;
          }
        }
      }
      const seenByChanged = Boolean(nextLast && mergedSeenBy !== prevSeenBy);
      if (!existing
        || nextHint !== prev.hint
        || nextProvider !== (prev.provider || '')
        || nextPlan !== prevPlan
        || nextPlanUpdatedAt !== (prev.planUpdatedAt || '')
        || mergedLastSeen !== prevLastSeen
        || seenByChanged) {
        const nextSeenBy = seenByChanged
          ? { ...prevSeenByMap, [user.id]: mergedSeenBy }
          : { ...prevSeenByMap };
        privateAccounts[acctKey] = {
          ...prev,
          provider: nextProvider,
          hint: nextHint,
          ...(nextPlan ? { plan: nextPlan } : {}),
          ...(nextPlanUpdatedAt ? { planUpdatedAt: nextPlanUpdatedAt } : {}),
          firstSeen: prev.firstSeen || nowIso,
          lastSeen: mergedLastSeen,
          seenBy: nextSeenBy
        };
        metaChanged = true;
      }
    }
    const agyAccounts = incoming.agyAccounts || null;
    if (agyAccounts) {
      if (archive.captureAccounts(user.id, targetDeviceId, agyAccounts)) changed = true;
      for (const [rawKey, meta] of Object.entries(agyAccounts.accounts || {})) {
        const acctKey = String(rawKey || '').trim().toLowerCase();
        if (!ACCOUNT_KEY_RE.test(acctKey)) continue;
        mergePrivateAccountMeta(acctKey, meta, {
          nextProvider: providerForAccountKey(acctKey),
          planMaxLen: 40
        });
      }
    }
    const quotaWindows = incoming.quotaWindows || null;
    if (quotaWindows) {
      const captureRes = archive.captureQuotaWindows(user.id, targetDeviceId, quotaWindows, now);
      if (captureRes.changed) changed = true;
      const qwWindowMetaByAcct = new Map();
      const nowSec = Math.floor(now / 1000);
      for (const win of (Array.isArray(quotaWindows.windows) ? quotaWindows.windows : [])) {
        const k = String(win?.accountKey || '').trim().toLowerCase();
        if (!QUOTA_ACCOUNT_KEY_RE.test(k)) continue;
        const obsSec = (typeof win.observedAtSec === 'number' && Number.isSafeInteger(win.observedAtSec) && win.observedAtSec > 0)
          ? win.observedAtSec
          : Math.min(nowSec, win.resetSec);
        const winPlan = cleanLabel(win.plan, 48);
        let entry = qwWindowMetaByAcct.get(k);
        if (!entry) {
          entry = {
            provider: QUOTA_PROVIDERS.has(win.provider) ? win.provider : providerForAccountKey(k),
            maxObsSec: obsSec,
            plan: winPlan,
            planObsSec: winPlan ? obsSec : 0
          };
          qwWindowMetaByAcct.set(k, entry);
        } else {
          if (obsSec > entry.maxObsSec) entry.maxObsSec = obsSec;
          if (winPlan) {
            const downgradingUltra = isUltraPlanDowngrade(entry.plan, winPlan);
            const upgradingUltra = isUltraPlanUpgrade(entry.plan, winPlan);
            if (!downgradingUltra && (!entry.plan || upgradingUltra || obsSec >= entry.planObsSec)) {
              entry.plan = winPlan;
              entry.planObsSec = Math.max(obsSec, entry.planObsSec);
            }
          }
        }
      }
      for (const [rawKey, meta] of Object.entries(quotaWindows.accounts || {})) {
        const acctKey = String(rawKey || '').trim().toLowerCase();
        if (!QUOTA_ACCOUNT_KEY_RE.test(acctKey)) continue;
        const prev = privateAccounts[acctKey];
        const nextProvider = QUOTA_PROVIDERS.has(meta?.provider)
          ? meta.provider
          : (prev?.provider || providerForAccountKey(acctKey));
        const winMeta = qwWindowMetaByAcct.get(acctKey);
        const fallbackLastSeen = winMeta && winMeta.maxObsSec > 0
          ? new Date(winMeta.maxObsSec * 1000).toISOString()
          : '';
        mergePrivateAccountMeta(acctKey, meta, {
          nextProvider,
          planMaxLen: 48,
          fallbackLastSeen
        });
      }
      for (const [acctKey, winMeta] of qwWindowMetaByAcct) {
        if (!winMeta.plan || !(winMeta.planObsSec > 0)) continue;
        const prev = privateAccounts[acctKey];
        const nextProvider = prev?.provider || winMeta.provider;
        const planIso = new Date(winMeta.planObsSec * 1000).toISOString();
        const obsIso = winMeta.maxObsSec > 0 ? new Date(winMeta.maxObsSec * 1000).toISOString() : planIso;
        mergePrivateAccountMeta(acctKey, {
          plan: winMeta.plan,
          planUpdatedAt: planIso,
          lastSeen: obsIso
        }, {
          nextProvider,
          planMaxLen: 48
        });
      }
    }
    if (metaChanged) {
      writeJsonAtomic(privateAccountsFile, privateAccounts);
      try { fs.chmodSync(privateAccountsFile, 0o600); } catch {}
      changed = true;
    }
    return changed;
  }

  function validateQuotaWindows(qw, now) {
    if (!isPlainObject(qw)) {
      throw new Error('quotaWindows must be an object');
    }
    if (qw.version !== 1) {
      throw new Error('quotaWindows.version must be 1');
    }
    if (qw.accounts !== undefined) {
      if (!isPlainObject(qw.accounts)) {
        throw new Error('quotaWindows.accounts must be an object');
      }
      const acctKeys = Object.keys(qw.accounts);
      if (acctKeys.length > QUOTA_MAX_ACCOUNTS) {
        throw new Error('quotaWindows.accounts exceeds max limit');
      }
      for (const acctKey of acctKeys) {
        if (!QUOTA_ACCOUNT_KEY_RE.test(acctKey)) {
          throw new Error('Invalid quotaWindows account key');
        }
        const meta = qw.accounts[acctKey];
        if (!isPlainObject(meta)) {
          throw new Error('Invalid quotaWindows account metadata');
        }
        if (meta.provider !== undefined && !QUOTA_PROVIDERS.has(meta.provider)) {
          throw new Error('Invalid quotaWindows account provider');
        }
        if (meta.hint !== undefined && (typeof meta.hint !== 'string' || meta.hint.length > 128)) {
          throw new Error('Invalid quotaWindows account hint');
        }
        if (meta.plan !== undefined && (typeof meta.plan !== 'string' || meta.plan.length > 128)) {
          throw new Error('Invalid quotaWindows account plan');
        }
        if (meta.lastSeen !== undefined && (typeof meta.lastSeen !== 'string' || meta.lastSeen.length > 64)) {
          throw new Error('Invalid quotaWindows account lastSeen');
        }
        if (meta.planUpdatedAt !== undefined && (typeof meta.planUpdatedAt !== 'string' || meta.planUpdatedAt.length > 64)) {
          throw new Error('Invalid quotaWindows account planUpdatedAt');
        }
      }
    }
    if (qw.windows !== undefined) {
      if (!Array.isArray(qw.windows)) {
        throw new Error('quotaWindows.windows must be an array');
      }
      if (qw.windows.length > QUOTA_MAX_WINDOWS) {
        throw new Error('quotaWindows.windows exceeds max limit');
      }
      const nowSec = Math.floor(now / 1000);
      const minResetSec = nowSec - QUOTA_PAST_WINDOW_SEC;
      const maxResetSec = nowSec + QUOTA_FUTURE_WINDOW_SEC;
      for (const win of qw.windows) {
        if (!isPlainObject(win)) {
          throw new Error('Invalid quota window entry');
        }
        if (!QUOTA_PROVIDERS.has(win.provider)) {
          throw new Error('Invalid quota window provider');
        }
        if (typeof win.accountKey !== 'string' || !QUOTA_ACCOUNT_KEY_RE.test(win.accountKey)) {
          throw new Error('Invalid quota window accountKey');
        }
        if (typeof win.pool !== 'string' || !QUOTA_POOL_RE.test(win.pool)) {
          throw new Error('Invalid quota window pool');
        }
        if (win.poolLabel !== undefined && (typeof win.poolLabel !== 'string' || win.poolLabel.length > 128)) {
          throw new Error('Invalid quota window poolLabel');
        }
        if (!QUOTA_WINDOW_KINDS.has(win.kind)) {
          throw new Error('Invalid quota window kind');
        }
        if (typeof win.windowMin !== 'number' || !Number.isInteger(win.windowMin) || win.windowMin < 60 || win.windowMin > 20160) {
          throw new Error('Invalid quota window windowMin');
        }
        if (typeof win.startSec !== 'number' || !Number.isSafeInteger(win.startSec) || win.startSec <= 0) {
          throw new Error('Invalid quota window startSec');
        }
        if (typeof win.resetSec !== 'number' || !Number.isSafeInteger(win.resetSec) || win.startSec >= win.resetSec) {
          throw new Error('Invalid quota window resetSec');
        }
        if (win.resetSec < minResetSec || win.resetSec > maxResetSec) {
          throw new Error('Quota window resetSec out of allowed range');
        }
        if (win.plan !== undefined && (typeof win.plan !== 'string' || win.plan.length > 128)) {
          throw new Error('Invalid quota window plan');
        }
        if (!QUOTA_SOURCES.has(win.source)) {
          throw new Error('Invalid quota window source');
        }
        if (win.observedAtSec !== undefined
          && (typeof win.observedAtSec !== 'number' || !Number.isSafeInteger(win.observedAtSec) || win.observedAtSec <= 0 || win.observedAtSec > maxResetSec)) {
          throw new Error('Invalid quota window observedAtSec');
        }
        if (!Array.isArray(win.pts) || win.pts.length > QUOTA_MAX_PTS_INCOMING) {
          throw new Error('Invalid quota window pts');
        }
        for (const pt of win.pts) {
          if (!Array.isArray(pt) || pt.length !== 2) {
            throw new Error('Invalid quota window pt entry');
          }
          const [dtMin, usedTenths] = pt;
          if (typeof dtMin !== 'number' || !Number.isFinite(dtMin) || dtMin < 0 || dtMin > win.windowMin + 15) {
            throw new Error('Invalid quota window pt dtMin');
          }
          if (typeof usedTenths !== 'number' || !Number.isFinite(usedTenths) || usedTenths < 0 || usedTenths > 1000) {
            throw new Error('Invalid quota window pt usedTenths');
          }
        }
        for (const field of ['tokens', 'cost', 'messages']) {
          const val = win[field];
          if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val) || val < 0)) {
            throw new Error(`Invalid quota window ${field}`);
          }
        }
      }
    }
  }

  function validateSidecars(incoming, now) {
    if (Object.hasOwn(incoming, 'displayName') && typeof incoming.displayName !== 'string') {
      throw new Error('displayName must be a string');
    }
    if (Object.hasOwn(incoming, 'agyAccounts') && (typeof incoming.agyAccounts !== 'object' || incoming.agyAccounts === null || Array.isArray(incoming.agyAccounts))) {
      throw new Error('agyAccounts must be an object');
    }
    if (Object.hasOwn(incoming, 'quotaWindows') && incoming.quotaWindows !== undefined) {
      validateQuotaWindows(incoming.quotaWindows, now);
    }
  }

  async function ingest(req, res, user, pathname) {
    const enc = parseContentEncoding(req);
    if (!enc.ok) {
      res.shouldKeepAlive = false;
      return json(res, 415, { error: 'unsupported_media_encoding', encoding: enc.encoding }, 'no-store', { connection: 'close' }, () => {
        if (!req.complete) req.destroy();
      });
    }

    const rawLength = req.headers['content-length'];
    let reserved;
    if (rawLength === undefined) {
      reserved = MAX_JSON_BODY_BYTES;
    } else {
      const trimmed = String(rawLength).trim();
      if (!/^\d+$/.test(trimmed)) {
        return json(res, 400, { error: 'bad_request', message: 'Invalid Content-Length' });
      }
      reserved = Number(trimmed);
      if (!Number.isSafeInteger(reserved) || reserved < 0) {
        return json(res, 400, { error: 'bad_request', message: 'Invalid Content-Length' });
      }
    }
    if (reserved > MAX_JSON_BODY_BYTES) {
      res.shouldKeepAlive = false;
      return json(res, 413, { error: 'payload_too_large' }, 'no-store', { connection: 'close' }, () => {
        if (!req.complete) req.destroy();
      });
    }

    const now = currentTime();
    const shanghaiTime = now + 8 * 60 * 60 * 1000;
    const day = new Date(shanghaiTime).toISOString().slice(0, 10);
    // Reserve before reading, including concurrent requests. Chunked requests reserve
    // the per-request maximum and return unused bytes when the stream closes.
    const reservation = archive.reserveUploadForUser(day, user.id, reserved, dailyUploadLimitBytes, dailyUserUploadLimitBytes);
    if (!reservation.ok) {
      res.setHeader('retry-after', String(Math.ceil((86400000 - shanghaiTime % 86400000) / 1000)));
      return json(res, 429, {
        error: 'daily_upload_limit',
        scope: reservation.scope,
        limitBytes: reservation.limitBytes,
        day,
        timeZone: 'Asia/Shanghai'
      });
    }

    let received = 0;
    let settled = false;
    let finished = false;
    let recorded = false;
    let deviceId = '';
    const recordTraffic = () => {
      if (!settled || !finished || recorded) return;
      recorded = true;
      archive.recordUpload(day, user.id, deviceId, received);
    };
    const settle = () => {
      if (settled) return;
      settled = true;
      archive.releaseUploadForUser(day, user.id, Math.max(0, reserved - received));
      recordTraffic();
    };
    req.once('end', settle);
    req.once('close', () => {
      if (!req.complete) finished = true;
      settle();
      recordTraffic();
    });

    try {
      const rawBuf = await readRawBody(req, MAX_JSON_BODY_BYTES, (n) => { received += n; });
      let jsonBuf = rawBuf;
      if (enc.encoding === 'gzip') {
        try {
          jsonBuf = await gunzipAsync(rawBuf, { maxOutputLength: MAX_JSON_BODY_BYTES });
        } catch (error) {
          if (error.code === 'ERR_BUFFER_TOO_LARGE' || error.code === 'ERR_OUT_OF_RANGE') {
            throw uploadError('payload_too_large', 413, 'Request body too large');
          }
          throw uploadError('invalid_gzip', 400, `Invalid gzip body: ${error.message}`);
        }
      }

      const text = jsonBuf.toString('utf8');
      let incoming;
      if (!text.trim()) {
        incoming = {};
      } else {
        try {
          incoming = JSON.parse(text);
        } catch (error) {
          throw new Error(`Invalid JSON body: ${error.message}`);
        }
      }
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        throw new Error('JSON body must be an object');
      }

      const hub = hubs.get(user.id);
      const reportedClientVersion = parseClientVersionHeader(req);

      if (pathname === '/api/ingest/heartbeat') {
        if (typeof incoming.deviceId !== 'string' || !incoming.deviceId.trim()) {
          throw new Error('deviceId_required');
        }
        if (typeof incoming.baseRevision !== 'string' || !incoming.baseRevision || incoming.baseRevision.length > 128) {
          throw new Error('baseRevision_required');
        }
        const targetId = incoming.deviceId;
        const key = nameKey(user.id, targetId);
        const record = hub.getDevices().find((entry) => entry.deviceId === targetId);
        if (!record
          || isPeriodExpired(record, 'today', now)
          || isPeriodExpired(record, 'month', now)
          || !uploadBaselines.matches(key, incoming.baseRevision)) {
          throw uploadError('upload_baseline_mismatch', 409);
        }
        deviceId = targetId;
        heartbeats.set(key, new Date(now).toISOString());
        recordClientVersion(user.id, targetId, reportedClientVersion);
        invalidatePublicCache();
        return json(res, 200, {
          ok: true,
          deviceId: targetId,
          upload: { version: 1, revision: incoming.baseRevision },
          capabilities: currentCapabilities()
        });
      }

      validateSidecars(incoming, now);
      const isDelta = pathname === '/api/ingest/delta';
      let basePayload;
      if (isDelta) {
        const deltaKey = typeof incoming.deviceId === 'string' && incoming.deviceId ? nameKey(user.id, incoming.deviceId) : '';
        const reconstructed = await uploadBaselines.prepare(deltaKey, incoming);
        basePayload = stripWrapperFields(reconstructed);
      } else {
        basePayload = stripWrapperFields(incoming);
      }

      const record = hub.ingest(basePayload);
      deviceId = record.deviceId;
      const key = nameKey(user.id, record.deviceId);
      heartbeats.delete(key);
      archive.captureDevice(user.id, record);

      const wantsAgyDelta = headerValue(req, 'x-token-usage-agy-delta') === '1';
      const wantsUploadDelta = headerValue(req, UPLOAD_HEADER) === UPLOAD_VERSION;
      const hasWrapperFields = Object.hasOwn(incoming, 'displayName')
        || Object.hasOwn(incoming, 'agyAccounts')
        || Object.hasOwn(incoming, 'quotaWindows');
      const allowDeltaBaseline = isDelta || wantsAgyDelta || (wantsUploadDelta && !hasWrapperFields);
      let upload;
      if (allowDeltaBaseline) {
        const cleanBaseline = stripSessionTextFromDeviceRecord(basePayload, { preserveSessionTitles: false });
        upload = uploadBaselines.commit(key, cleanBaseline);
      } else {
        uploadBaselines.forget(key);
      }

      recordClientVersion(user.id, record.deviceId, reportedClientVersion);
      applyDeviceSidecars(user, record.deviceId, incoming, now);
      invalidatePublicCache();

      const response = {
        ok: true,
        deviceId: record.deviceId,
        ...(upload ? { upload } : {}),
        capabilities: currentCapabilities()
      };
      return json(res, 200, wantsMinimalResponse(req) ? response : { ...response, stats: hub.getStats() });
    } catch (error) {
      if (error.code === 'request_aborted' || res.writableEnded || res.destroyed) return;
      if (error.status === 413 || error.code === 'payload_too_large' || error.code === 'ERR_BUFFER_TOO_LARGE') {
        res.shouldKeepAlive = false;
        return json(res, 413, { error: 'payload_too_large', message: error.message }, 'no-store', { connection: 'close' }, () => {
          if (!req.complete) req.destroy();
        });
      }
      if (error.status) {
        return json(res, error.status, { error: error.code || 'bad_request', message: error.message });
      }
      return json(res, 400, { error: 'bad_request', message: error.message });
    } finally {
      finished = true;
      recordTraffic();
    }
  }

  function deleteDevice(req, res, user, pathname) {
    let targetDeviceId;
    try {
      targetDeviceId = decodeURIComponent(pathname.slice('/api/devices/'.length));
    } catch {
      return json(res, 400, { error: 'bad_request', message: 'Invalid device ID' });
    }
    if (!targetDeviceId) return json(res, 400, { error: 'bad_request', message: 'deviceId_required' });
    const key = nameKey(user.id, targetDeviceId);
    uploadBaselines.forget(key);
    heartbeats.delete(key);
    hubs.get(user.id).deleteDevice(targetDeviceId);
    archive.deleteDevice(user.id, targetDeviceId);
    if (Object.hasOwn(deviceNames, key)) {
      delete deviceNames[key];
      writeJsonAtomic(namesFile, deviceNames);
    }
    if (clientVersions.delete(versionKey(user.id, targetDeviceId))) {
      persistClientVersions();
    }
    invalidatePublicCache();
    return json(res, 200, { ok: true, deviceId: targetDeviceId });
  }

  function handle(req, res) {
    if (stopping) return json(res, 503, { error: 'service_stopping' });
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return json(res, 400, { error: 'bad_request' }); }
    if (url.pathname === '/api/health' && req.method === 'GET') {
      return json(res, 200, {
        ok: true, role: 'hub', runtime: 'node-hub', version: 1, hubBuild: currentHubBuild('node-hub'),
        secretRequired: true, now: new Date().toISOString()
      });
    }
    if (url.pathname === '/api/public/stats' && req.method === 'GET') {
      return sendCachedJson(req, res, getPublicCache(), PUBLIC_CACHE_CONTROL);
    }
    if (url.pathname === '/api/public/monthly-share' && req.method === 'GET') {
      const group = url.searchParams.get('group') || '';
      const account = url.searchParams.get('account') || '';
      const usersParam = url.searchParams.get('users') || '';
      const clients = url.searchParams.get('clients') || '';
      const month = url.searchParams.get('month') || '';
      const cacheEntry = getPublicCache();
      const now = currentTime();
      if (!group && !account && !usersParam && !clients && !month) {
        return sendCachedJson(req, res, getDefaultMonthlyShareEntry(cacheEntry, now), PUBLIC_CACHE_CONTROL);
      }
      const value = buildMonthlyShareSnapshot(cacheEntry.internal, {
        group,
        account,
        users: usersParam,
        clients,
        month,
        now
      });
      if (!value) return json(res, 404, { error: 'not_found' });
      const rawStr = JSON.stringify(value);
      const etag = computeContentEtag(rawStr, value.generatedAt);
      const rawBuf = Buffer.from(rawStr);
      const gzipBuf = rawBuf.length > 1024 ? zlib.gzipSync(rawBuf, { level: 1 }) : null;
      return sendCachedJson(req, res, { etag, rawBuf, gzipBuf }, PUBLIC_CACHE_CONTROL);
    }
    if (url.pathname === '/api/public/uploads' && req.method === 'GET') return json(res, 200, uploadSnapshot());
    if (url.pathname.startsWith('/api/')) {
      const user = authorizedUser(req);
      if (!user) return json(res, 401, { error: 'unauthorized' });
      if (url.pathname === '/api/client-update') {
        if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
        const release = loadClientRelease();
        if (!release) return json(res, 404, { error: 'client_release_unavailable' });
        return sendCachedJson(req, res, release, 'no-store');
      }
      if (url.pathname === '/api/ingest/compact'
        || (req.method === 'PUT' && (url.pathname === '/api/fixed-ranges' || url.pathname === '/api/all-time-projects'))) {
        return json(res, 404, { error: 'not_found' });
      }
      if (req.method === 'POST' && (url.pathname === '/api/ingest' || url.pathname === '/api/ingest/delta' || url.pathname === '/api/ingest/heartbeat')) {
        return ingest(req, res, user, url.pathname);
      }
      if (req.method === 'DELETE' && url.pathname.startsWith('/api/devices/')) {
        return deleteDevice(req, res, user, url.pathname);
      }
      return proxyToHub(req, res, user);
    }
    const file = STATIC_FILES.get(url.pathname);
    if (!file || !['GET', 'HEAD'].includes(req.method)) return json(res, 404, { error: 'not_found' });
    const body = readStaticResponseBody(file[0]);
    res.writeHead(200, {
      'content-type': file[1],
      'content-length': body.length,
      'cache-control': file[0] === 'index.html' ? 'no-cache' : url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  const server = http.createServer(handle);
  server.requestTimeout = 30000;
  const externalServers = [];
  return {
    server, hubs, archive, publicSnapshot,
    async start(port = 17320, host = '127.0.0.1') {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
    },
    async enableTls(certFile, keyFile, tlsPort = 9443, httpPort = 80) {
      const tlsOptions = () => ({ cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile), minVersion: 'TLSv1.2' });
      const secure = https.createServer(tlsOptions(), handle);
      const plain = http.createServer((req, res) => {
        const match = req.url.match(/^\/\.well-known\/acme-challenge\/([A-Za-z0-9_-]+)$/);
        if (match) {
          const filename = path.join(ROOT, 'deploy/acme/.well-known/acme-challenge', match[1]);
          if (fs.existsSync(filename)) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(fs.readFileSync(filename)); }
          res.writeHead(404); return res.end();
        }
        res.writeHead(308, { location: `${PUBLIC_URL}${req.url.startsWith('/') ? req.url : '/'}` });
        res.end();
      });
      for (const [instance, port] of [[secure, tlsPort], [plain, httpPort]]) {
        externalServers.push(instance);
        await new Promise((resolve, reject) => { instance.once('error', reject); instance.listen(port, '0.0.0.0', resolve); });
      }
      process.on('SIGHUP', () => { try { secure.setSecureContext(tlsOptions()); console.log('TLS certificate reloaded'); } catch (error) { console.error('TLS reload failed:', error.message); } });
    },
    async stop() {
      stopping = true;
      const close = (instance) => new Promise((resolve) => { instance.closeAllConnections(); instance.close(resolve); });
      await Promise.all([close(server), ...externalServers.map(close)]);
      await Promise.all([...hubs.values()].map((hub) => hub.stop()));
      archive.close();
    }
  };
}

if (require.main === module) {
  process.umask(0o077);
  const cliPersistIntervalMs = process.env.HUB_PERSIST_INTERVAL_MS !== undefined && process.env.HUB_PERSIST_INTERVAL_MS !== ''
    ? Number(process.env.HUB_PERSIST_INTERVAL_MS)
    : 30000;
  createApp({ persistIntervalMs: cliPersistIntervalMs }).then(async (app) => {
    await app.start(Number(process.env.PORT || 17320));
    if (process.env.TLS_CERT && process.env.TLS_KEY) await app.enableTls(process.env.TLS_CERT, process.env.TLS_KEY, Number(process.env.TLS_PORT || 9443), Number(process.env.HTTP_PORT || 80));
    console.log('Token Usage is ready');
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => app.stop().then(() => process.exit(0)).catch((error) => { console.error(error.message); process.exit(1); }));
  }).catch((error) => { console.error(error.message); process.exit(1); });
}

module.exports = { createApp, readConfig, computeCanonicalClientVersion };
