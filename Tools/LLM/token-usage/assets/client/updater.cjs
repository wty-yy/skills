'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn, spawnSync } = require('node:child_process');

const MANAGED_FILE_RE = /^[a-z0-9][a-z0-9._-]*\.cjs$/;
const VERSION_RE = /^[0-9a-f]{16,64}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const REQUIRED_FILES = ['run.cjs', 'agy-accounts.cjs'];
const MAX_MANAGED_FILES = 16;
const MAX_TOTAL_BYTES = 1024 * 1024;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const COOLDOWN_MS = 6 * 60 * 60 * 1000;
const DEFAULT_JITTER_MS = 15_000;
const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const DEFAULT_CHECK_TIMEOUT_MS = 15_000;
const DEFAULT_TEST_TIMEOUT_MS = 45_000;
const MAX_BOOT_ATTEMPTS = 2;
const RESPAWN_DELAY_MS = 2000;
const MAX_FAILED_VERSIONS_KEPT = 32;

const STATE_FILENAME = 'update-state.json';
const BACKUP_DIRNAME = 'update-backup';
const BACKUP_MANIFEST_FILENAME = 'manifest.json';

const inFlightRoots = new Set();
const pendingVerifyMemory = new Map();

function asciiCompare(a, b) {
  return a < b ? -1 : (a > b ? 1 : 0);
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isManagedFilename(name) {
  return typeof name === 'string' && MANAGED_FILE_RE.test(name);
}

function isAutoUpdateEnabled({ argv = process.argv.slice(2), env = process.env } = {}) {
  if (String(env?.TOKEN_MONITOR_AUTO_UPDATE ?? '1').trim() === '0') return false;
  const args = Array.isArray(argv) ? argv : [];
  if (args.includes('--dry-run') || args.includes('--dryRun') || args.includes('--accounts')) return false;
  return true;
}

function detectRestartMode({ platform = process.platform, env = process.env, isOnce = false } = {}) {
  if (isOnce) return 'once';
  if (platform !== 'win32') {
    if (Boolean(env?.INVOCATION_ID)) return 'systemd';
    if (Boolean(env?.XPC_SERVICE_NAME && env.XPC_SERVICE_NAME !== '0')) return 'launchd';
  }
  return 'respawn';
}

function sleepSync(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.floor(ms));
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* fallback busy-wait */ }
  }
}

function sleepAsync(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, Math.floor(ms));
    if (typeof timer.unref === 'function') timer.unref();
  });
}

function isRetryableFsError(err) {
  const code = err?.code;
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
}

function writeFileAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(filePath);
  const tmpPath = path.join(dir, `.${base}.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`);
  const retryDelays = [25, 50, 100, 150, 200, 250];
  try {
    fs.writeFileSync(tmpPath, data);
    for (let attempt = 0; ; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        return;
      } catch (err) {
        if (!isRetryableFsError(err) || attempt >= retryDelays.length) throw err;
        sleepSync(retryDelays[attempt]);
      }
    }
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  }
}

function unlinkWithRetry(filePath) {
  const retryDelays = [25, 50, 100, 150, 200];
  for (let attempt = 0; ; attempt += 1) {
    try {
      fs.unlinkSync(filePath);
      return true;
    } catch (err) {
      if (err?.code === 'ENOENT') return false;
      if (!isRetryableFsError(err) || attempt >= retryDelays.length) throw err;
      sleepSync(retryDelays[attempt]);
    }
  }
}

function computeBundleVersion(fileHashes) {
  const entries = fileHashes instanceof Map
    ? Array.from(fileHashes.entries())
    : Object.entries(fileHashes || {});
  const names = entries.map(([name]) => name).sort(asciiCompare);
  const lookup = fileHashes instanceof Map ? (n) => fileHashes.get(n) : (n) => fileHashes[n];
  const canonical = names.map((name) => `${name}:${lookup(name)}\n`).join('');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex').slice(0, 16);
}

function listManagedFiles(dir) {
  let dirents;
  try {
    dirents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const names = [];
  for (const dirent of dirents) {
    if (!isManagedFilename(dirent.name)) continue;
    if (dirent.isFile()) {
      names.push(dirent.name);
    }
  }
  names.sort(asciiCompare);
  return names;
}

function scanLocalClientBundle(root) {
  if (!root || typeof root !== 'string') return null;
  const names = listManagedFiles(root);
  if (names.length < REQUIRED_FILES.length || names.length > MAX_MANAGED_FILES) return null;
  for (const reqFile of REQUIRED_FILES) {
    if (!names.includes(reqFile)) return null;
  }

  const files = Object.create(null);
  const hashes = Object.create(null);
  let totalBytes = 0;
  for (const name of names) {
    const fp = path.join(root, name);
    let buf;
    try {
      buf = fs.readFileSync(fp);
    } catch {
      return null;
    }
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) return null;
    const hash = sha256Hex(buf);
    files[name] = { sha256: hash, size: buf.byteLength };
    hashes[name] = hash;
  }

  return {
    version: computeBundleVersion(hashes),
    totalBytes,
    names,
    files
  };
}

