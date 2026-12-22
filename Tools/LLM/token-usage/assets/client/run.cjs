'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const agentDir = __dirname;
const envPath = path.join(agentDir, '.env');
const stateDir = path.join(agentDir, 'state');

require('dotenv').config({ path: envPath, quiet: true });
try {
  if (fs.existsSync(envPath)) {
    const encodedName = fs.readFileSync(envPath, 'utf8')
      .match(/^TOKEN_MONITOR_DEVICE_NAME=(.+)$/m)?.[1]?.trim() || '';
    if (encodedName.startsWith('"')) {
      process.env.TOKEN_MONITOR_DEVICE_NAME = JSON.parse(encodedName);
    }
  }
} catch {}

function setDefaultEnv(key, value) {
  if (typeof process.env[key] === 'string' && process.env[key].trim() === '') {
    delete process.env[key];
  }
  process.env[key] ??= value;
}

// Safe headless env defaults (only when unset/blank so explicit .env or CLI flags always win)
setDefaultEnv('TOKEN_MONITOR_WATCH', '0');
setDefaultEnv('TOKEN_MONITOR_INTERVAL_MS', '3600000');
setDefaultEnv('TOKEN_MONITOR_LIMITS_ENABLED', '0');
setDefaultEnv('TOKEN_MONITOR_PROJECTS_ENABLED', '0');
setDefaultEnv('TOKEN_MONITOR_SYNC_SESSION_TITLES', '0');
setDefaultEnv('RAYON_NUM_THREADS', String(Math.min(2, Math.max(1, (os.cpus()?.length || 1)))));

let updater = null;
try { updater = require('./updater.cjs'); } catch {}

let agyAccounts = null;
let agyAccountsLoaded = false;
function getAgyAccounts() {
  if (!agyAccountsLoaded) {
    agyAccountsLoaded = true;
    try { agyAccounts = require('./agy-accounts.cjs'); } catch {}
  }
  return agyAccounts;
}

let quotaWindows = null;
let quotaWindowsLoaded = false;
function getQuotaWindows() {
  if (!quotaWindowsLoaded) {
    quotaWindowsLoaded = true;
    try { quotaWindows = require('./quota-windows.cjs'); } catch {}
  }
  return quotaWindows;
}

const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
const AGY_BUDGET_MARGIN_BYTES = 16 * 1024;
const GZIP_MIN_BYTES = 1024;
const AGY_DELTA_HEADER = 'x-token-usage-agy-delta';
const CLIENT_VERSION_HEADER = 'x-token-usage-client-version';
const GC_THRESHOLD_BYTES = 64 * 1024 * 1024;
const GC_MIN_INTERVAL_MS = 10_000;
const CATALOG_FILES = ['pricing-litellm.json', 'pricing-openrouter.json', 'pricing-models-dev.json'];

let patchesApplied = false;
let latestHistoryDaily = null;
let gcThresholdBytes = GC_THRESHOLD_BYTES;
let lastGcAt = 0;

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

function resolveTokenMonitorRoot(explicitRoot) {
  if (explicitRoot) return explicitRoot;
  try { return path.dirname(require.resolve('token-monitor/package.json')); } catch {}
  try { return path.dirname(require.resolve('token-monitor/package.json', { paths: [process.cwd(), agentDir] })); } catch {}
  return null;
}

function collectDeadHeap() {
  const startedAt = Date.now();
  if (startedAt - lastGcAt < GC_MIN_INTERVAL_MS) return;
  if (process.memoryUsage().heapUsed < gcThresholdBytes) return;
  lastGcAt = startedAt;
  const immediate = setImmediate(async () => {
    let session;
    try {
      const { Session } = require('node:inspector/promises');
      session = new Session();
      session.connect();
      await session.post('HeapProfiler.collectGarbage');
      gcThresholdBytes = Math.max(GC_THRESHOLD_BYTES, process.memoryUsage().heapUsed + 16 * 1024 * 1024);
    } catch {
      // Best-effort idle GC; inspector errors must never affect uploads.
    } finally {
      try { session?.disconnect(); } catch {}
    }
  });
  if (typeof immediate.unref === 'function') immediate.unref();
}

function defaultTokscaleConfigDir(env = process.env, platform = process.platform, homeDir = os.homedir()) {
  const override = env?.TOKSCALE_CONFIG_DIR;
  if (typeof override === 'string' && override.trim()) return override.trim();
  if (platform === 'darwin') return path.join(homeDir, '.config', 'tokscale');
  if (platform === 'win32') {
    const appData = (typeof env?.APPDATA === 'string' && env.APPDATA.trim())
      ? env.APPDATA.trim() : path.join(homeDir, 'AppData', 'Roaming');
    return path.join(appData, 'tokscale');
  }
  const xdg = env?.XDG_CONFIG_HOME;
  const configHome = (typeof xdg === 'string' && path.isAbsolute(xdg)) ? xdg : path.join(homeDir, '.config');
  return path.join(configHome, 'tokscale');
}

