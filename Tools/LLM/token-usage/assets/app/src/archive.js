'use strict';

const { DatabaseSync } = require('node:sqlite');
const {
  historyRow,
  accountHistoryRow,
  STORED_ACCOUNT_KEY_RE,
  QUOTA_ACCOUNT_KEY_RE,
  QUOTA_PROVIDERS,
  QUOTA_WINDOW_KINDS,
  QUOTA_SOURCES,
  QUOTA_POOL_RE,
  number,
  cleanLabel,
  isUltraPlanDowngrade,
  mergeQuotaPoints
} = require('./public-data');

const QUOTA_RETENTION_SEC = 60 * 86400;
const QUOTA_PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const QUOTA_SOURCE_RANK = Object.freeze({
  log429: 1,
  cli: 2,
  rpc: 3,
  oauth: 4,
  codex_jsonl: 4
});

function normalizeStoredBreakdownMap(src, defaultUnclassifiedToTokens) {
  const out = Object.create(null);
  if (!src || typeof src !== 'object') return out;
  for (const name of Object.keys(src)) {
    const count = src[name];
    const tokens = count?.tokens || 0;
    out[name] = {
      tokens,
      cost: count?.cost || 0,
      cacheReadTokens: count?.cacheReadTokens || 0,
      cacheWriteTokens: count?.cacheWriteTokens || 0,
      outputTokens: count?.outputTokens || 0,
      unclassifiedTokens: count?.unclassifiedTokens ?? (defaultUnclassifiedToTokens ? tokens : 0)
    };
  }
  return out;
}

function normalizeStoredHistoryRow(row, key) {
  const tokens = row.tokens || 0;
  return {
    [key]: row[key],
    tokens,
    cost: row.cost || 0,
    unpricedTokens: row.unpricedTokens || 0,
    messages: row.messages || 0,
    cacheReadTokens: row.cacheReadTokens || 0,
    cacheWriteTokens: row.cacheWriteTokens || 0,
    outputTokens: row.outputTokens || 0,
    unclassifiedTokens: row.unclassifiedTokens ?? tokens,
    perClient: normalizeStoredBreakdownMap(row.perClient, true),
    perModel: normalizeStoredBreakdownMap(row.perModel, true)
  };
}

function normalizeStoredAccountRow(row, key) {
  return {
    [key]: row[key],
    tokens: row.tokens || 0,
    cost: row.cost || 0,
    messages: row.messages || 0,
    cacheReadTokens: row.cacheReadTokens || 0,
    cacheWriteTokens: row.cacheWriteTokens || 0,
    outputTokens: row.outputTokens || 0,
    unclassifiedTokens: row.unclassifiedTokens || 0,
    perModel: normalizeStoredBreakdownMap(row.perModel, false)
  };
}