function computeLocalClientVersion(root) {
  const bundle = scanLocalClientBundle(root);
  return bundle ? bundle.version : null;
}

function stateFilePath(stateDir) {
  return path.join(stateDir, STATE_FILENAME);
}

function backupDirPath(stateDir) {
  return path.join(stateDir, BACKUP_DIRNAME);
}

function defaultState() {
  return {
    schemaVersion: 1,
    pendingVerify: false,
    bootAttempts: 0,
    previousVersion: null,
    targetVersion: null,
    appliedFiles: [],
    backupFiles: [],
    appliedAt: null,
    verifiedAt: null,
    failedVersions: {}
  };
}

function readUpdateState(stateDir) {
  try {
    const raw = fs.readFileSync(stateFilePath(stateDir), 'utf8');
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return defaultState();
    return {
      ...defaultState(),
      ...parsed,
      failedVersions: isPlainObject(parsed.failedVersions) ? { ...parsed.failedVersions } : {}
    };
  } catch {
    return defaultState();
  }
}

function pruneFailedVersions(failedVersions, nowMs, cooldownMs = COOLDOWN_MS) {
  if (!isPlainObject(failedVersions)) return {};
  const entries = Object.entries(failedVersions)
    .filter(([ver, meta]) => (
      VERSION_RE.test(ver)
      && isPlainObject(meta)
      && Number.isFinite(meta.at)
      && (nowMs - meta.at) < cooldownMs * 4
    ))
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_FAILED_VERSIONS_KEPT);
  const out = {};
  for (const [ver, meta] of entries) out[ver] = meta;
  return out;
}

function writeUpdateState(stateDir, state, { nowMs = Date.now(), cooldownMs = COOLDOWN_MS } = {}) {
  const normalized = {
    ...defaultState(),
    ...state,
    schemaVersion: 1,
    failedVersions: pruneFailedVersions(state?.failedVersions, nowMs, cooldownMs)
  };
  writeFileAtomic(stateFilePath(stateDir), JSON.stringify(normalized, null, 2) + '\n');
  pendingVerifyMemory.set(path.resolve(stateDir), Boolean(normalized.pendingVerify));
  return normalized;
}

function recordFailedVersion(stateDir, version, reason, { nowMs = Date.now(), cooldownMs = COOLDOWN_MS } = {}) {
  if (!stateDir || !VERSION_RE.test(String(version || ''))) return;
  const state = readUpdateState(stateDir);
  state.failedVersions[version] = { at: nowMs, reason: String(reason || 'unknown') };
  writeUpdateState(stateDir, state, { nowMs, cooldownMs });
}

function getFailureCooldown(state, version, { nowMs = Date.now(), cooldownMs = COOLDOWN_MS } = {}) {
  const entry = state?.failedVersions?.[version];
  if (!isPlainObject(entry) || !Number.isFinite(entry.at)) return null;
  if (nowMs - entry.at < cooldownMs) return entry;
  return null;
}