function hasLocalCursorArtifacts(tmRoot) {
  const home = os.homedir();
  const env = process.env;
  const platform = process.platform;
  let configDir = defaultTokscaleConfigDir(env, platform, home);
  try {
    const tc = require(path.join(tmRoot, 'src/shared/tokscaleConfig'));
    if (typeof tc?.tokscaleConfigDir === 'function') configDir = tc.tokscaleConfigDir({ env, platform, homeDir: home });
  } catch {}

  const credCandidates = [
    path.join(home, '.config', 'tokscale', 'cursor-credentials.json'),
    path.join(configDir, 'cursor-credentials.json')
  ];
  for (const cred of credCandidates) {
    try {
      const st = fs.statSync(cred);
      if (st.isFile() && st.size > 2) return true;
    } catch {}
  }

  try {
    const cacheDir = path.join(configDir, 'cursor-cache');
    if (fs.statSync(cacheDir).isDirectory() && fs.readdirSync(cacheDir).length > 0) return true;
  } catch {}

  let desktopCandidates = [];
  try {
    const ds = require(path.join(tmRoot, 'src/shared/providers/cursor/desktopState'));
    if (typeof ds?.cursorDesktopStateCandidates === 'function') {
      desktopCandidates = ds.cursorDesktopStateCandidates({ home, platform, env });
    }
  } catch {
    if (platform === 'darwin') {
      desktopCandidates = [path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'state.vscdb')];
    } else if (platform === 'win32') {
      const appData = String(env.APPDATA || '').trim();
      if (appData) desktopCandidates.push(path.join(appData, 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
      desktopCandidates.push(path.join(home, 'AppData', 'Roaming', 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
    } else {
      desktopCandidates = [path.join(home, '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb')];
    }
  }
  for (const stateFile of desktopCandidates) {
    try {
      if (fs.statSync(stateFile).isFile()) return true;
    } catch {}
  }
  return false;
}

function patchCursorUsageSource(tmRoot) {
  try {
    const cursorMod = require(path.join(tmRoot, 'src/shared/providers/cursor/usageSource'));
    if (typeof cursorMod?.createCursorUsageSource !== 'function') return;
    const origCreate = cursorMod.createCursorUsageSource;
    cursorMod.createCursorUsageSource = (options, ...rest) => {
      let suppressOnChangeDepth = 0;
      let patchedOptions = options;
      if (options && typeof options === 'object') {
        patchedOptions = { ...options };
        if (typeof options.onChange === 'function') {
          const origOnChange = options.onChange;
          patchedOptions.onChange = (event) => {
            if (suppressOnChangeDepth > 0) return;
            if (event && event.changed === false) return;
            return origOnChange(event);
          };
        }
        if (typeof options.sync === 'function') {
          const origSync = options.sync;
          patchedOptions.sync = async (syncOpts) => {
            if (!hasLocalCursorArtifacts(tmRoot)) return false;
            return origSync(syncOpts);
          };
        }
      }
      const source = origCreate(patchedOptions, ...rest);
      return {
        ...source,
        contextMatches: (next) => source.getSnapshot().revision > 0 && source.contextMatches(next),
        ensureContext: (next) => {
          if (source.getSnapshot().revision > 0) return source.ensureContext(next);
          suppressOnChangeDepth += 1;
          let result;
          try {
            result = source.readCache(next);
          } catch (error) {
            suppressOnChangeDepth = Math.max(0, suppressOnChangeDepth - 1);
            throw error;
          }
          return Promise.resolve(result).finally(() => {
            suppressOnChangeDepth = Math.max(0, suppressOnChangeDepth - 1);
          });
        }
      };
    };
  } catch {}
}

function patchPricingCatalog(tmRoot) {
  try {
    const pricingMod = require(path.join(tmRoot, 'src/shared/pricingCatalog'));
    if (typeof pricingMod?.createPricingCatalogRefresher !== 'function') return;
    let tokscaleConfigDirFn = (opts) => defaultTokscaleConfigDir(opts?.env || process.env);
    try {
      const tc = require(path.join(tmRoot, 'src/shared/tokscaleConfig'));
      if (typeof tc?.tokscaleConfigDir === 'function') tokscaleConfigDirFn = tc.tokscaleConfigDir;
    } catch {}

    const getRefreshMs = () => {
      const configured = Number(process.env.TOKEN_MONITOR_PRICING_REFRESH_MS);
      return Number.isFinite(configured) && configured >= 60_000 ? configured : 24 * 60 * 60 * 1000;
    };

    const catalogsFreshByStat = (options = {}, nowMs = Date.now()) => {
      const refreshMs = getRefreshMs();
      const cfgDir = tokscaleConfigDirFn(options);
      return CATALOG_FILES.every((name) => {
        const file = path.join(cfgDir, 'cache', name);
        try {
          const stat = fs.statSync(file);
          return stat.isFile() && stat.size > 16 && stat.mtimeMs <= nowMs + 60_000 && (nowMs - stat.mtimeMs) < refreshMs;
        } catch {
          return false;
        }
      });
    };

    pricingMod.catalogsFresh = catalogsFreshByStat;
    pricingMod.createPricingCatalogRefresher = (options = {}, timers = {}) => {
      const later = timers.setTimeout || setTimeout;
      const cancel = timers.clearTimeout || clearTimeout;
      const now = timers.now || Date.now;
      const random = timers.random || Math.random;
      let timer = null;
      let running = null;
      let stopped = false;
      let failures = 0;

      function pollDelayMs() {
        return Math.min(60 * 60 * 1000, getRefreshMs());
      }

      function arm(delay) {
        if (stopped) return;
        timer = later(run, delay);
        timer?.unref?.();
      }

      function run() {
        timer = null;
        if (stopped || running) return;
        if (catalogsFreshByStat(options, now())) {
          arm(pollDelayMs());
          return;
        }
        running = Promise.resolve()
          .then(() => options.refresh?.())
          .then(() => { failures = 0; })
          .catch((error) => {
            failures += 1;
            options.onError?.(error);
          })
          .finally(() => {
            // Suppress out-of-band onUpdate full scans; next hourly tick adopts new prices naturally.
            running = null;
            const retry = Math.min(30 * 60_000, 5 * 60_000 * 2 ** Math.min(failures - 1, 3));
            arm(failures ? retry * (1 + random() * 0.2) : pollDelayMs());
          });
      }

      return {
        start() { if (!stopped && !running && timer === null) arm(0); },
        stop() { stopped = true; if (timer !== null) cancel(timer); timer = null; },
        whenIdle() { return running || Promise.resolve(); }
      };
    };
  } catch {}
}

function patchUsageRuntime(tmRoot) {
  try {
    const usageRuntimeMod = require(path.join(tmRoot, 'src/shared/usage/usageRuntime'));
    if (typeof usageRuntimeMod?.createUsageRuntime !== 'function') return;
    const origCreateUsageRuntime = usageRuntimeMod.createUsageRuntime;
    usageRuntimeMod.createUsageRuntime = (options = {}, deps = {}) => {
      const nextOptions = process.env.TOKEN_MONITOR_NATIVE_RANGES === '1'
        ? options
        : { ...options, nativeRangesEnabled: false, dailySessionSyncEnabled: false };
      return origCreateUsageRuntime(nextOptions, deps);
    };
  } catch {}
}

function patchOpencodeSession(tmRoot) {
  try {
    const opencodeMod = require(path.join(tmRoot, 'src/shared/providers/opencode/session'));
    if (typeof opencodeMod?.resolveSessionMetadata !== 'function') return;
    let discoverDbPathsFn = null;
    try {
      const goLimits = require(path.join(tmRoot, 'src/shared/providers/opencode/goLimits'));
      if (typeof goLimits?.discoverDbPaths === 'function') discoverDbPathsFn = goLimits.discoverDbPaths;
    } catch {}

    const origResolve = opencodeMod.resolveSessionMetadata;
    const cacheByScope = new Map();

    const resolveDbPathsForContext = (context) => {
      const deps = context?.deps || {};
      if (Array.isArray(deps.opencodeDeps?.dbPaths)) return deps.opencodeDeps.dbPaths;
      if (!discoverDbPathsFn) return null;
      const baseEnv = deps.opencodeDeps?.env || process.env;
      if (deps.scopedHome) {
        const home = context.home || os.homedir();
        return discoverDbPathsFn({
          ...baseEnv,
          OPENCODE_DB: '',
          XDG_DATA_HOME: path.join(home, '.local', 'share'),
          HOME: home,
          USERPROFILE: home
        });
      }
      return discoverDbPathsFn(baseEnv);
    };

    opencodeMod.resolveSessionMetadata = (sessionIds, context = {}) => {
      const deps = context?.deps || {};
      if (typeof deps.readOpencodeMeta === 'function') {
        return origResolve(sessionIds, context);
      }
      const ids = Array.from(sessionIds || []).filter(Boolean).map(String);
      if (ids.length === 0) return new Map();

      const dbPaths = resolveDbPathsForContext(context);
      if (!Array.isArray(dbPaths)) return origResolve(sessionIds, context);
      if (dbPaths.length === 0) return new Map();

      const dbStamp = dbPaths.map((p) => `${p}=${databaseStamp(p)}`).join('|');
      const scopeKey = JSON.stringify([
        context.home || '',
        Boolean(deps.scopedHome),
        Boolean(context.resolveProjects),
        dbPaths
      ]);

      let cached = cacheByScope.get(scopeKey);
      if (!cached || cached.stamp !== dbStamp) {
        cached = { stamp: dbStamp, entries: new Map() };
        cacheByScope.set(scopeKey, cached);
      }

      const missing = [];
      for (const id of ids) {
        if (!cached.entries.has(id)) missing.push(id);
      }
      if (missing.length > 0) {
        const fresh = origResolve(new Set(missing), context);
        for (const id of missing) {
          cached.entries.set(id, fresh.has(id) ? fresh.get(id) : null);
        }
      }

      const out = new Map();
      for (const id of ids) {
        const val = cached.entries.get(id);
        if (val !== null && val !== undefined) out.set(id, { ...val });
      }
      return out;
    };
  } catch {}
}

function patchSyncPayload(tmRoot) {
  try {
    const syncMod = require(path.join(tmRoot, 'src/shared/syncPayload'));
    if (typeof syncMod?.createSyncPayloadUploader === 'function') {
      const origCreate = syncMod.createSyncPayloadUploader;
      syncMod.createSyncPayloadUploader = (...args) => {
        const uploader = origCreate(...args);
        const wrapped = async (fetchFn, url, options = {}) => {
          if (Array.isArray(options?.summary?.history?.daily)) {
            latestHistoryDaily = options.summary.history.daily;
          }
          try {
            return await uploader(fetchFn, url, options);
          } finally {
            collectDeadHeap();
          }
        };
        wrapped.resetHistory = uploader.resetHistory;
        return wrapped;
      };
    }
    if (typeof syncMod?.postSyncPayload === 'function') {
      const origPost = syncMod.postSyncPayload;
      syncMod.postSyncPayload = async (fetchFn, url, options = {}) => {
        if (Array.isArray(options?.summary?.history?.daily)) {
          latestHistoryDaily = options.summary.history.daily;
        }
        try {
          return await origPost(fetchFn, url, options);
        } finally {
          collectDeadHeap();
        }
      };
    }
  } catch {}
}

function isIdleDeltaPatch(patch) {
  if (!Array.isArray(patch)) return false;
  if (patch.length === 0) return true;
  return patch.every((op) => op && op.path === '/updatedAt');
}

function patchGlobalFetch({ autoUpdateEnabled = false, isOnce = false, isDryRun = false, localClientVersion = null } = {}) {
  const originalFetch = globalThis.fetch;
  if (typeof originalFetch !== 'function') return;

  let targetKey = null;
  let hubCaps = { gzip: 0, heartbeat: 0, agyDelta: 0, quotaWindows: 0 };
  let gzipRejected = false;
  let ackedAgyDayHashes = new Map();
  let ackedAgyAccountsKey = '';
  let ackedQuotaWindowHashes = new Map();
  let lastSentDisplayName = undefined;

  const autoUpdateActive = Boolean(autoUpdateEnabled && updater && localClientVersion);

  const resetHubState = () => {
    hubCaps = { gzip: 0, heartbeat: 0, agyDelta: 0, quotaWindows: 0 };
    gzipRejected = false;
    ackedAgyDayHashes = new Map();
    ackedAgyAccountsKey = '';
    ackedQuotaWindowHashes = new Map();
    lastSentDisplayName = undefined;
  };

  const updateHubCapsFromAck = (ack) => {
    if (!ack || typeof ack !== 'object') return;
    const caps = ack.capabilities;
    if (!caps || typeof caps !== 'object') return;
    hubCaps.gzip = !gzipRejected && (caps.gzip === 1 || caps.gzip === true) ? 1 : 0;
    hubCaps.heartbeat = caps.heartbeat === 1 || caps.heartbeat === true ? 1 : 0;
    hubCaps.agyDelta = caps.agyDelta === 1 || caps.agyDelta === true ? 1 : 0;
    hubCaps.quotaWindows = caps.quotaWindows === 1 || caps.quotaWindows === true ? 1 : 0;
  };

  const extractAuthHeaders = (hdrs) => {
    const out = {};
    const auth = hdrs.get('authorization');
    if (auth) out.authorization = auth;
    const secretHdr = hdrs.get('x-token-monitor-secret');
    if (secretHdr) out['x-token-monitor-secret'] = secretHdr;
    return out;
  };

  const handleHubAck = async (ack, hubOrigin, reqHeaders) => {
    updateHubCapsFromAck(ack);
    if (!autoUpdateActive) return;
    try {
      updater.markUpdateHealthy({ stateDir, version: localClientVersion });
    } catch {}
    const ackVersion = ack?.capabilities?.clientVersion;
    if (typeof ackVersion !== 'string' || !ackVersion || ackVersion === localClientVersion) {
      return;
    }
    const updatePromise = updater.maybeUpdate({
      root: agentDir,
      stateDir,
      hubOrigin,
      authHeaders: extractAuthHeaders(reqHeaders),
      ackVersion,
      localVersion: localClientVersion,
      isOnce,
      fetchFn: originalFetch
    }).catch((err) => {
      try { console.error(`[token-usage] auto-update error: ${err?.message || err}`); } catch {}
    });
    if (isOnce) {
      await updatePromise;
    }
  };

  const sendWithOptionalGzip = async (urlStr, options, headers, bodyStr) => {
    const rawBuf = Buffer.from(bodyStr, 'utf8');
    if (hubCaps.gzip === 1 && rawBuf.byteLength >= GZIP_MIN_BYTES && !headers.has('content-encoding')) {
      const gzBuf = zlib.gzipSync(rawBuf, { level: zlib.constants.Z_BEST_SPEED });
      if (gzBuf.byteLength < rawBuf.byteLength) {
        const gzHeaders = new Headers(headers);
        gzHeaders.set('content-encoding', 'gzip');
        const gzRes = await originalFetch(urlStr, { ...options, headers: gzHeaders, body: gzBuf });
        if (gzRes.status === 415 || gzRes.status === 400) {
          try { await gzRes.arrayBuffer(); } catch {}
          gzipRejected = true;
          hubCaps.gzip = 0;
          return originalFetch(urlStr, { ...options, headers, body: bodyStr });
        }
        return gzRes;
      }
    }
    return originalFetch(urlStr, { ...options, headers, body: bodyStr });
  };

  globalThis.fetch = async (input, options = {}) => {
    const method = String(
      options?.method || (typeof input === 'object' && input && 'method' in input ? input.method : 'GET')
    ).toUpperCase();
    if (method !== 'POST' || typeof options?.body !== 'string') {
      return originalFetch(input, options);
    }

    let parsedUrl;
    try {
      const rawUrl = typeof input === 'string' || input instanceof URL ? input : input?.url;
      parsedUrl = new URL(rawUrl);
    } catch {
      return originalFetch(input, options);
    }

    const isFullIngest = parsedUrl.pathname === '/api/ingest';
    const isDeltaIngest = parsedUrl.pathname === '/api/ingest/delta';
    const isHeartbeatIngest = parsedUrl.pathname === '/api/ingest/heartbeat';
    if (!isFullIngest && !isDeltaIngest && !isHeartbeatIngest) {
      return originalFetch(input, options);
    }

    if (isHeartbeatIngest) {
      if (typeof localClientVersion === 'string' && localClientVersion) {
        const hbDirectHeaders = new Headers(options.headers || {});
        hbDirectHeaders.set(CLIENT_VERSION_HEADER, localClientVersion);
        return originalFetch(input, { ...options, headers: hbDirectHeaders });
      }
      return originalFetch(input, options);
    }

    let parsed;
    try {
      parsed = JSON.parse(options.body);
    } catch {
      return originalFetch(input, options);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return originalFetch(input, options);
    }

    const headers = new Headers(options.headers || {});
    headers.set(AGY_DELTA_HEADER, '1');
    if (typeof localClientVersion === 'string' && localClientVersion) {
      headers.set(CLIENT_VERSION_HEADER, localClientVersion);
    }
    const authIdentity = headers.get('authorization') || headers.get('x-token-monitor-secret') || '';
    const baseEndpoint = parsedUrl.pathname.replace(/\/delta$/, '');
    const nextTargetKey = `${parsedUrl.origin}${baseEndpoint}\0${authIdentity}`;
    if (targetKey !== nextTargetKey) {
      resetHubState();
      targetKey = nextTargetKey;
    }

    const configuredName = process.env.TOKEN_MONITOR_DEVICE_NAME || '';
    const agy = getAgyAccounts();
    const agyEnabled = Boolean(agy && String(process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') !== '0');
    const qwMod = getQuotaWindows();
    const quotaEnabled = Boolean(qwMod && String(process.env.TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED ?? '1') !== '0');

    const collectExtraAccountInputs = (historyDaily) => {
      if (!qwMod) return {};
      const extra = {};
      try {
        if (typeof qwMod.collectCodexAccountDaily === 'function') {
          const codex = qwMod.collectCodexAccountDaily({ stateDir, historyDaily });
          if (codex && codex.accounts && codex.dailyByDate) {
            extra.extraAccounts = codex.accounts;
            extra.extraDailyByDate = codex.dailyByDate;
          }
        }
      } catch {}
      try {
        if (typeof qwMod.getKnownAgyPlans === 'function') {
          extra.agyPlans = qwMod.getKnownAgyPlans(stateDir);
        }
      } catch {}
      return extra;
    };

    if (isFullIngest) {
      if (Array.isArray(parsed?.history?.daily)) {
        latestHistoryDaily = parsed.history.daily;
      }
      const historyDaily = Array.isArray(latestHistoryDaily) ? latestHistoryDaily : [];
      let nextPayload = parsed;
      let changed = false;
      if (configuredName) {
        nextPayload = { ...nextPayload, displayName: configuredName };
        changed = true;
      }

      const pendingQuotaHashes = new Map();
      if (quotaEnabled) {
        try {
          const baseBytes = Buffer.byteLength(changed ? JSON.stringify(nextPayload) : options.body, 'utf8');
          const quotaBudget = Math.min(512 * 1024, Math.max(0, MAX_JSON_BODY_BYTES - AGY_BUDGET_MARGIN_BYTES - baseBytes));
          if (quotaBudget > 256) {
            const qw = await qwMod.collectQuotaWindowsPayload({
              stateDir,
              historyDaily,
              maxBytes: quotaBudget,
              collectWindowHashes: pendingQuotaHashes,
              baseFetch: originalFetch,
              skipLiveProbes: isDryRun
            });
            if (qw && Array.isArray(qw.windows) && qw.windows.length > 0) {
              nextPayload = { ...nextPayload, quotaWindows: qw };
              changed = true;
            }
          }
        } catch {}
      }

      const pendingDayHashes = new Map();
      let pendingAccountsKey = '';
      if (agyEnabled) {
        try {
          const baseBytes = Buffer.byteLength(changed ? JSON.stringify(nextPayload) : options.body, 'utf8');
          const agyBudget = Math.min(512 * 1024, Math.max(0, MAX_JSON_BODY_BYTES - AGY_BUDGET_MARGIN_BYTES - baseBytes));
          if (agyBudget > 256) {
            const extraInputs = collectExtraAccountInputs(historyDaily);
            const enriched = agy.enrichIngestPayload(nextPayload, {
              stateDir,
              maxBytes: agyBudget,
              collectDayHashes: pendingDayHashes,
              onAccountsKey: (k) => { pendingAccountsKey = k; },
              ...extraInputs
            });
            if (enriched !== nextPayload) {
              nextPayload = enriched;
              changed = true;
            }
          }
        } catch {}
      }

      const bodyStr = changed ? JSON.stringify(nextPayload) : options.body;
      const res = await sendWithOptionalGzip(parsedUrl.toString(), options, headers, bodyStr);
      if (res.status === 409) {
        resetHubState();
      } else if (res.ok) {
        ackedAgyDayHashes = pendingDayHashes;
        ackedAgyAccountsKey = pendingAccountsKey;
        ackedQuotaWindowHashes = pendingQuotaHashes;
        if (configuredName) lastSentDisplayName = configuredName;
        if (typeof res.clone === 'function') {
          const ack = await res.clone().json().catch(() => null);
          await handleHubAck(ack, parsedUrl.origin, headers);
        }
      }
      return res;
    }

    // POST /api/ingest/delta
    const historyDaily = Array.isArray(latestHistoryDaily) ? latestHistoryDaily : [];
    const sendDisplayName = Boolean(configuredName && configuredName !== lastSentDisplayName);
    let nextPayload = parsed;
    let changed = false;
    if (sendDisplayName) {
      nextPayload = { ...nextPayload, displayName: configuredName };
      changed = true;
    }

    const pendingQuotaHashes = new Map();
    let hasQuotaSidecar = false;
    if (quotaEnabled && hubCaps.quotaWindows === 1) {
      try {
        const baseBytes = Buffer.byteLength(changed ? JSON.stringify(nextPayload) : options.body, 'utf8');
        const quotaBudget = Math.min(512 * 1024, Math.max(0, MAX_JSON_BODY_BYTES - AGY_BUDGET_MARGIN_BYTES - baseBytes));
        if (quotaBudget > 256) {
          const qw = await qwMod.collectQuotaWindowsPayload({
            stateDir,
            historyDaily,
            maxBytes: quotaBudget,
            ackedWindowHashes: ackedQuotaWindowHashes,
            collectWindowHashes: pendingQuotaHashes,
            baseFetch: originalFetch,
            skipLiveProbes: isDryRun
          });
          if (qw && Array.isArray(qw.windows) && qw.windows.length > 0) {
            nextPayload = { ...nextPayload, quotaWindows: qw };
            hasQuotaSidecar = true;
            changed = true;
          }
        }
      } catch {}
    }

    const pendingDayHashes = new Map();
    let pendingAccountsKey = '';
    let hasAgySidecar = false;
    if (agyEnabled) {
      try {
        const baseBytes = Buffer.byteLength(changed ? JSON.stringify(nextPayload) : options.body, 'utf8');
        const agyBudget = Math.min(512 * 1024, Math.max(0, MAX_JSON_BODY_BYTES - AGY_BUDGET_MARGIN_BYTES - baseBytes));
        if (agyBudget > 256) {
          const extraInputs = collectExtraAccountInputs(historyDaily);
          const synthetic = { history: { daily: historyDaily } };
          const enriched = agy.enrichIngestPayload(synthetic, {
            stateDir,
            maxBytes: agyBudget,
            ackedDayHashes: ackedAgyDayHashes,
            ackedAccountsKey: ackedAgyAccountsKey,
            collectDayHashes: pendingDayHashes,
            onAccountsKey: (k) => { pendingAccountsKey = k; },
            ...extraInputs
          });
          if (enriched && enriched.agyAccounts) {
            nextPayload = { ...nextPayload, agyAccounts: enriched.agyAccounts };
            hasAgySidecar = true;
            changed = true;
          }
        }
      } catch {}
    }

    // Idle heartbeat conversion when delta only touches /updatedAt (or empty) and zero sidecar changes
    if (
      hubCaps.heartbeat === 1
      && !sendDisplayName
      && !hasAgySidecar
      && !hasQuotaSidecar
      && isIdleDeltaPatch(parsed.patch)
      && typeof parsed.deviceId === 'string' && parsed.deviceId.length > 0
      && typeof parsed.baseRevision === 'string' && parsed.baseRevision.length > 0
    ) {
      const hbUrl = new URL(parsedUrl.toString());
      hbUrl.pathname = parsedUrl.pathname.replace(/\/delta$/, '/heartbeat');
      const hbHeaders = new Headers(headers);
      if (!hbHeaders.has('content-type')) hbHeaders.set('content-type', 'application/json');
      const hbBody = JSON.stringify({ deviceId: parsed.deviceId, baseRevision: parsed.baseRevision });
      const hbRes = await originalFetch(hbUrl.toString(), { ...options, headers: hbHeaders, body: hbBody });
      if (hbRes.status === 404 || hbRes.status === 405) {
        try { await hbRes.arrayBuffer(); } catch {}
        hubCaps.heartbeat = 0;
        // Fall through to send normal delta
      } else {
        if (hbRes.status === 409) {
          resetHubState();
        } else if (hbRes.ok && typeof hbRes.clone === 'function') {
          const ack = await hbRes.clone().json().catch(() => null);
          await handleHubAck(ack, parsedUrl.origin, hbHeaders);
        }
        return hbRes;
      }
    }

    const bodyStr = changed ? JSON.stringify(nextPayload) : options.body;
    const res = await sendWithOptionalGzip(parsedUrl.toString(), options, headers, bodyStr);
    if (res.status === 409) {
      resetHubState();
    } else if (res.ok) {
      for (const [date, hash] of pendingDayHashes.entries()) {
        ackedAgyDayHashes.set(date, hash);
      }
      if (pendingAccountsKey) ackedAgyAccountsKey = pendingAccountsKey;
      for (const [winKey, hash] of pendingQuotaHashes.entries()) {
        ackedQuotaWindowHashes.set(winKey, hash);
      }
      if (sendDisplayName) lastSentDisplayName = configuredName;
      if (typeof res.clone === 'function') {
        const ack = await res.clone().json().catch(() => null);
        await handleHubAck(ack, parsedUrl.origin, headers);
      }
    }
    return res;
  };
}

function applyPreloadPatches(explicitRoot, { autoUpdateEnabled = false, isOnce = false, localClientVersion = undefined } = {}) {
  if (patchesApplied) return;
  patchesApplied = true;

  const isDryRun = process.argv.includes('--dry-run') || process.argv.includes('--dryRun');
  let resolvedClientVersion = localClientVersion;
  if (resolvedClientVersion === undefined && updater) {
    try {
      resolvedClientVersion = updater.computeLocalClientVersion(agentDir);
    } catch {
      resolvedClientVersion = null;
    }
  }
  const agy = getAgyAccounts();
  if (!isDryRun && agy && String(process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') !== '0') {
    try { agy.startAuthWatcher({ stateDir }); } catch {}
  }

  patchGlobalFetch({ autoUpdateEnabled, isOnce, isDryRun, localClientVersion: resolvedClientVersion || null });

  const tmRoot = resolveTokenMonitorRoot(explicitRoot);
  if (tmRoot) {
    patchCursorUsageSource(tmRoot);
    patchPricingCatalog(tmRoot);
    patchUsageRuntime(tmRoot);
    patchOpencodeSession(tmRoot);
    patchSyncPayload(tmRoot);
  }
}

async function sleepWithSignals(ms) {
  await new Promise((resolve) => {
    const onSignal = () => {
      clearTimeout(timer);
      process.exit(0);
    };
    const timer = setTimeout(() => {
      process.removeListener('SIGTERM', onSignal);
      process.removeListener('SIGINT', onSignal);
      process.removeListener('SIGHUP', onSignal);
      resolve();
    }, ms);
    process.once('SIGTERM', onSignal);
    process.once('SIGINT', onSignal);
    process.once('SIGHUP', onSignal);
  });
}

async function runSingleProcess() {
  const respawnDelayRaw = process.env.TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS;
  if (respawnDelayRaw !== undefined) {
    delete process.env.TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS;
    const respawnDelayMs = Math.min(5000, Math.max(0, Number(respawnDelayRaw) || 0));
    if (respawnDelayMs > 0) await sleepWithSignals(respawnDelayMs);
  }

  const isOnce = process.argv.includes('--once');
  const isDryRun = process.argv.includes('--dry-run') || process.argv.includes('--dryRun');
  const isOneShot = isOnce || isDryRun || process.argv.includes('--accounts');

  const autoUpdateEnabled = Boolean(
    updater && updater.isAutoUpdateEnabled({ argv: process.argv.slice(2), env: process.env })
  );

  if (autoUpdateEnabled) {
    try {
      updater.checkBootHealthAndRollback({
        root: agentDir,
        stateDir,
        isOnce
      });
    } catch (err) {
      try { console.error(`[token-usage] boot health check error: ${err?.message || err}`); } catch {}
    }
  }

  let localClientVersion = null;
  if (updater) {
    try {
      localClientVersion = updater.computeLocalClientVersion(agentDir);
    } catch {}
  }

  const jitterMs = Number(process.env.TOKEN_MONITOR_STARTUP_JITTER_MS || 0);
  if (!isOneShot && Number.isFinite(jitterMs) && jitterMs > 0) {
    const waitMs = Math.floor(Math.random() * jitterMs);
    if (waitMs > 0) await sleepWithSignals(waitMs);
  }

  const root = path.dirname(require.resolve('token-monitor/package.json'));
  process.chdir(root);

  const ensureMod = require(path.join(root, 'scripts/ensure-vendored-tokscale.js'));
  await ensureMod.ensureVendoredTokscale({ log: (...args) => console.error(...args) });

  applyPreloadPatches(root, { autoUpdateEnabled, isOnce, localClientVersion });
  require(path.join(root, 'src/agent/agent.js'));
}

if (require.main !== module) {
  applyPreloadPatches();
} else if (process.argv.includes('--accounts')) {
  const agy = getAgyAccounts();
  if (!agy) {
    console.error('agy-accounts.cjs is not installed in this directory.');
    process.exit(1);
  }
  const rows = agy.summarizeLocalAccounts({ stateDir });
  const qwMod = getQuotaWindows();
  const agyPlans = typeof qwMod?.getKnownAgyPlans === 'function' ? qwMod.getKnownAgyPlans(stateDir) : {};
  for (const row of rows) {
    if (!row.provider && row.accountKey !== 'unattributed') row.provider = 'antigravity';
    const planEntry = agyPlans[row.accountKey];
    const planLabel = typeof planEntry === 'string' ? planEntry : (planEntry?.plan || '');
    if (planLabel) row.plan = planLabel;
  }
  if (typeof qwMod?.collectCodexAccountDaily === 'function') {
    try {
      const codex = qwMod.collectCodexAccountDaily({ stateDir });
      const codexTotals = new Map();
      for (const [date, byAcct] of codex.dailyByDate.entries()) {
        for (const [key, stats] of Object.entries(byAcct)) {
          const meta = codex.accounts[key] || {};
          const cur = codexTotals.get(key) || {
            accountKey: key,
            provider: 'codex',
            hint: meta.hint || '',
            plan: meta.plan || '',
            tokens: 0,
            messages: 0,
            days: 0,
            lastDate: ''
          };
          cur.tokens += stats.tokens || 0;
          cur.messages += stats.messages || 0;
          cur.days += 1;
          if (date > cur.lastDate) cur.lastDate = date;
          codexTotals.set(key, cur);
        }
      }
      for (const row of codexTotals.values()) rows.push(row);
      rows.sort((a, b) => b.tokens - a.tokens || a.accountKey.localeCompare(b.accountKey));
    } catch {}
  }
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(rows, null, 2));
  } else if (rows.length === 0) {
    console.log('No Antigravity or Codex accounts detected on this machine yet.');
  } else {
    console.log('Detected local accounts (privacy-hashed IDs):');
    for (const row of rows) {
      const tag = row.provider === 'codex' ? 'Codex' : (row.accountKey === 'unattributed' ? '' : 'AGY');
      const metaParts = [row.hint || 'masked', tag, row.plan].filter(Boolean).join(' · ');
      const label = row.accountKey === 'unattributed'
        ? 'unattributed (older/IDE pre-tracking)'
        : `${row.accountKey}  (${metaParts})`;
      console.log(`  ${label}  tokens=${row.tokens.toLocaleString()}  days=${row.days}  last=${row.lastDate || '-'}`);
    }
  }
} else {
  runSingleProcess().catch((error) => {
    console.error(error?.message || error || 'Unable to start collector');
    process.exit(1);
  });
}
