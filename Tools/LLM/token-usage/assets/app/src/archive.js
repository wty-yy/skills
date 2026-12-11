'use strict';

const { DatabaseSync } = require('node:sqlite');
const { historyRow, accountHistoryRow, STORED_ACCOUNT_KEY_RE } = require('./public-data');

function mergeAccountRows(rows, key) {
  const result = new Map();
  for (const raw of rows) {
    const row = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const bucket = row[key];
    const current = result.get(bucket) || {
      [key]: bucket, tokens: 0, cost: 0, messages: 0,
      cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
      perModel: {}
    };
    current.tokens += row.tokens || 0;
    current.cost += row.cost || 0;
    current.messages += row.messages || 0;
    current.cacheReadTokens += row.cacheReadTokens || 0;
    current.cacheWriteTokens += row.cacheWriteTokens || 0;
    current.outputTokens += row.outputTokens || 0;
    current.unclassifiedTokens += row.unclassifiedTokens || 0;
    const merged = new Map(Object.entries(current.perModel));
    for (const [name, count] of Object.entries(row.perModel || {})) {
      const old = merged.get(name) || { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
      old.tokens += count.tokens || 0;
      old.cost += count.cost || 0;
      old.cacheReadTokens += count.cacheReadTokens || 0;
      old.cacheWriteTokens += count.cacheWriteTokens || 0;
      old.outputTokens += count.outputTokens || 0;
      old.unclassifiedTokens += count.unclassifiedTokens || 0;
      merged.set(name, old);
    }
    current.perModel = Object.fromEntries(merged);
    result.set(bucket, current);
  }
  return [...result.values()].sort((a, b) => a[key].localeCompare(b[key]));
}

class HistoryArchive {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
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
      CREATE TABLE IF NOT EXISTS upload_details (
        day TEXT NOT NULL, user_id TEXT NOT NULL, device_id TEXT NOT NULL,
        bytes INTEGER NOT NULL CHECK(bytes >= 0),
        PRIMARY KEY (day, user_id, device_id)
      );
      CREATE TABLE IF NOT EXISTS upload_metadata (
        key TEXT PRIMARY KEY, value TEXT NOT NULL
      );`);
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
    this.addUploadBytes = this.db.prepare(`INSERT INTO upload_details VALUES (?, ?, ?, ?)
      ON CONFLICT (day, user_id, device_id) DO UPDATE SET bytes=bytes+excluded.bytes`);
  }

  reserveUpload(day, bytes, limit) {
    return bytes <= limit && this.reserveUploadBytes.get(day, bytes, limit) !== undefined;
  }

  releaseUpload(day, bytes) {
    if (bytes > 0) this.releaseUploadBytes.run(bytes, day);
  }

  startUploadTracking(now) {
    this.db.prepare("INSERT OR IGNORE INTO upload_metadata VALUES ('tracking_since', ?)").run(new Date(now).toISOString());
  }

  recordUpload(day, userId, deviceId, bytes) {
    if (bytes > 0) this.addUploadBytes.run(day, userId, deviceId, bytes);
  }

  readUploads(day) {
    const monthStart = day.slice(0, 7) + '-01';
    const nextMonth = new Date(day.slice(0, 7) + '-01T00:00:00Z');
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const args = [day, monthStart, nextMonth.toISOString().slice(0, 10)];
    const counters = `coalesce(sum(CASE WHEN day=? THEN bytes ELSE 0 END), 0) AS todayBytes,
      coalesce(sum(CASE WHEN day>=? AND day<? THEN bytes ELSE 0 END), 0) AS monthBytes,
      coalesce(sum(bytes), 0) AS totalBytes`;
    return {
      trackingSince: this.db.prepare("SELECT value FROM upload_metadata WHERE key='tracking_since'").get().value,
      ...this.db.prepare(`SELECT ${counters} FROM upload_usage`).get(...args),
      details: this.db.prepare(`SELECT user_id, device_id, ${counters} FROM upload_details GROUP BY user_id, device_id`).all(...args)
    };
  }

  capture(userId, devices) {
    this.db.exec('BEGIN');
    try {
      const active = new Set(devices.map((device) => device.deviceId));
      for (const row of this.db.prepare('SELECT DISTINCT device_id FROM history WHERE user_id=?').all(userId)) {
        if (!active.has(row.device_id)) {
          this.db.prepare('DELETE FROM history WHERE user_id=? AND device_id=?').run(userId, row.device_id);
          this.db.prepare('DELETE FROM account_history WHERE user_id=? AND device_id=?').run(userId, row.device_id);
        }
      }
      for (const row of this.db.prepare('SELECT DISTINCT device_id FROM account_history WHERE user_id=?').all(userId)) {
        if (!active.has(row.device_id)) {
          this.db.prepare('DELETE FROM account_history WHERE user_id=? AND device_id=?').run(userId, row.device_id);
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
          this.upsertAccount.run(userId, deviceId, accountKey, 'daily', date, JSON.stringify(row));
          touchedAccountMonths.add(`${accountKey}\u0000${month}`);
          wrote = true;
        }
        // Remove stale per-day account keys that were reattributed on rescan for this exact date
        for (const existing of this.db.prepare("SELECT account_key FROM account_history WHERE user_id=? AND device_id=? AND kind='daily' AND bucket=?").all(userId, deviceId, date)) {
          if (!incomingKeys.has(existing.account_key)) {
            this.db.prepare("DELETE FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='daily' AND bucket=?").run(userId, deviceId, existing.account_key, date);
            touchedAccountMonths.add(`${existing.account_key}\u0000${month}`);
            wrote = true;
          }
        }
      }

      // Recompute monthly rollups from archived daily rows for every touched (account, month)
      const selectMonthDaily = this.db.prepare("SELECT payload FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='daily' AND bucket LIKE ?");
      const deleteMonth = this.db.prepare("DELETE FROM account_history WHERE user_id=? AND device_id=? AND account_key=? AND kind='monthly' AND bucket=?");
      for (const token of touchedAccountMonths) {
        const [accountKey, month] = token.split('\u0000');
        const dailyRows = selectMonthDaily.all(userId, deviceId, accountKey, `${month}-%`).map((r) => {
          const parsed = JSON.parse(r.payload);
          return { ...parsed, month };
        });
        if (dailyRows.length === 0) {
          deleteMonth.run(userId, deviceId, accountKey, month);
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

  readAccounts(userId, kind = 'daily', deviceId) {
    const filter = deviceId === undefined ? '' : ' AND device_id=?';
    const args = deviceId === undefined ? [userId, kind] : [userId, kind, deviceId];
    const rows = this.db.prepare('SELECT account_key, payload FROM account_history WHERE user_id=? AND kind=?' + filter + ' ORDER BY bucket').all(...args);
    const key = kind === 'daily' ? 'date' : 'month';
    const grouped = new Map();
    for (const row of rows) {
      let list = grouped.get(row.account_key);
      if (!list) { list = []; grouped.set(row.account_key, list); }
      list.push(row.payload);
    }
    const out = {};
    for (const [accountKey, payloads] of grouped.entries()) {
      out[accountKey] = mergeAccountRows(payloads, key);
    }
    return out;
  }

  listAccountKeys() {
    return this.db.prepare("SELECT DISTINCT account_key FROM account_history WHERE account_key != 'unattributed' ORDER BY account_key")
      .all().map((r) => r.account_key);
  }

  read(userId, kind = 'daily', deviceId) {
    const filter = deviceId === undefined ? '' : ' AND device_id=?';
    const args = deviceId === undefined ? [userId, kind] : [userId, kind, deviceId];
    const rows = this.db.prepare('SELECT payload FROM history WHERE user_id=? AND kind=?' + filter + ' ORDER BY bucket').all(...args);
    const result = new Map();
    const key = kind === 'daily' ? 'date' : 'month';
    for (const { payload } of rows) {
      const row = JSON.parse(payload);
      const current = result.get(row[key]) || { [key]: row[key], tokens: 0, cost: 0, unpricedTokens: 0, messages: 0,
        cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0, perClient: {}, perModel: {} };
      current.tokens += row.tokens;
      current.cost += row.cost;
      current.unpricedTokens += row.unpricedTokens;
      for (const field of ['messages', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']) current[field] += row[field] || 0;
      current.unclassifiedTokens += row.unclassifiedTokens ?? row.tokens;
      for (const map of ['perClient', 'perModel']) {
        const merged = new Map(Object.entries(current[map]));
        for (const [name, count] of Object.entries(row[map])) {
          const old = merged.get(name) || { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
          for (const field of ['tokens', 'cost', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']) old[field] += count[field] || 0;
          old.unclassifiedTokens += count.unclassifiedTokens ?? count.tokens;
          merged.set(name, old);
        }
        current[map] = Object.fromEntries(merged);
      }
      result.set(row[key], current);
    }
    return [...result.values()];
  }

  close() {
    this.db.close();
  }
}

module.exports = { HistoryArchive };