function executeRestart({
  root,
  isOnce = false,
  mode,
  prevVersion = '',
  nextVersion = '',
  reason = 'updated',
  platform = process.platform,
  env = process.env,
  argv = process.argv.slice(2),
  execPath = process.execPath,
  log = (...args) => console.error(...args),
  spawnFn = spawn,
  spawnSyncFn = spawnSync,
  exitFn = (code) => process.exit(code)
}) {
  const restartMode = mode || detectRestartMode({ platform, env, isOnce });
  const label = reason === 'rollback'
    ? `auto-update rolled back ${prevVersion || 'unknown'} -> ${nextVersion || 'previous'}`
    : `auto-updated client ${prevVersion || 'unknown'} -> ${nextVersion || 'unknown'}`;

  if (restartMode === 'once') {
    if (reason === 'rollback') {
      log(`[token-usage] ${label}; re-running restored version`);
      const res = spawnSyncFn(execPath, [path.join(root, 'run.cjs'), ...argv], {
        cwd: root,
        stdio: 'inherit',
        env: { ...env },
        windowsHide: true
      });
      exitFn(typeof res?.status === 'number' ? res.status : 0);
      return { restarted: true, mode: 'once-rollback-respawn' };
    }
    log(`[token-usage] ${label}; next scheduled run will use the new version`);
    return { restarted: false, mode: 'once' };
  }

  if (restartMode === 'systemd' || restartMode === 'launchd') {
    log(`[token-usage] ${label}; restarting via service manager`);
    exitFn(0);
    return { restarted: true, mode: restartMode };
  }

  log(`[token-usage] ${label}; respawning detached process`);
  const childEnv = {
    ...env,
    TOKEN_MONITOR_UPDATE_RESPAWN_DELAY_MS: String(RESPAWN_DELAY_MS)
  };
  const child = spawnFn(execPath, [path.join(root, 'run.cjs'), ...argv], {
    cwd: root,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: childEnv
  });
  if (child && typeof child.unref === 'function') child.unref();
  exitFn(0);
  return { restarted: true, mode: 'respawn' };
}

function restoreBackupFiles(root, stateDir, state) {
  const bDir = backupDirPath(stateDir);
  const backupFilesOnDisk = listManagedFiles(bDir);
  const recordedBackup = Array.isArray(state?.backupFiles)
    ? state.backupFiles.filter((n) => isManagedFilename(n) && backupFilesOnDisk.includes(n))
    : [];
  const filesToRestore = recordedBackup.length >= REQUIRED_FILES.length
    ? recordedBackup.slice().sort(asciiCompare)
    : backupFilesOnDisk;

  for (const reqFile of REQUIRED_FILES) {
    if (!filesToRestore.includes(reqFile)) {
      return { ok: false, reason: 'backup_incomplete', restoredFiles: [], removedFiles: [] };
    }
  }

  // Read all backup buffers into memory first so a partial/unreadable backup never mutates live files.
  const backupBuffers = new Map();
  for (const name of filesToRestore) {
    backupBuffers.set(name, fs.readFileSync(path.join(bDir, name)));
  }

  for (const [name, buf] of backupBuffers.entries()) {
    writeFileAtomic(path.join(root, name), buf);
  }

  const restoreSet = new Set(filesToRestore);
  const applied = Array.isArray(state?.appliedFiles) ? state.appliedFiles : [];
  const removedFiles = [];
  for (const name of applied) {
    if (!isManagedFilename(name) || restoreSet.has(name)) continue;
    if (unlinkWithRetry(path.join(root, name))) {
      removedFiles.push(name);
    }
  }

  return { ok: true, restoredFiles: filesToRestore, removedFiles };
}

function checkBootHealthAndRollback({
  root,
  stateDir,
  isOnce = false,
  now = Date.now,
  platform = process.platform,
  env = process.env,
  argv = process.argv.slice(2),
  execPath = process.execPath,
  log = (...args) => console.error(...args),
  restart = true,
  onRestart,
  spawnFn = spawn,
  spawnSyncFn = spawnSync,
  exitFn = (code) => process.exit(code)
} = {}) {
  if (!root || !stateDir) return { action: 'noop' };
  const resolvedStateDir = path.resolve(stateDir);
  const statePath = stateFilePath(stateDir);
  if (!fs.existsSync(statePath)) {
    pendingVerifyMemory.set(resolvedStateDir, false);
    return { action: 'noop' };
  }

  const state = readUpdateState(stateDir);
  if (state.pendingVerify !== true) {
    pendingVerifyMemory.set(resolvedStateDir, false);
    return { action: 'noop' };
  }

  const nowMs = now();
  const nextAttempts = (Number.isInteger(state.bootAttempts) && state.bootAttempts >= 0 ? state.bootAttempts : 0) + 1;
  state.bootAttempts = nextAttempts;
  writeUpdateState(stateDir, state, { nowMs });

  if (nextAttempts <= MAX_BOOT_ATTEMPTS) {
    return {
      action: 'verify',
      bootAttempts: nextAttempts,
      targetVersion: state.targetVersion,
      previousVersion: state.previousVersion
    };
  }

  // Crash-loop threshold exceeded (> 2 failed boots before healthy sync) -> auto-rollback!
  const targetVersion = state.targetVersion;
  const previousVersion = state.previousVersion;
  const restored = restoreBackupFiles(root, stateDir, state);

  state.pendingVerify = false;
  state.bootAttempts = 0;
  if (VERSION_RE.test(String(targetVersion || ''))) {
    state.failedVersions[targetVersion] = { at: nowMs, reason: 'crash_rollback' };
  }
  state.rolledBackFrom = targetVersion;
  state.rolledBackAt = nowMs;
  writeUpdateState(stateDir, state, { nowMs });

  if (!restored.ok) {
    log(`[token-usage] auto-update rollback skipped (${restored.reason}); continuing with current files`);
    return {
      action: 'rollback_failed',
      reason: restored.reason,
      bootAttempts: nextAttempts,
      targetVersion,
      previousVersion
    };
  }

  let restartResult = { restarted: false, mode: 'skipped' };
  if (typeof onRestart === 'function') {
    restartResult = onRestart({
      root,
      isOnce,
      reason: 'rollback',
      prevVersion: targetVersion,
      nextVersion: previousVersion
    }) || { restarted: true, mode: 'custom' };
  } else if (restart) {
    restartResult = executeRestart({
      root,
      isOnce,
      prevVersion: targetVersion,
      nextVersion: previousVersion,
      reason: 'rollback',
      platform,
      env,
      argv,
      execPath,
      log,
      spawnFn,
      spawnSyncFn,
      exitFn
    });
  }

  return {
    action: 'rolled_back',
    bootAttempts: nextAttempts,
    targetVersion,
    previousVersion,
    restoredFiles: restored.restoredFiles,
    removedFiles: restored.removedFiles,
    restart: restartResult
  };
}