function accumulateBreakdown(dst, src, defaultUnclassifiedToTokens) {
  if (!src || typeof src !== 'object') return;
  for (const name of Object.keys(src)) {
    const count = src[name];
    let old = dst[name];
    if (!old) {
      old = { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
      dst[name] = old;
    }
    const tokens = count?.tokens || 0;
    old.tokens += tokens;
    old.cost += count?.cost || 0;
    old.cacheReadTokens += count?.cacheReadTokens || 0;
    old.cacheWriteTokens += count?.cacheWriteTokens || 0;
    old.outputTokens += count?.outputTokens || 0;
    old.unclassifiedTokens += count?.unclassifiedTokens ?? (defaultUnclassifiedToTokens ? tokens : 0);
  }
}

function accumulateHistoryRow(bucketMap, row, key) {
  const bucket = row[key];
  let current = bucketMap[bucket];
  if (!current) {
    current = {
      [key]: bucket,
      tokens: 0,
      cost: 0,
      unpricedTokens: 0,
      messages: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      unclassifiedTokens: 0,
      perClient: Object.create(null),
      perModel: Object.create(null)
    };
    bucketMap[bucket] = current;
  }
  const tokens = row.tokens || 0;
  current.tokens += tokens;
  current.cost += row.cost || 0;
  current.unpricedTokens += row.unpricedTokens || 0;
  current.messages += row.messages || 0;
  current.cacheReadTokens += row.cacheReadTokens || 0;
  current.cacheWriteTokens += row.cacheWriteTokens || 0;
  current.outputTokens += row.outputTokens || 0;
  current.unclassifiedTokens += row.unclassifiedTokens ?? tokens;
  accumulateBreakdown(current.perClient, row.perClient, true);
  accumulateBreakdown(current.perModel, row.perModel, true);
}

function accumulateAccountRow(bucketMap, row, key) {
  const bucket = row[key];
  let current = bucketMap[bucket];
  if (!current) {
    current = {
      [key]: bucket,
      tokens: 0,
      cost: 0,
      messages: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      unclassifiedTokens: 0,
      perModel: Object.create(null)
    };
    bucketMap[bucket] = current;
  }
  current.tokens += row.tokens || 0;
  current.cost += row.cost || 0;
  current.messages += row.messages || 0;
  current.cacheReadTokens += row.cacheReadTokens || 0;
  current.cacheWriteTokens += row.cacheWriteTokens || 0;
  current.outputTokens += row.outputTokens || 0;
  current.unclassifiedTokens += row.unclassifiedTokens || 0;
  accumulateBreakdown(current.perModel, row.perModel, false);
}

function sortedBucketValues(bucketMap) {
  const keys = Object.keys(bucketMap).sort();
  const out = new Array(keys.length);
  for (let i = 0; i < keys.length; i++) out[i] = bucketMap[keys[i]];
  return out;
}

function mergeAccountRows(rows, key) {
  const buckets = Object.create(null);
  for (const raw of rows) {
    const row = typeof raw === 'string' ? JSON.parse(raw) : raw;
    accumulateAccountRow(buckets, row, key);
  }
  return sortedBucketValues(buckets);
}

class HistoryArchive {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode=WAL;
      PRAGMA synchronous=NORMAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS history (
        user_id TEXT NOT NULL, device_id TEXT NOT NULL, kind TEXT NOT NULL,
        bucket TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (user_id, device_id, kind, bucket)
      );
      CREATE TABLE IF NOT EXISTS account_history (
        user_id TEXT NOT NULL, device_id TEXT NOT NULL, account_key TEXT NOT NULL,
        kind TEXT NOT NULL, bucket TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (user_id, device_id, account_key, kind, bucket)
      );
      CREATE TABLE IF NOT EXISTS upload_usage (
        day TEXT PRIMARY KEY, bytes INTEGER NOT NULL CHECK(bytes >= 0)
      );
      CREATE TABLE IF NOT EXISTS upload_user_usage (
        day TEXT NOT NULL, user_id TEXT NOT NULL,
        bytes INTEGER NOT NULL CHECK(bytes >= 0),
        PRIMARY KEY (day, user_id)
      );
      CREATE TABLE IF NOT EXISTS upload_details (
        day TEXT NOT NULL, user_id TEXT NOT NULL, device_id TEXT NOT NULL,
        bytes INTEGER NOT NULL CHECK(bytes >= 0),
        PRIMARY KEY (day, user_id, device_id)
      );
      CREATE TABLE IF NOT EXISTS upload_metadata (
        key TEXT PRIMARY KEY, value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS quota_windows (
        provider TEXT NOT NULL,
        account_key TEXT NOT NULL,
        pool TEXT NOT NULL,
        window_kind TEXT NOT NULL,
        window_key TEXT NOT NULL,
        start_sec INTEGER NOT NULL,
        reset_sec INTEGER NOT NULL,
        window_min INTEGER NOT NULL,
        plan TEXT NOT NULL DEFAULT '',
        max_used_tenths INTEGER NOT NULL DEFAULT 0,
        last_observed_sec INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL,
        PRIMARY KEY (provider, account_key, pool, window_kind, window_key)
      );
      CREATE INDEX IF NOT EXISTS idx_history_user_kind_bucket
        ON history(user_id, kind, bucket);
      CREATE INDEX IF NOT EXISTS idx_acct_user_kind_dev_bucket
        ON account_history(user_id, kind, device_id, bucket);
      CREATE INDEX IF NOT EXISTS idx_acct_user_dev_kind_bucket
        ON account_history(user_id, device_id, kind, bucket);
      CREATE INDEX IF NOT EXISTS idx_quota_windows_lookup
        ON quota_windows (provider, account_key, pool, window_kind, reset_sec);`);

    this.upsert = this.db.prepare(`INSERT INTO history VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, device_id, kind, bucket) DO UPDATE SET payload=excluded.payload
      WHERE payload != excluded.payload`);
    this.upsertAccount = this.db.prepare(`INSERT INTO account_history VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, device_id, account_key, kind, bucket) DO UPDATE SET payload=excluded.payload
      WHERE payload != excluded.payload`);
    this.reserveUploadBytes = this.db.prepare(`INSERT INTO upload_usage VALUES (?, ?)
      ON CONFLICT (day) DO UPDATE SET bytes=bytes+excluded.bytes
      WHERE bytes+excluded.bytes <= ? RETURNING bytes`);
    this.releaseUploadBytes = this.db.prepare('UPDATE upload_usage SET bytes=max(0, bytes-?) WHERE day=?');
    this.reserveUserUploadBytes = this.db.prepare(`INSERT INTO upload_user_usage VALUES (?, ?, ?)
      ON CONFLICT (day, user_id) DO UPDATE SET bytes=bytes+excluded.bytes
      WHERE bytes+excluded.bytes <= ? RETURNING bytes`);
    this.releaseUserUploadBytes = this.db.prepare('UPDATE upload_user_usage SET bytes=max(0, bytes-?) WHERE day=? AND user_id=?');
    this.addUploadBytes = this.db.prepare(`INSERT INTO upload_details VALUES (?, ?, ?, ?)
      ON CONFLICT (day, user_id, device_id) DO UPDATE SET bytes=bytes+excluded.bytes`);

    this.stmtStartTracking = this.db.prepare("INSERT OR IGNORE INTO upload_metadata VALUES ('tracking_since', ?)");
    this.stmtTrackingSince = this.db.prepare("SELECT value FROM upload_metadata WHERE key='tracking_since'");
    const counters = `coalesce(sum(CASE WHEN day=? THEN bytes ELSE 0 END), 0) AS todayBytes,
      coalesce(sum(CASE WHEN day>=? AND day<? THEN bytes ELSE 0 END), 0) AS monthBytes,
      coalesce(sum(bytes), 0) AS totalBytes`;
    this.stmtUploadTotals = this.db.prepare(`SELECT ${counters} FROM upload_usage`);
    this.stmtUploadDetails = this.db.prepare(`SELECT user_id, device_id, ${counters} FROM upload_details GROUP BY user_id, device_id`);

    this.stmtHistoryDevices = this.db.prepare('SELECT DISTINCT device_id FROM history WHERE user_id=?');
    this.stmtAccountDevices = this.db.prepare('SELECT DISTINCT device_id FROM account_history WHERE user_id=?');
    this.stmtDeleteHistoryDevice = this.db.prepare('DELETE FROM history WHERE user_id=? AND device_id=?');
    this.stmtDeleteAccountDevice = this.db.prepare('DELETE FROM account_history WHERE user_id=? AND device_id=?');

    this.stmtAccountDayKeys = this.db.prepare("SELECT account_key FROM account_history WHERE user_id=? AND device_id=? AND kind='daily' AND bucket=?");
    this.stmtDeleteAccountDayKey = this.db.prepare("DELETE FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='daily' AND bucket=?");
    this.stmtSelectMonthDailyAccount = this.db.prepare("SELECT payload FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='daily' AND bucket LIKE ?");
    this.stmtDeleteMonthAccount = this.db.prepare("DELETE FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='monthly' AND bucket=?");

    this.stmtReadHistoryUser = this.db.prepare('SELECT payload FROM history WHERE user_id=? AND kind=? ORDER BY bucket');
    this.stmtReadHistoryDevice = this.db.prepare('SELECT payload FROM history WHERE user_id=? AND device_id=? AND kind=? ORDER BY bucket');
    this.stmtReadAccountsUser = this.db.prepare('SELECT account_key, payload FROM account_history WHERE user_id=? AND kind=? ORDER BY bucket');
    this.stmtReadAccountsDevice = this.db.prepare('SELECT account_key, payload FROM account_history WHERE user_id=? AND device_id=? AND kind=? ORDER BY bucket');
    this.stmtListAccountKeys = this.db.prepare("SELECT DISTINCT account_key FROM account_history WHERE account_key != 'unattributed' ORDER BY account_key");

    this.stmtScanAllHistory = this.db.prepare('SELECT user_id, device_id, kind, bucket, payload FROM history ORDER BY user_id, device_id, kind, bucket');
    this.stmtScanAllAccountHistory = this.db.prepare('SELECT user_id, device_id, account_key, kind, bucket, payload FROM account_history ORDER BY user_id, device_id, account_key, kind, bucket');

    this.stmtFindQuotaWindowNear = this.db.prepare(`SELECT window_key, start_sec, reset_sec, window_min, plan, max_used_tenths, last_observed_sec, payload
      FROM quota_windows
      WHERE provider = ? AND account_key = ? AND pool = ? AND window_kind = ?
        AND reset_sec BETWEEN ? AND ?
      ORDER BY ABS(reset_sec - ?) ASC, reset_sec ASC
      LIMIT 1`);
    this.stmtUpsertQuotaWindow = this.db.prepare(`INSERT INTO quota_windows (
        provider, account_key, pool, window_kind, window_key,
        start_sec, reset_sec, window_min, plan, max_used_tenths, last_observed_sec, payload
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (provider, account_key, pool, window_kind, window_key) DO UPDATE SET
        start_sec = excluded.start_sec,
        reset_sec = excluded.reset_sec,
        window_min = excluded.window_min,
        plan = excluded.plan,
        max_used_tenths = excluded.max_used_tenths,
        last_observed_sec = excluded.last_observed_sec,
        payload = excluded.payload
      WHERE start_sec != excluded.start_sec
         OR reset_sec != excluded.reset_sec
         OR window_min != excluded.window_min
         OR plan != excluded.plan
         OR max_used_tenths != excluded.max_used_tenths
         OR last_observed_sec != excluded.last_observed_sec
         OR payload != excluded.payload`);
    this.stmtPruneQuotaWindows = this.db.prepare('DELETE FROM quota_windows WHERE reset_sec < ?');
    this.stmtReadQuotaWindows = this.db.prepare(`SELECT provider, account_key, pool, window_kind, window_key,
        start_sec, reset_sec, window_min, plan, max_used_tenths, last_observed_sec, payload
      FROM quota_windows
      WHERE reset_sec >= ?
      ORDER BY provider, account_key, pool, window_kind, reset_sec ASC`);
    this.stmtFindQuotaWindowsByDevice = this.db.prepare(`SELECT provider, account_key, pool, window_kind, window_key, payload
      FROM quota_windows
      WHERE INSTR(payload, ?) > 0`);
    this.stmtUpdateQuotaWindowPayload = this.db.prepare(`UPDATE quota_windows
      SET payload = ?
      WHERE provider = ? AND account_key = ? AND pool = ? AND window_kind = ? AND window_key = ?`);
    this.stmtDeleteQuotaWindow = this.db.prepare(`DELETE FROM quota_windows
      WHERE provider = ? AND account_key = ? AND pool = ? AND window_kind = ? AND window_key = ?`);
    this._lastQuotaPruneMs = -Infinity;
  }

  reserveUpload(day, bytes, limit) {
    return bytes <= limit && this.reserveUploadBytes.get(day, bytes, limit) !== undefined;
  }

  releaseUpload(day, bytes) {
    if (bytes > 0) this.releaseUploadBytes.run(bytes, day);
  }

  reserveUploadForUser(day, userId, bytes, globalLimit, userLimit) {
    if (bytes > globalLimit) return { ok: false, scope: 'global', limitBytes: globalLimit };
    if (bytes > userLimit) return { ok: false, scope: 'user', limitBytes: userLimit };
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (this.reserveUploadBytes.get(day, bytes, globalLimit) === undefined) {
        this.db.exec('ROLLBACK');
        return { ok: false, scope: 'global', limitBytes: globalLimit };
      }
      if (this.reserveUserUploadBytes.get(day, userId, bytes, userLimit) === undefined) {
        this.db.exec('ROLLBACK');
        return { ok: false, scope: 'user', limitBytes: userLimit };
      }
      this.db.exec('COMMIT');
      return { ok: true };
    } catch (error) {
      try { this.db.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }

  releaseUploadForUser(day, userId, bytes) {
    if (!(bytes > 0)) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.releaseUploadBytes.run(bytes, day);
      this.releaseUserUploadBytes.run(bytes, day, userId);
      this.db.exec('COMMIT');
    } catch (error) {
      try { this.db.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }

  startUploadTracking(now) {
    this.stmtStartTracking.run(new Date(now).toISOString());
  }

  recordUpload(day, userId, deviceId, bytes) {
    if (bytes > 0) this.addUploadBytes.run(day, userId, deviceId, bytes);
  }

  readUploads(day) {
    const monthStart = day.slice(0, 7) + '-01';
    const nextMonth = new Date(day.slice(0, 7) + '-01T00:00:00Z');
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const args = [day, monthStart, nextMonth.toISOString().slice(0, 10)];
    return {
      trackingSince: this.stmtTrackingSince.get().value,
      ...this.stmtUploadTotals.get(...args),
      details: this.stmtUploadDetails.all(...args)
    };
  }

  captureDevice(userId, device) {
    if (!device || !device.deviceId) return false;
    let wrote = false;
    this.db.exec('BEGIN');
    try {
      for (const [kind, key] of [['daily', 'date'], ['monthly', 'month']]) {
        for (const raw of device.history?.[kind] || []) {
          const row = historyRow(raw, key);
          if (row) {
            const info = this.upsert.run(userId, device.deviceId, kind, row[key], JSON.stringify(row));
            if (info.changes > 0) wrote = true;
          }
        }
      }
      this.db.exec('COMMIT');
      return wrote;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  _stripDeviceFromQuotaWindows(userId, deviceId) {
    const deviceKey = `${userId}:${deviceId}`;
    const needle = JSON.stringify(deviceKey);
    const rows = this.stmtFindQuotaWindowsByDevice.all(needle);
    for (const row of rows) {
      let parsed;
      try {
        parsed = JSON.parse(row.payload);
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== 'object' || !parsed.devices || !Object.hasOwn(parsed.devices, deviceKey)) {
        continue;
      }
      delete parsed.devices[deviceKey];
      const remainingDevices = Object.keys(parsed.devices).length;
      const remainingPts = Array.isArray(parsed.pts) ? parsed.pts.length : 0;
      if (remainingDevices === 0 && remainingPts === 0) {
        this.stmtDeleteQuotaWindow.run(row.provider, row.account_key, row.pool, row.window_kind, row.window_key);
      } else {
        this.stmtUpdateQuotaWindowPayload.run(
          JSON.stringify(parsed),
          row.provider, row.account_key, row.pool, row.window_kind, row.window_key
        );
      }
    }
  }

  deleteDevice(userId, deviceId) {
    this.db.exec('BEGIN');
    try {
      this.stmtDeleteHistoryDevice.run(userId, deviceId);
      this.stmtDeleteAccountDevice.run(userId, deviceId);
      this._stripDeviceFromQuotaWindows(userId, deviceId);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  capture(userId, devices) {
    this.db.exec('BEGIN');
    try {
      const active = new Set(devices.map((device) => device.deviceId));
      for (const row of this.stmtHistoryDevices.all(userId)) {
        if (!active.has(row.device_id)) {
          this.stmtDeleteHistoryDevice.run(userId, row.device_id);
          this.stmtDeleteAccountDevice.run(userId, row.device_id);
        }
      }
      for (const row of this.stmtAccountDevices.all(userId)) {
        if (!active.has(row.device_id)) {
          this.stmtDeleteAccountDevice.run(userId, row.device_id);
        }
      }
      for (const device of devices) {
        for (const [kind, key] of [['daily', 'date'], ['monthly', 'month']]) {
          for (const raw of device.history?.[kind] || []) {
            const row = historyRow(raw, key);
            if (row) this.upsert.run(userId, device.deviceId, kind, row[key], JSON.stringify(row));
          }
        }
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  captureAccounts(userId, deviceId, agyAccounts) {
    if (!agyAccounts || typeof agyAccounts !== 'object' || !Array.isArray(agyAccounts.daily)) return false;
    const touchedAccountMonths = new Set();
    let wrote = false;
    this.db.exec('BEGIN');
    try {
      for (const dayEntry of agyAccounts.daily) {
        const date = String(dayEntry?.date || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !dayEntry?.accounts || typeof dayEntry.accounts !== 'object') continue;
        const month = date.slice(0, 7);
        const incomingKeys = new Set();
        for (const [rawKey, stats] of Object.entries(dayEntry.accounts)) {
          const accountKey = String(rawKey || '').trim().toLowerCase();
          if (!STORED_ACCOUNT_KEY_RE.test(accountKey)) continue;
          const row = accountHistoryRow({ ...stats, date }, 'date');
          if (!row) continue;
          incomingKeys.add(accountKey);
          const info = this.upsertAccount.run(userId, deviceId, accountKey, 'daily', date, JSON.stringify(row));
          if (info.changes > 0) {
            touchedAccountMonths.add(`${accountKey}\u0000${month}`);
            wrote = true;
          }
        }
        // Remove stale per-day account keys that were reattributed on rescan for this exact date
        for (const existing of this.stmtAccountDayKeys.all(userId, deviceId, date)) {
          if (!incomingKeys.has(existing.account_key)) {
            const info = this.stmtDeleteAccountDayKey.run(userId, deviceId, existing.account_key, date);
            if (info.changes > 0) {
              touchedAccountMonths.add(`${existing.account_key}\u0000${month}`);
              wrote = true;
            }
          }
        }
      }

      // Recompute monthly rollups from archived daily rows for every touched (account, month)
      for (const token of touchedAccountMonths) {
        const [accountKey, month] = token.split('\u0000');
        const dailyRows = this.stmtSelectMonthDailyAccount.all(userId, deviceId, accountKey, `${month}-%`).map((r) => {
          const parsed = JSON.parse(r.payload);
          parsed.month = month;
          return parsed;
        });
        if (dailyRows.length === 0) {
          this.stmtDeleteMonthAccount.run(userId, deviceId, accountKey, month);
        } else {
          const rolled = mergeAccountRows(dailyRows, 'month')[0];
          this.upsertAccount.run(userId, deviceId, accountKey, 'monthly', month, JSON.stringify(rolled));
        }
      }
      this.db.exec('COMMIT');
      return wrote;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  captureQuotaWindows(userId, deviceId, quotaWindows, nowMs = Date.now()) {
    if (!quotaWindows || typeof quotaWindows !== 'object' || !Array.isArray(quotaWindows.windows)) {
      return { changed: false, count: 0 };
    }
    const nowSec = Math.floor(nowMs / 1000);
    const cutoffSec = nowSec - QUOTA_RETENTION_SEC;
    const devKey = `${userId}:${deviceId}`;
    let changed = false;
    let count = 0;

    this.db.exec('BEGIN');
    try {
      for (const win of quotaWindows.windows) {
        if (!win || typeof win !== 'object') continue;
        if (!QUOTA_PROVIDERS.has(win.provider)) continue;
        const accountKey = String(win.accountKey || '').trim().toLowerCase();
        if (!QUOTA_ACCOUNT_KEY_RE.test(accountKey)) continue;
        const pool = String(win.pool || '').trim().toLowerCase();
        if (!QUOTA_POOL_RE.test(pool)) continue;
        const kind = win.kind;
        if (!QUOTA_WINDOW_KINDS.has(kind)) continue;
        if (!Number.isInteger(win.windowMin) || win.windowMin < 60 || win.windowMin > 20160) continue;
        if (!Number.isSafeInteger(win.startSec) || !Number.isSafeInteger(win.resetSec) || win.startSec <= 0 || win.startSec >= win.resetSec) continue;
        if (win.resetSec < cutoffSec) continue;

        const tol = kind === '5h' ? 300 : 900;
        const maxPts = kind === '5h' ? 20 : 36;
        const existing = this.stmtFindQuotaWindowNear.get(
          win.provider, accountKey, pool, kind,
          win.resetSec - tol, win.resetSec + tol, win.resetSec
        );
        let existingPayload = null;
        if (existing) {
          try {
            existingPayload = JSON.parse(existing.payload);
          } catch {
            existingPayload = null;
          }
        }

        const incomingSource = QUOTA_SOURCES.has(win.source) ? win.source : 'oauth';
        const existingSource = existingPayload && QUOTA_SOURCES.has(existingPayload.source) ? existingPayload.source : null;
        const incomingRank = QUOTA_SOURCE_RANK[incomingSource] || 1;
        const existingRank = existingSource ? (QUOTA_SOURCE_RANK[existingSource] || 1) : 0;
        const upgradingFromLog429 = Boolean(existing && existingSource === 'log429' && incomingSource !== 'log429');

        const windowKey = existing ? existing.window_key : String(win.resetSec);
        const startSec = (!existing || upgradingFromLog429) ? win.startSec : existing.start_sec;
        const resetSec = (!existing || upgradingFromLog429) ? win.resetSec : existing.reset_sec;
        const windowMin = (!existing || upgradingFromLog429) ? win.windowMin : existing.window_min;
        const source = (!existing || incomingRank > existingRank) ? incomingSource : existingSource;

        const existingShiftMin = (existing && upgradingFromLog429) ? Math.round((existing.start_sec - startSec) / 60) : 0;
        const incomingShiftMin = (existing && !upgradingFromLog429) ? Math.round((win.startSec - startSec) / 60) : 0;
        const mergedPts = mergeQuotaPoints(
          existingPayload?.pts || [],
          win.pts || [],
          maxPts,
          windowMin,
          incomingShiftMin,
          existingShiftMin
        );

        const existingPlan = cleanLabel(existing?.plan, 48);
        const inPlan = cleanLabel(win.plan, 48);
        const plan = !inPlan
          ? existingPlan
          : (isUltraPlanDowngrade(existingPlan, inPlan) ? existingPlan : inPlan);
        const inLabel = cleanLabel(win.poolLabel, 48);
        const poolLabel = inLabel || existingPayload?.poolLabel || pool;
        const inObs = (typeof win.observedAtSec === 'number' && Number.isSafeInteger(win.observedAtSec) && win.observedAtSec > 0)
          ? win.observedAtSec
          : Math.min(nowSec, resetSec);
        const lastObservedSec = Math.max(existing?.last_observed_sec || 0, inObs);
        const ptsMax = mergedPts.length > 0 ? mergedPts[mergedPts.length - 1][1] : 0;
        const maxUsedTenths = Math.min(1000, Math.max(existing?.max_used_tenths || 0, ptsMax));

        const devices = existingPayload?.devices && typeof existingPayload.devices === 'object'
          ? { ...existingPayload.devices }
          : {};
        devices[devKey] = {
          u: userId,
          t: Math.round(number(win.tokens)),
          c: number(win.cost),
          msg: Math.round(number(win.messages)),
          at: inObs
        };

        const nextPayload = {
          poolLabel,
          source,
          pts: mergedPts,
          devices
        };
        const info = this.stmtUpsertQuotaWindow.run(
          win.provider, accountKey, pool, kind, windowKey,
          startSec, resetSec, windowMin, plan, maxUsedTenths, lastObservedSec,
          JSON.stringify(nextPayload)
        );
        if (info.changes > 0) changed = true;
        count += 1;
      }

      if (nowMs - this._lastQuotaPruneMs >= QUOTA_PRUNE_INTERVAL_MS || nowMs < this._lastQuotaPruneMs) {
        const pruneInfo = this.stmtPruneQuotaWindows.run(cutoffSec);
        if (pruneInfo.changes > 0) changed = true;
        this._lastQuotaPruneMs = nowMs;
      }

      this.db.exec('COMMIT');
      return { changed, count };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  readQuotaWindows(nowMs = Date.now()) {
    const cutoffSec = Math.floor(nowMs / 1000) - QUOTA_RETENTION_SEC;
    const rows = this.stmtReadQuotaWindows.all(cutoffSec);
    const out = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      let payload;
      try {
        payload = JSON.parse(r.payload);
      } catch {
        payload = {};
      }
      out[i] = {
        provider: r.provider,
        accountKey: r.account_key,
        pool: r.pool,
        windowKind: r.window_kind,
        windowKey: r.window_key,
        startSec: r.start_sec,
        resetSec: r.reset_sec,
        windowMin: r.window_min,
        plan: r.plan || '',
        maxUsedTenths: r.max_used_tenths || 0,
        lastObservedSec: r.last_observed_sec || 0,
        poolLabel: typeof payload?.poolLabel === 'string' && payload.poolLabel ? payload.poolLabel : r.pool,
        source: typeof payload?.source === 'string' && QUOTA_SOURCES.has(payload.source) ? payload.source : 'oauth',
        pts: Array.isArray(payload?.pts) ? payload.pts : [],
        devices: payload?.devices && typeof payload.devices === 'object' ? payload.devices : {}
      };
    }
    return out;
  }

  readAccounts(userId, kind = 'daily', deviceId) {
    const key = kind === 'daily' ? 'date' : 'month';
    if (deviceId !== undefined) {
      const rows = this.stmtReadAccountsDevice.all(userId, deviceId, kind);
      const out = {};
      for (const row of rows) {
        let list = out[row.account_key];
        if (!list) {
          list = [];
          out[row.account_key] = list;
        }
        list.push(normalizeStoredAccountRow(JSON.parse(row.payload), key));
      }
      return out;
    }
    const rows = this.stmtReadAccountsUser.all(userId, kind);
    const grouped = Object.create(null);
    for (const row of rows) {
      let buckets = grouped[row.account_key];
      if (!buckets) {
        buckets = Object.create(null);
        grouped[row.account_key] = buckets;
      }
      accumulateAccountRow(buckets, JSON.parse(row.payload), key);
    }
    const out = {};
    for (const accountKey of Object.keys(grouped)) {
      out[accountKey] = sortedBucketValues(grouped[accountKey]);
    }
    return out;
  }

  listAccountKeys() {
    return this.stmtListAccountKeys.all().map((r) => r.account_key);
  }

  read(userId, kind = 'daily', deviceId) {
    const key = kind === 'daily' ? 'date' : 'month';
    if (deviceId !== undefined) {
      const rows = this.stmtReadHistoryDevice.all(userId, deviceId, kind);
      const out = new Array(rows.length);
      for (let i = 0; i < rows.length; i++) {
        out[i] = normalizeStoredHistoryRow(JSON.parse(rows[i].payload), key);
      }
      return out;
    }
    const rows = this.stmtReadHistoryUser.all(userId, kind);
    const buckets = Object.create(null);
    for (const { payload } of rows) {
      accumulateHistoryRow(buckets, JSON.parse(payload), key);
    }
    return sortedBucketValues(buckets);
  }

  readAllSnapshotData() {
    const deviceHistory = Object.create(null);
    const userHistoryBuckets = Object.create(null);

    for (const row of this.stmtScanAllHistory.all()) {
      const { user_id: userId, device_id: deviceId, kind, payload } = row;
      if (kind !== 'daily' && kind !== 'monthly') continue;
      const key = kind === 'daily' ? 'date' : 'month';
      const parsed = normalizeStoredHistoryRow(JSON.parse(payload), key);

      let uDevs = deviceHistory[userId];
      if (!uDevs) {
        uDevs = Object.create(null);
        deviceHistory[userId] = uDevs;
      }
      let devEntry = uDevs[deviceId];
      if (!devEntry) {
        devEntry = { daily: [], monthly: [] };
        uDevs[deviceId] = devEntry;
      }
      devEntry[kind].push(parsed);

      let uBuckets = userHistoryBuckets[userId];
      if (!uBuckets) {
        uBuckets = { daily: Object.create(null), monthly: Object.create(null) };
        userHistoryBuckets[userId] = uBuckets;
      }
      accumulateHistoryRow(uBuckets[kind], parsed, key);
    }

    const userHistory = Object.create(null);
    for (const userId of Object.keys(userHistoryBuckets)) {
      userHistory[userId] = {
        daily: sortedBucketValues(userHistoryBuckets[userId].daily),
        monthly: sortedBucketValues(userHistoryBuckets[userId].monthly)
      };
    }

    const deviceAccountHistory = Object.create(null);
    const userAccountBuckets = Object.create(null);
    const accountKeySet = new Set();

    for (const row of this.stmtScanAllAccountHistory.all()) {
      const { user_id: userId, device_id: deviceId, account_key: accountKey, kind, payload } = row;
      if (accountKey !== 'unattributed') accountKeySet.add(accountKey);
      if (kind !== 'daily' && kind !== 'monthly') continue;
      const key = kind === 'daily' ? 'date' : 'month';
      const parsed = normalizeStoredAccountRow(JSON.parse(payload), key);

      if (kind === 'monthly') {
        let uDevs = deviceAccountHistory[userId];
        if (!uDevs) {
          uDevs = Object.create(null);
          deviceAccountHistory[userId] = uDevs;
        }
        let devAccts = uDevs[deviceId];
        if (!devAccts) {
          devAccts = Object.create(null);
          uDevs[deviceId] = devAccts;
        }
        let list = devAccts[accountKey];
        if (!list) {
          list = [];
          devAccts[accountKey] = list;
        }
        list.push(parsed);
      }

      let uAcct = userAccountBuckets[userId];
      if (!uAcct) {
        uAcct = { daily: Object.create(null), monthly: Object.create(null) };
        userAccountBuckets[userId] = uAcct;
      }
      let acctBuckets = uAcct[kind][accountKey];
      if (!acctBuckets) {
        acctBuckets = Object.create(null);
        uAcct[kind][accountKey] = acctBuckets;
      }
      accumulateAccountRow(acctBuckets, parsed, key);
    }

    const userAccountHistory = Object.create(null);
    for (const userId of Object.keys(userAccountBuckets)) {
      const out = { daily: {}, monthly: {} };
      for (const kind of ['daily', 'monthly']) {
        const byAcct = userAccountBuckets[userId][kind];
        for (const accountKey of Object.keys(byAcct)) {
          out[kind][accountKey] = sortedBucketValues(byAcct[accountKey]);
        }
      }
      userAccountHistory[userId] = out;
    }

    return {
      accountKeys: [...accountKeySet].sort(),
      deviceHistory,
      deviceAccountHistory,
      userHistory,
      userAccountHistory
    };
  }

  close() {
    this.db.close();
  }
}

module.exports = { HistoryArchive, mergeAccountRows };