function markUpdateHealthy({ stateDir, version, now = Date.now } = {}) {
  if (!stateDir) return { cleared: false };
  const resolvedStateDir = path.resolve(stateDir);
  if (pendingVerifyMemory.get(resolvedStateDir) === false) {
    return { cleared: false };
  }

  const statePath = stateFilePath(stateDir);
  if (!fs.existsSync(statePath)) {
    pendingVerifyMemory.set(resolvedStateDir, false);
    return { cleared: false };
  }

  const state = readUpdateState(stateDir);
  if (state.pendingVerify !== true) {
    pendingVerifyMemory.set(resolvedStateDir, false);
    return { cleared: false };
  }

  // Guard against an old running process clearing a newly-swapped version before the new process boots.
  if (version && state.targetVersion && state.targetVersion !== version) {
    return { cleared: false, reason: 'version_mismatch' };
  }

  const nowMs = now();
  state.pendingVerify = false;
  state.bootAttempts = 0;
  state.verifiedAt = nowMs;
  writeUpdateState(stateDir, state, { nowMs });
  return { cleared: true, version: state.targetVersion || version || null };
}

async function readResponseBufferWithLimit(res, maxBytes = MAX_RESPONSE_BYTES) {
  const contentLengthHeader = res.headers?.get?.('content-length');
  if (contentLengthHeader !== null && contentLengthHeader !== undefined && contentLengthHeader !== '') {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      try { await res.body?.cancel?.(); } catch {}
      throw Object.assign(new Error(`Response Content-Length ${declared} exceeds ${maxBytes} bytes`), { code: 'response_too_large' });
    }
  }

  let rawBuf;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch {}
          throw Object.assign(new Error(`Response body exceeds ${maxBytes} bytes`), { code: 'response_too_large' });
        }
        chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
    rawBuf = Buffer.concat(chunks, total);
  } else {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw Object.assign(new Error(`Response body exceeds ${maxBytes} bytes`), { code: 'response_too_large' });
    }
    rawBuf = Buffer.from(ab);
  }

  // Real undici fetch auto-decompresses gzip; handle raw gzipped buffers from custom mocks safely too.
  const enc = String(res.headers?.get?.('content-encoding') || '').toLowerCase();
  if (enc.includes('gzip') && rawBuf.byteLength >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b) {
    try {
      rawBuf = zlib.gunzipSync(rawBuf, { maxOutputLength: maxBytes });
    } catch (err) {
      throw Object.assign(new Error(`Invalid or oversized gzip body: ${err.message}`), { code: 'invalid_gzip' });
    }
  }

  if (rawBuf.byteLength > maxBytes) {
    throw Object.assign(new Error(`Decoded response exceeds ${maxBytes} bytes`), { code: 'response_too_large' });
  }
  return rawBuf;
}

function validateUpdatePayload(payload, { ackVersion, nodeVersion = process.versions.node } = {}) {
  if (!isPlainObject(payload)) return { ok: false, reason: 'invalid_payload' };
  if (payload.schemaVersion !== 1) return { ok: false, reason: 'unsupported_schema_version' };
  if (typeof payload.version !== 'string' || !VERSION_RE.test(payload.version)) {
    return { ok: false, reason: 'invalid_payload_version' };
  }
  if (ackVersion && payload.version !== ackVersion) {
    return { ok: false, reason: 'version_mismatch_ack' };
  }

  const currentNodeMajor = Number(String(nodeVersion || process.versions.node).split('.')[0]);
  if (payload.minNodeMajor !== undefined && payload.minNodeMajor !== null) {
    const reqMajor = Number(payload.minNodeMajor);
    if (!Number.isInteger(reqMajor) || reqMajor < 1) {
      return { ok: false, reason: 'invalid_min_node_major' };
    }
    if (Number.isFinite(currentNodeMajor) && reqMajor > currentNodeMajor) {
      return { ok: false, reason: `min_node_major_${reqMajor}` };
    }
  }

  if (!isPlainObject(payload.files)) return { ok: false, reason: 'invalid_files_map' };
  const names = Object.keys(payload.files);
  if (names.length < REQUIRED_FILES.length || names.length > MAX_MANAGED_FILES) {
    return { ok: false, reason: 'invalid_file_count' };
  }
  for (const name of names) {
    if (!isManagedFilename(name)) {
      return { ok: false, reason: 'invalid_filename' };
    }
  }
  for (const reqFile of REQUIRED_FILES) {
    if (!Object.hasOwn(payload.files, reqFile)) {
      return { ok: false, reason: `missing_required_${reqFile}` };
    }
  }

  const sortedNames = names.slice().sort(asciiCompare);
  const fileBuffers = new Map();
  const fileHashes = Object.create(null);
  let totalBytes = 0;

  for (const name of sortedNames) {
    const meta = payload.files[name];
    if (!isPlainObject(meta)) return { ok: false, reason: 'invalid_file_entry' };
    if (typeof meta.content !== 'string') return { ok: false, reason: 'invalid_file_content' };
    if (typeof meta.sha256 !== 'string' || !SHA256_RE.test(meta.sha256)) {
      return { ok: false, reason: 'invalid_file_sha256_format' };
    }
    if (!Number.isInteger(meta.size) || meta.size < 0) {
      return { ok: false, reason: 'invalid_file_size' };
    }
    const buf = Buffer.from(meta.content, 'utf8');
    if (buf.byteLength !== meta.size) {
      return { ok: false, reason: 'file_size_mismatch' };
    }
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) {
      return { ok: false, reason: 'bundle_size_exceeded' };
    }
    const actualHash = sha256Hex(buf);
    if (actualHash !== meta.sha256) {
      return { ok: false, reason: 'file_sha256_mismatch' };
    }
    fileBuffers.set(name, buf);
    fileHashes[name] = actualHash;
  }

  const computedVersion = computeBundleVersion(fileHashes);
  if (computedVersion !== payload.version || (ackVersion && computedVersion !== ackVersion)) {
    return { ok: false, reason: 'bundle_version_mismatch' };
  }

  return {
    ok: true,
    version: computedVersion,
    sortedNames,
    fileBuffers,
    fileHashes,
    totalBytes
  };
}

function buildStagedChildEnv(env, root) {
  const childEnv = { ...(env || {}) };
  for (const key of Object.keys(childEnv)) {
    if (key.startsWith('TOKEN_MONITOR_') || key === 'RAYON_NUM_THREADS' || key === 'TOKSCALE_CONFIG_DIR') {
      delete childEnv[key];
    }
  }
  const rootNodeModules = path.join(root, 'node_modules');
  const existingNodePath = String(childEnv.NODE_PATH || '').trim();
  const nodePathParts = [rootNodeModules];
  if (existingNodePath) nodePathParts.push(existingNodePath);
  childEnv.NODE_PATH = nodePathParts.join(path.delimiter);
  childEnv.TZ = 'Asia/Shanghai';
  return childEnv;
}

function runStagedVerification({
  root,
  stagingDir,
  sortedNames,
  execPath = process.execPath,
  env = process.env,
  checkTimeoutMs = DEFAULT_CHECK_TIMEOUT_MS,
  testTimeoutMs = DEFAULT_TEST_TIMEOUT_MS,
  spawnSyncFn = spawnSync
}) {
  const childEnv = buildStagedChildEnv(env, root);

  // 1. Syntax check every staged .cjs file
  for (const name of sortedNames) {
    const stagedPath = path.join(stagingDir, name);
    const checkRes = spawnSyncFn(execPath, ['--check', stagedPath], {
      cwd: stagingDir,
      env: childEnv,
      encoding: 'utf8',
      timeout: checkTimeoutMs,
      windowsHide: true
    });
    if (checkRes.error || checkRes.status !== 0) {
      const detail = (checkRes.stderr || checkRes.error?.message || '').trim().slice(-400);
      return { ok: false, reason: `syntax_check_failed:${name}`, detail };
    }
  }

  // 2. Run staged unit tests inside stagingDir with scrubbed env + NODE_PATH pointing to <root>/node_modules
  const stagedTestFiles = sortedNames.filter((name) => name.endsWith('.test.cjs'));
  if (stagedTestFiles.length > 0) {
    const testRes = spawnSyncFn(execPath, ['--test', ...stagedTestFiles], {
      cwd: stagingDir,
      env: childEnv,
      encoding: 'utf8',
      timeout: testTimeoutMs,
      windowsHide: true
    });
    if (testRes.error || testRes.status !== 0) {
      const combined = [testRes.stderr, testRes.stdout, testRes.error?.message]
        .filter((s) => typeof s === 'string' && s.trim())
        .join('\n')
        .trim();
      const detail = combined.slice(-1000);
      return { ok: false, reason: 'staged_tests_failed', detail };
    }
  }

  return { ok: true, testedFiles: stagedTestFiles };
}

function backupAndAtomicSwap({
  root,
  stateDir,
  localVersion,
  targetVersion,
  sortedNames,
  fileBuffers,
  nowMs = Date.now(),
  cooldownMs = COOLDOWN_MS
}) {
  const bDir = backupDirPath(stateDir);
  const currentNames = listManagedFiles(root);
  const backupManifestFiles = Object.create(null);

  // Read current live files before modifying backup directory
  const currentBuffers = new Map();
  for (const name of currentNames) {
    const buf = fs.readFileSync(path.join(root, name));
    currentBuffers.set(name, buf);
    backupManifestFiles[name] = { sha256: sha256Hex(buf), size: buf.byteLength };
  }

  // Replace backup directory with clean copy of current managed files + manifest
  fs.rmSync(bDir, { recursive: true, force: true });
  fs.mkdirSync(bDir, { recursive: true });
  for (const [name, buf] of currentBuffers.entries()) {
    writeFileAtomic(path.join(bDir, name), buf);
  }
  writeFileAtomic(
    path.join(bDir, BACKUP_MANIFEST_FILENAME),
    JSON.stringify({
      schemaVersion: 1,
      version: localVersion,
      createdAt: new Date(nowMs).toISOString(),
      files: backupManifestFiles
    }, null, 2) + '\n'
  );

  // Persist pendingVerify state BEFORE mutating live files so a mid-swap crash can still roll back
  const prevState = readUpdateState(stateDir);
  writeUpdateState(stateDir, {
    ...prevState,
    pendingVerify: true,
    bootAttempts: 0,
    previousVersion: localVersion,
    targetVersion,
    appliedFiles: sortedNames,
    backupFiles: currentNames,
    appliedAt: nowMs,
    verifiedAt: null
  }, { nowMs, cooldownMs });

  // Atomically write each staged file into root
  for (const name of sortedNames) {
    writeFileAtomic(path.join(root, name), fileBuffers.get(name));
  }

  // Remove any previously managed .cjs file that was removed in the new release
  const appliedSet = new Set(sortedNames);
  const removedFiles = [];
  for (const oldName of currentNames) {
    if (!isManagedFilename(oldName) || appliedSet.has(oldName)) continue;
    if (unlinkWithRetry(path.join(root, oldName))) {
      removedFiles.push(oldName);
    }
  }

  return { backupFiles: currentNames, appliedFiles: sortedNames, removedFiles };
}

async function maybeUpdate({
  root,
  stateDir,
  hubOrigin,
  authHeaders = {},
  ackVersion,
  localVersion,
  isOnce = false,
  fetchFn = globalThis.fetch,
  env = process.env,
  argv = process.argv.slice(2),
  platform = process.platform,
  nodeVersion = process.versions.node,
  execPath = process.execPath,
  now = Date.now,
  random = Math.random,
  cooldownMs = COOLDOWN_MS,
  jitterMs,
  fetchTimeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  checkTimeoutMs = DEFAULT_CHECK_TIMEOUT_MS,
  testTimeoutMs = DEFAULT_TEST_TIMEOUT_MS,
  log = (...args) => console.error(...args),
  restart = true,
  onRestart,
  spawnFn = spawn,
  spawnSyncFn = spawnSync,
  exitFn = (code) => process.exit(code)
} = {}) {
  if (!isAutoUpdateEnabled({ argv, env })) {
    return { status: 'disabled' };
  }
  if (!root || !stateDir || !hubOrigin || typeof fetchFn !== 'function') {
    return { status: 'ignored', reason: 'missing_config' };
  }
  if (typeof ackVersion !== 'string' || !VERSION_RE.test(ackVersion)) {
    return { status: 'ignored', reason: 'invalid_ack_version' };
  }
  if (typeof localVersion !== 'string' || !VERSION_RE.test(localVersion)) {
    return { status: 'ignored', reason: 'invalid_local_version' };
  }
  if (ackVersion === localVersion) {
    return { status: 'up_to_date' };
  }

  const rootKey = path.resolve(root);
  if (inFlightRoots.has(rootKey)) {
    return { status: 'in_flight' };
  }

  const currentState = readUpdateState(stateDir);
  const cooldownEntry = getFailureCooldown(currentState, ackVersion, { nowMs: now(), cooldownMs });
  if (cooldownEntry) {
    return { status: 'cooldown', reason: cooldownEntry.reason };
  }

  inFlightRoots.add(rootKey);
  let stagingDir = null;
  try {
    // 1. Optional jitter in daemon mode (0 ms in --once mode or when jitter=0)
    const configuredJitter = jitterMs !== undefined
      ? Number(jitterMs)
      : (env?.TOKEN_MONITOR_UPDATE_JITTER_MS !== undefined && String(env.TOKEN_MONITOR_UPDATE_JITTER_MS).trim() !== ''
        ? Number(env.TOKEN_MONITOR_UPDATE_JITTER_MS)
        : DEFAULT_JITTER_MS);
    const effectiveJitterMax = isOnce ? 0 : (Number.isFinite(configuredJitter) && configuredJitter > 0 ? configuredJitter : 0);
    if (effectiveJitterMax > 0) {
      const waitMs = Math.floor(random() * effectiveJitterMax);
      if (waitMs > 0) await sleepAsync(waitMs);
    }

    // 2. Fetch GET <hubOrigin>/api/client-update
    const updateUrl = new URL('/api/client-update', hubOrigin).toString();
    const reqHeaders = new Headers();
    if (authHeaders && typeof authHeaders === 'object') {
      if (authHeaders instanceof Headers) {
        const auth = authHeaders.get('authorization');
        if (auth) reqHeaders.set('authorization', auth);
        const secret = authHeaders.get('x-token-monitor-secret');
        if (secret) reqHeaders.set('x-token-monitor-secret', secret);
      } else {
        for (const [k, v] of Object.entries(authHeaders)) {
          const lower = k.toLowerCase();
          if ((lower === 'authorization' || lower === 'x-token-monitor-secret') && v) {
            reqHeaders.set(lower, String(v));
          }
        }
      }
    }
    reqHeaders.set('accept', 'application/json');
    reqHeaders.set('accept-encoding', 'gzip');
    reqHeaders.set('if-none-match', `W/"${localVersion}"`);

    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(new Error('client-update fetch timeout')), fetchTimeoutMs);
    if (typeof timeoutTimer.unref === 'function') timeoutTimer.unref();

    let res;
    let bodyBuf;
    try {
      res = await fetchFn(updateUrl, {
        method: 'GET',
        headers: reqHeaders,
        redirect: 'error',
        signal: controller.signal
      });
      if (res.status === 304) {
        return { status: 'not_modified' };
      }
      if (!res.ok) {
        try { await res.arrayBuffer(); } catch {}
        log(`[token-usage] auto-update fetch failed: HTTP ${res.status}`);
        return { status: 'http_error', httpStatus: res.status };
      }
      bodyBuf = await readResponseBufferWithLimit(res, MAX_RESPONSE_BYTES);
    } catch (err) {
      if (err?.code === 'response_too_large' || err?.code === 'invalid_gzip') {
        recordFailedVersion(stateDir, ackVersion, err.code, { nowMs: now(), cooldownMs });
        log(`[token-usage] auto-update rejected ${ackVersion}: ${err.message}`);
        return { status: 'rejected', reason: err.code };
      }
      log(`[token-usage] auto-update fetch error: ${err?.message || err}`);
      return { status: 'fetch_error', error: err?.message || String(err) };
    } finally {
      clearTimeout(timeoutTimer);
    }

    // 3. Parse & strictly validate cryptographic hashes + canonical bundle version + minNodeMajor
    let payload;
    try {
      payload = JSON.parse(bodyBuf.toString('utf8'));
    } catch {
      recordFailedVersion(stateDir, ackVersion, 'invalid_json', { nowMs: now(), cooldownMs });
      log(`[token-usage] auto-update rejected ${ackVersion}: invalid JSON`);
      return { status: 'rejected', reason: 'invalid_json' };
    }

    const validation = validateUpdatePayload(payload, { ackVersion, nodeVersion });
    if (!validation.ok) {
      recordFailedVersion(stateDir, ackVersion, validation.reason, { nowMs: now(), cooldownMs });
      log(`[token-usage] auto-update rejected ${ackVersion}: ${validation.reason}`);
      return { status: 'rejected', reason: validation.reason };
    }

    // 4. Stage files into <stateDir>/update-staging-<rand>/
    stagingDir = path.join(stateDir, `update-staging-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(stagingDir, { recursive: true });
    for (const name of validation.sortedNames) {
      fs.writeFileSync(path.join(stagingDir, name), validation.fileBuffers.get(name));
    }

    // 5. Run staged syntax check & unit-test gate
    const verifyRes = runStagedVerification({
      root,
      stagingDir,
      sortedNames: validation.sortedNames,
      execPath,
      env,
      checkTimeoutMs,
      testTimeoutMs,
      spawnSyncFn
    });
    if (!verifyRes.ok) {
      recordFailedVersion(stateDir, ackVersion, verifyRes.reason, { nowMs: now(), cooldownMs });
      log(`[token-usage] auto-update rejected ${ackVersion}: ${verifyRes.reason}${verifyRes.detail ? ` (${verifyRes.detail})` : ''}`);
      return { status: 'rejected', reason: verifyRes.reason, detail: verifyRes.detail };
    }

    // 6. Backup current managed files, persist pendingVerify state, atomically swap live files
    const swapRes = backupAndAtomicSwap({
      root,
      stateDir,
      localVersion,
      targetVersion: validation.version,
      sortedNames: validation.sortedNames,
      fileBuffers: validation.fileBuffers,
      nowMs: now(),
      cooldownMs
    });

    // Clean up staging dir before triggering restart (since process.exit skips finally!)
    if (stagingDir) {
      try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch {}
      stagingDir = null;
    }

    // 7. Cross-platform restart (or natural exit in --once mode)
    let restartResult = { restarted: false, mode: isOnce ? 'once' : 'skipped' };
    if (typeof onRestart === 'function') {
      restartResult = onRestart({
        root,
        isOnce,
        reason: 'updated',
        prevVersion: localVersion,
        nextVersion: validation.version
      }) || { restarted: !isOnce, mode: 'custom' };
    } else if (restart || isOnce) {
      restartResult = executeRestart({
        root,
        isOnce,
        prevVersion: localVersion,
        nextVersion: validation.version,
        reason: 'updated',
        platform,
        env,
        argv: Array.isArray(argv) ? argv : process.argv.slice(2),
        execPath,
        log,
        spawnFn,
        spawnSyncFn,
        exitFn
      });
    }

    return {
      status: 'updated',
      previousVersion: localVersion,
      version: validation.version,
      appliedFiles: swapRes.appliedFiles,
      backupFiles: swapRes.backupFiles,
      removedFiles: swapRes.removedFiles,
      restart: restartResult
    };
  } finally {
    inFlightRoots.delete(rootKey);
    if (stagingDir) {
      try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch {}
    }
  }
}

function resetMemoryState(stateDir) {
  if (stateDir) {
    pendingVerifyMemory.delete(path.resolve(stateDir));
  } else {
    pendingVerifyMemory.clear();
  }
  inFlightRoots.clear();
}

module.exports = {
  MANAGED_FILE_RE,
  VERSION_RE,
  SHA256_RE,
  REQUIRED_FILES,
  MAX_MANAGED_FILES,
  MAX_TOTAL_BYTES,
  MAX_RESPONSE_BYTES,
  COOLDOWN_MS,
  DEFAULT_JITTER_MS,
  MAX_BOOT_ATTEMPTS,
  RESPAWN_DELAY_MS,
  asciiCompare,
  sha256Hex,
  isManagedFilename,
  isAutoUpdateEnabled,
  detectRestartMode,
  writeFileAtomic,
  computeBundleVersion,
  listManagedFiles,
  scanLocalClientBundle,
  computeLocalClientVersion,
  readUpdateState,
  writeUpdateState,
  validateUpdatePayload,
  checkBootHealthAndRollback,
  markUpdateHealthy,
  maybeUpdate,
  executeRestart,
  resetMemoryState
};
