'use strict';

const crypto = require('node:crypto');
const { isPeriodExpired } = require('../vendor/token-monitor/src/shared/usage');
const { staleAfterMsForSyncUpload } = require('../vendor/token-monitor/src/shared/syncUploadInterval');

const PERIODS = ['today', 'month', 'allTime'];
const COUNTERS = ['totalTokens', 'costUsd', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens', 'unclassifiedTokens', 'unpricedTokens'];
const MAPS = ['clients', 'clientCosts', 'models', 'modelCosts', 'modelCacheReads', 'modelCacheWrites', 'modelOutputs', 'modelUnclassifiedTokens'];
const ACCOUNT_KEY_RE = /^(?:agy|codex)_[0-9a-f]{12}$/;
const QUOTA_ACCOUNT_KEY_RE = /^(?:agy|codex)_[0-9a-f]{12}$/;
const STORED_ACCOUNT_KEY_RE = /^(?:(?:agy|codex)_[0-9a-f]{12}|unattributed)$/;
const QUOTA_PROVIDERS = new Set(['antigravity', 'codex']);
const QUOTA_WINDOW_KINDS = new Set(['5h', '7d']);
const QUOTA_SOURCES = new Set(['oauth', 'rpc', 'cli', 'log429', 'codex_jsonl']);
const QUOTA_POOL_RE = /^[a-z0-9_-]{1,32}$/;
const GROUP_ID_RE = /^[a-z0-9-]{1,40}$/;
const CLIENT_VERSION_RE = /^[0-9a-f]{16,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const MASKED_EMAIL_FULL_RE = /^[a-z0-9._%+-]{0,2}\*{3}[a-z0-9._%+-]{0,2}@[a-z0-9.-]+\.[a-z]{2,}$/;
const MASKED_EMAIL_LEGACY_RE = /^[a-z0-9._%+-]{1,2}\*{3}[a-z0-9._%+-]{0,2}@[a-z0-9.-]*\*{3}$/;
const EXPIRED_PERIOD_INPUT = Object.freeze({ capabilities: { tokenComponents: true } });
const DEFAULT_STALE_AFTER_MS = 2 * 60 * 60 * 1000;
const MONTH_FORMATTERS = new Map();

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

function roundCost(value) {
  const n = number(value);
  return n === 0 ? 0 : Math.round(n * 10000) / 10000;
}

function providerForAccountKey(id) {
  return typeof id === 'string' && id.startsWith('codex_') ? 'codex' : 'antigravity';
}

function cleanLabel(value, maxLen = 80) {
  return Array.from(String(value || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim()).slice(0, maxLen).join('');
}

function isGenericUltraPlan(raw) {
  return /^(?:google\s+ai\s+)?ultra$/i.test(String(raw || '').trim());
}

function isSpecificUltraPlan(raw) {
  return /^(?:google\s+ai\s+)?ultra[\s(_-]*(?:5x|x5|20x|x20|lite)\)?$/i.test(String(raw || '').trim());
}

function isUltraPlanDowngrade(existingPlan, incomingPlan) {
  return isSpecificUltraPlan(existingPlan) && isGenericUltraPlan(incomingPlan);
}

function isUltraPlanUpgrade(existingPlan, incomingPlan) {
  return isGenericUltraPlan(existingPlan) && isSpecificUltraPlan(incomingPlan);
}

function parseEpochSec(value) {
  if (typeof value !== 'string') return NaN;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64 || !ISO_TS_RE.test(trimmed)) return NaN;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : NaN;
}

function isFullDomainMaskedHint(value) {
  if (typeof value !== 'string' || !value || value.length > 80) return false;
  if (!MASKED_EMAIL_FULL_RE.test(value)) return false;
  const domain = value.slice(value.indexOf('@') + 1);
  return !domain.startsWith('.') && !domain.includes('..');
}

function sanitizeMaskedEmailHint(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().toLowerCase();
  if (!cleaned || cleaned.length > 80) return '';
  if (isFullDomainMaskedHint(cleaned)) return cleaned;
  if (MASKED_EMAIL_LEGACY_RE.test(cleaned)) return cleaned;
  return '';
}

function maskedHintLocalScores(hint) {
  const at = hint.indexOf('@');
  if (at <= 0) return [0, 0];
  const local = hint.slice(0, at);
  const stars = local.indexOf('***');
  if (stars < 0) return [0, 0];
  return [stars, local.length - 3];
}

function mergeMaskedEmailHint(incoming, existing) {
  const next = sanitizeMaskedEmailHint(incoming);
  const prev = sanitizeMaskedEmailHint(existing);
  if (!next) return prev;
  if (!prev) return next;
  const nextFull = isFullDomainMaskedHint(next);
  const prevFull = isFullDomainMaskedHint(prev);
  if (prevFull && !nextFull) return prev;
  if (nextFull && prevFull) {
    const [nextPre, nextTot] = maskedHintLocalScores(next);
    const [prevPre, prevTot] = maskedHintLocalScores(prev);
    if (prevPre > nextPre || (prevPre === nextPre && prevTot > nextTot)) return prev;
  }
  return next;
}

function sortAccountIdsByPriority(ids, configured = {}, privateMeta = {}) {
  const configuredOrder = new Map();
  let orderIdx = 0;
  for (const key of Object.keys(configured || {})) {
    if (!configuredOrder.has(key)) configuredOrder.set(key, orderIdx++);
  }
  return [...ids].sort((a, b) => {
    const oa = configuredOrder.get(a);
    const ob = configuredOrder.get(b);
    if (oa !== undefined && ob !== undefined) return oa - ob;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    const fa = privateMeta?.[a]?.firstSeen || '';
    const fb = privateMeta?.[b]?.firstSeen || '';
    if (fa && fb && fa !== fb) return fa.localeCompare(fb);
    if (fa && !fb) return -1;
    if (!fa && fb) return 1;
    return a.localeCompare(b);
  });
}

function numericMap(value) {
  const out = Object.create(null);
  if (!value || typeof value !== 'object') return out;
  for (const key of Object.keys(value)) {
    const count = value[key];
    if (typeof count === 'number' && Number.isFinite(count)) {
      out[key.slice(0, 160)] = Math.max(0, count);
    }
  }
  return out;
}

function publicPeriod(value = {}) {
  const out = {
    componentsAvailable: value.capabilities?.tokenComponents === true
  };
  for (const key of COUNTERS) out[key] = number(value[key]);
  for (const key of MAPS) out[key] = numericMap(value[key]);
  return out;
}

function publicDeviceId(userId, deviceId) {
  return crypto.createHash('sha256').update(`${userId}:${deviceId}`).digest('hex').slice(0, 16);
}

function nextDeviceExpiryAt(record, effectiveUpdatedAt, staleAfterMs = DEFAULT_STALE_AFTER_MS, now = Date.now()) {
  let next = Infinity;
  const lastSeenMs = Date.parse(effectiveUpdatedAt || 0);
  const deviceStaleAfterMs = staleAfterMsForSyncUpload(record?.syncUploadIntervalMs, staleAfterMs);
  if (Number.isFinite(lastSeenMs) && deviceStaleAfterMs > 0) {
    const staleAt = lastSeenMs + deviceStaleAfterMs + 1;
    if (staleAt > now && staleAt < next) next = staleAt;
  }
  for (const periodName of ['today', 'month']) {
    if (isPeriodExpired(record, periodName, now)) continue;
    const endsAt = record?.periodWindows?.[periodName]?.endsAt;
    if (endsAt) {
      const endMs = Date.parse(endsAt);
      if (Number.isFinite(endMs) && endMs > now && endMs < next) next = endMs;
      continue;
    }
    const nowDate = new Date(now);
    const boundary = periodName === 'today'
      ? Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() + 1)
      : Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() + 1, 1);
    if (boundary > now && boundary < next) next = boundary;
  }
  return next;
}

function combinePeriods(values) {
  const result = publicPeriod();
  result.componentsAvailable = values.every((value) => value.componentsAvailable);
  for (const value of values) {
    for (const key of COUNTERS) result[key] += number(value[key]);
    for (const key of MAPS) {
      const dst = result[key];
      const src = value[key];
      if (!src) continue;
      for (const label of Object.keys(src)) {
        dst[label] = (dst[label] || 0) + src[label];
      }
    }
  }
  return result;
}

function publicUser(user, hub, deviceName = () => '', deviceHistory = () => undefined, deviceAccountHistory = () => undefined, options = {}) {
  const now = options.now ?? Date.now();
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_STALE_AFTER_MS;
  const heartbeats = options.heartbeats;
  const clientVersion = options.clientVersion;
  const onDeviceExpiry = typeof options.onDeviceExpiry === 'function' ? options.onDeviceExpiry : null;
  const records = hub.getDevices().sort((a, b) => String(a.deviceId || '').localeCompare(String(b.deviceId || '')));
  const devices = records.map((record, index) => {
    const hbAt = typeof heartbeats === 'function'
      ? heartbeats(record.deviceId)
      : heartbeats?.get?.(record.deviceId);
    const updatedAt = hbAt || record.receivedAt || record.updatedAt || null;
    const lastSeenMs = Date.parse(updatedAt || 0);
    const ageMs = now - lastSeenMs;
    const deviceStaleAfterMs = staleAfterMsForSyncUpload(record.syncUploadIntervalMs, staleAfterMs);
    const stale = Number.isFinite(ageMs) && deviceStaleAfterMs > 0 ? ageMs > deviceStaleAfterMs : false;
    if (onDeviceExpiry) onDeviceExpiry(nextDeviceExpiryAt(record, updatedAt, staleAfterMs, now));

    const periods = {};
    for (const period of PERIODS) {
      const expired = isPeriodExpired(record, period, now);
      const source = expired ? EXPIRED_PERIOD_INPUT : (record.periods?.[period] || record[period] || EXPIRED_PERIOD_INPUT);
      periods[period] = publicPeriod(source);
    }

    const acctHist = deviceAccountHistory(record.deviceId);
    const rawClientVersion = typeof clientVersion === 'function'
      ? clientVersion(record.deviceId)
      : clientVersion?.get?.(record.deviceId);
    const cleanClientVersion = typeof rawClientVersion === 'string' && CLIENT_VERSION_RE.test(rawClientVersion)
      ? rawClientVersion
      : '';
    let activeDays = 0;
    for (const day of record.history?.daily || []) {
      if (day.tokens > 0) activeDays += 1;
    }

    return {
      id: publicDeviceId(user.id, record.deviceId),
      name: user.devices?.[record.deviceId] || deviceName(record.deviceId) || `设备 ${String(index + 1).padStart(2, '0')}`,
      platform: String(record.platform || 'unknown').slice(0, 40),
      updatedAt,
      stale,
      historyAvailable: record?.historyAvailable === true,
      activeDays,
      ...(cleanClientVersion ? { clientVersion: cleanClientVersion } : {}),
      history: deviceHistory(record.deviceId),
      ...(acctHist && Object.keys(acctHist).length > 0 ? { accountHistory: acctHist } : {}),
      periods
    };
  });

  const userPeriods = {};
  for (const period of PERIODS) {
    userPeriods[period] = combinePeriods(devices.map((device) => device.periods[period]));
  }

  return {
    id: user.id,
    name: user.name,
    periods: userPeriods,
    devices
  };
}

function breakdownMap(value, tokenComponentsAvailable = false) {
  const out = Object.create(null);
  if (!value || typeof value !== 'object') return out;
  for (const name of Object.keys(value)) {
    const counters = value[name];
    out[name.slice(0, 160)] = {
      tokens: number(counters?.tokens),
      cost: number(counters?.cost),
      cacheReadTokens: number(counters?.cacheReadTokens),
      cacheWriteTokens: number(counters?.cacheWriteTokens),
      outputTokens: number(counters?.outputTokens),
      unclassifiedTokens: typeof counters?.unclassifiedTokens === 'number'
        ? number(counters.unclassifiedTokens)
        : tokenComponentsAvailable === true
          ? 0
          : Math.max(0, number(counters?.tokens) - number(counters?.cacheReadTokens) - number(counters?.cacheWriteTokens) - number(counters?.outputTokens))
    };
  }
  return out;
}

function historyRow(row, key = 'date') {
  const re = key === 'date' ? DATE_RE : MONTH_RE;
  if (!row || !re.test(row[key])) return null;
  const available = row.tokenComponentsAvailable === true;
  return {
    [key]: row[key],
    tokens: number(row.tokens),
    cost: number(row.cost),
    unpricedTokens: number(row.unpricedTokens),
    messages: number(row.messages),
    cacheReadTokens: number(row.cacheReadTokens),
    cacheWriteTokens: number(row.cacheWriteTokens),
    outputTokens: number(row.outputTokens),
    unclassifiedTokens: typeof row.unclassifiedTokens === 'number'
      ? number(row.unclassifiedTokens)
      : available
        ? 0
        : Math.max(0, number(row.tokens) - number(row.cacheReadTokens) - number(row.cacheWriteTokens) - number(row.outputTokens)),
    perClient: breakdownMap(row.perClient, available),
    perModel: breakdownMap(row.perModel, available)
  };
}

function accountHistoryRow(row, key = 'date') {
  const re = key === 'date' ? DATE_RE : MONTH_RE;
  if (!row || !re.test(row[key])) return null;
  return {
    [key]: row[key],
    tokens: number(row.tokens),
    cost: number(row.cost),
    messages: number(row.messages),
    cacheReadTokens: number(row.cacheReadTokens),
    cacheWriteTokens: number(row.cacheWriteTokens),
    outputTokens: number(row.outputTokens),
    unclassifiedTokens: typeof row.unclassifiedTokens === 'number' ? number(row.unclassifiedTokens) : 0,
    perModel: breakdownMap(row.perModel, true)
  };
}

function roundCostMap(map) {
  const out = Object.create(null);
  if (!map || typeof map !== 'object') return out;
  for (const key of Object.keys(map)) {
    out[key] = roundCost(map[key]);
  }
  return out;
}

function projectPeriod(period) {
  if (!period) return period;
  return {
    ...period,
    costUsd: roundCost(period.costUsd),
    clientCosts: roundCostMap(period.clientCosts),
    modelCosts: roundCostMap(period.modelCosts)
  };
}

function projectPeriodsMap(periods) {
  const out = {};
  for (const p of PERIODS) {
    if (periods?.[p]) out[p] = projectPeriod(periods[p]);
  }
  return out;
}

function projectBreakdownEntry(entry, omitZeroUnclassified) {
  const tokens = number(entry?.tokens);
  const out = { tokens };
  const cost = roundCost(entry?.cost);
  if (cost !== 0) out.cost = cost;
  const cr = number(entry?.cacheReadTokens);
  if (cr !== 0) out.cacheReadTokens = cr;
  const cw = number(entry?.cacheWriteTokens);
  if (cw !== 0) out.cacheWriteTokens = cw;
  const output = number(entry?.outputTokens);
  if (output !== 0) out.outputTokens = output;
  const uncl = typeof entry?.unclassifiedTokens === 'number' ? number(entry.unclassifiedTokens) : tokens;
  if (!omitZeroUnclassified || uncl !== 0) out.unclassifiedTokens = uncl;
  return out;
}

function projectBreakdownMap(map, omitZeroUnclassified) {
  const out = Object.create(null);
  if (!map || typeof map !== 'object') return out;
  for (const name of Object.keys(map)) {
    out[name] = projectBreakdownEntry(map[name], omitZeroUnclassified);
  }
  return out;
}

function projectHistoryRow(row, key, omitZeroUnclassified) {
  const tokens = number(row?.tokens);
  const out = { [key]: row[key], tokens };
  const cost = roundCost(row?.cost);
  if (cost !== 0) out.cost = cost;
  const unpriced = number(row?.unpricedTokens);
  if (unpriced !== 0) out.unpricedTokens = unpriced;
  const messages = number(row?.messages);
  if (messages !== 0) out.messages = messages;
  const cr = number(row?.cacheReadTokens);
  if (cr !== 0) out.cacheReadTokens = cr;
  const cw = number(row?.cacheWriteTokens);
  if (cw !== 0) out.cacheWriteTokens = cw;
  const output = number(row?.outputTokens);
  if (output !== 0) out.outputTokens = output;
  const uncl = typeof row?.unclassifiedTokens === 'number' ? number(row.unclassifiedTokens) : tokens;
  if (!omitZeroUnclassified || uncl !== 0) out.unclassifiedTokens = uncl;
  const perClient = projectBreakdownMap(row?.perClient, omitZeroUnclassified);
  if (!omitZeroUnclassified || Object.keys(perClient).length > 0) out.perClient = perClient;
  const perModel = projectBreakdownMap(row?.perModel, omitZeroUnclassified);
  if (!omitZeroUnclassified || Object.keys(perModel).length > 0) out.perModel = perModel;
  return out;
}

function projectAccountRow(row, key, omitZeroUnclassified) {
  const tokens = number(row?.tokens);
  const out = { [key]: row[key], tokens };
  const cost = roundCost(row?.cost);
  if (cost !== 0) out.cost = cost;
  const messages = number(row?.messages);
  if (messages !== 0) out.messages = messages;
  const cr = number(row?.cacheReadTokens);
  if (cr !== 0) out.cacheReadTokens = cr;
  const cw = number(row?.cacheWriteTokens);
  if (cw !== 0) out.cacheWriteTokens = cw;
  const output = number(row?.outputTokens);
  if (output !== 0) out.outputTokens = output;
  const uncl = typeof row?.unclassifiedTokens === 'number' ? number(row.unclassifiedTokens) : 0;
  if (!omitZeroUnclassified || uncl !== 0) out.unclassifiedTokens = uncl;
  const perModel = projectBreakdownMap(row?.perModel, omitZeroUnclassified);
  if (!omitZeroUnclassified || Object.keys(perModel).length > 0) out.perModel = perModel;
  return out;
}

function projectAccountMap(acctMap, key, omitZeroUnclassified) {
  const out = {};
  for (const [acctKey, rows] of Object.entries(acctMap || {})) {
    out[acctKey] = (rows || []).map((row) => projectAccountRow(row, key, omitZeroUnclassified));
  }
  return out;
}

function projectPublicStats(snapshot, schemaVersion = 1) {
  const v2 = Number(schemaVersion) === 2;
  const users = (snapshot.users || []).map((user) => ({
    id: user.id,
    name: user.name,
    periods: projectPeriodsMap(user.periods),
    devices: (user.devices || []).map((dev) => {
      const devHistory = {
        daily: (dev.history?.daily || []).map((row) => projectHistoryRow(row, 'date', v2)),
        ...(!v2 ? { monthly: (dev.history?.monthly || []).map((row) => projectHistoryRow(row, 'month', false)) } : {})
      };
      const devClientVersion = typeof dev.clientVersion === 'string' && CLIENT_VERSION_RE.test(dev.clientVersion)
        ? dev.clientVersion
        : '';
      const projected = {
        id: dev.id,
        name: dev.name,
        platform: dev.platform,
        updatedAt: dev.updatedAt,
        stale: dev.stale,
        historyAvailable: dev.historyAvailable,
        activeDays: dev.activeDays,
        ...(devClientVersion ? { clientVersion: devClientVersion } : {}),
        history: devHistory,
        periods: projectPeriodsMap(dev.periods)
      };
      if (dev.accountHistory && Object.keys(dev.accountHistory).length > 0) {
        projected.accountHistory = projectAccountMap(dev.accountHistory, 'month', v2);
      }
      return projected;
    })
  }));

  const history = {};
  for (const [uid, entry] of Object.entries(snapshot.history || {})) {
    const acctDaily = entry?.accounts?.daily;
    const hasAcctDaily = acctDaily && Object.keys(acctDaily).length > 0;
    history[uid] = {
      ...(!v2 ? { daily: (entry?.daily || []).map((row) => projectHistoryRow(row, 'date', false)) } : {}),
      ...(hasAcctDaily ? { accounts: { daily: projectAccountMap(acctDaily, 'date', v2) } } : {})
    };
  }

  const latestClientVersion = typeof snapshot.latestClientVersion === 'string' && CLIENT_VERSION_RE.test(snapshot.latestClientVersion)
    ? snapshot.latestClientVersion
    : '';
  const hasQuotaWindows = Boolean(
    snapshot.quotaWindows
    && Array.isArray(snapshot.quotaWindows.series)
    && snapshot.quotaWindows.series.length > 0
  );

  if (v2) {
    return {
      schemaVersion: 2,
      generatedAt: snapshot.generatedAt,
      timeZone: snapshot.timeZone,
      ...(latestClientVersion ? { latestClientVersion } : {}),
      users,
      accounts: snapshot.accounts,
      groups: snapshot.groups,
      history,
      ...(hasQuotaWindows ? { quotaWindows: snapshot.quotaWindows } : {})
    };
  }
  return {
    generatedAt: snapshot.generatedAt,
    timeZone: snapshot.timeZone,
    ...(latestClientVersion ? { latestClientVersion } : {}),
    users,
    accounts: snapshot.accounts,
    groups: snapshot.groups,
    periods: projectPeriodsMap(snapshot.periods),
    history,
    ...(hasQuotaWindows ? { quotaWindows: snapshot.quotaWindows } : {})
  };
}

function thinQuotaPoints(pts, maxPts) {
  if (!Array.isArray(pts) || pts.length <= maxPts) {
    return Array.isArray(pts) ? pts.slice() : [];
  }
  if (maxPts <= 0) return [];
  if (maxPts === 1) return [pts[pts.length - 1]];
  const out = new Array(maxPts);
  const lastIdx = pts.length - 1;
  const denom = maxPts - 1;
  for (let i = 0; i < maxPts; i++) {
    out[i] = pts[Math.round((i * lastIdx) / denom)];
  }
  return out;
}

function mergeQuotaPoints(existingPts, incomingPts, maxPts, windowMin, incomingShiftMin = 0, existingShiftMin = 0) {
  const maxDt = Math.max(0, Math.round(number(windowMin))) + 15;
  const byDt = new Map();
  const addPoint = (pt, shiftMin) => {
    if (!Array.isArray(pt) || pt.length !== 2) return;
    const rawDt = pt[0];
    const rawUsed = pt[1];
    if (typeof rawDt !== 'number' || !Number.isFinite(rawDt)) return;
    if (typeof rawUsed !== 'number' || !Number.isFinite(rawUsed)) return;
    const dt = Math.max(0, Math.min(maxDt, Math.round(rawDt + shiftMin)));
    const used = Math.max(0, Math.min(1000, Math.round(rawUsed)));
    const prev = byDt.get(dt);
    if (prev === undefined || used > prev) byDt.set(dt, used);
  };
  if (Array.isArray(existingPts)) {
    for (const pt of existingPts) addPoint(pt, existingShiftMin);
  }
  if (Array.isArray(incomingPts)) {
    for (const pt of incomingPts) addPoint(pt, incomingShiftMin);
  }
  if (byDt.size === 0) return [];

  const sortedDts = [...byDt.keys()].sort((a, b) => a - b);
  const mono = new Array(sortedDts.length);
  let runMax = 0;
  for (let i = 0; i < sortedDts.length; i++) {
    const dt = sortedDts[i];
    const u = byDt.get(dt);
    if (u > runMax) runMax = u;
    mono[i] = [dt, runMax];
  }

  const pruned = [];
  for (let i = 0; i < mono.length; i++) {
    if (i === 0 || i === mono.length - 1) {
      pruned.push(mono[i]);
      continue;
    }
    if (mono[i - 1][1] === mono[i][1] && mono[i][1] === mono[i + 1][1]) continue;
    pruned.push(mono[i]);
  }
  return thinQuotaPoints(pruned, maxPts);
}

function buildPublicQuotaWindows(rows, groupsConfig = {}, privateMeta = {}, validUserIds = null, publicAccounts = []) {
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const configured = (groupsConfig && typeof groupsConfig.accounts === 'object' && groupsConfig.accounts) || {};
  const validUsers = validUserIds instanceof Set
    ? validUserIds
    : Array.isArray(validUserIds)
      ? new Set(validUserIds)
      : null;
  const existingAliasMap = new Map(
    (Array.isArray(publicAccounts) ? publicAccounts : [])
      .filter((a) => a && typeof a.id === 'string' && typeof a.alias === 'string' && a.alias)
      .map((a) => [a.id, a.alias])
  );
  const existingPlanMap = new Map(
    (Array.isArray(publicAccounts) ? publicAccounts : [])
      .filter((a) => a && typeof a.id === 'string' && typeof a.plan === 'string' && a.plan)
      .map((a) => [a.id, cleanLabel(a.plan, 40)])
  );

  const seriesMap = new Map();
  for (const row of rows) {
    if (!row || !QUOTA_PROVIDERS.has(row.provider) || !QUOTA_ACCOUNT_KEY_RE.test(row.accountKey || '')) continue;
    if (!QUOTA_POOL_RE.test(row.pool || '') || !QUOTA_WINDOW_KINDS.has(row.windowKind)) continue;
    const key = `${row.provider}\u0000${row.accountKey}\u0000${row.pool}\u0000${row.windowKind}`;
    let bucket = seriesMap.get(key);
    if (!bucket) {
      bucket = {
        provider: row.provider,
        accountKey: row.accountKey,
        pool: row.pool,
        windowKind: row.windowKind,
        rows: []
      };
      seriesMap.set(key, bucket);
    }
    bucket.rows.push(row);
  }

  if (seriesMap.size === 0) return null;

  const accountInfo = new Map();
  const seriesKeys = [...seriesMap.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const series = [];

  for (const key of seriesKeys) {
    const bucket = seriesMap.get(key);
    bucket.rows.sort((a, b) => (a.resetSec - b.resetSec) || (a.startSec - b.startSec));
    const retained = bucket.windowKind === '5h' ? bucket.rows.slice(-24) : bucket.rows;
    if (retained.length === 0) continue;

    const maxPts = bucket.windowKind === '5h' ? 16 : 32;
    let latestLabel = '';
    let latestPlan = '';
    let latestPlanObs = 0;
    let latestWm = bucket.windowKind === '5h' ? 300 : 10080;

    const windows = retained.map((row) => {
      const lb = cleanLabel(row.poolLabel, 48);
      if (lb) latestLabel = lb;
      const pl = cleanLabel(row.plan, 48);
      const obs = row.lastObservedSec || 0;
      if (pl) {
        const downgradingUltra = isUltraPlanDowngrade(latestPlan, pl);
        const upgradingUltra = isUltraPlanUpgrade(latestPlan, pl);
        if (!downgradingUltra && (!latestPlan || upgradingUltra || obs >= latestPlanObs)) {
          latestPlan = pl;
          latestPlanObs = Math.max(obs, latestPlanObs);
        }
      }
      if (typeof row.windowMin === 'number' && Number.isInteger(row.windowMin) && row.windowMin > 0) {
        latestWm = row.windowMin;
      }

      const thinned = thinQuotaPoints(row.pts, maxPts);
      const flatPts = new Array(thinned.length * 2);
      for (let i = 0; i < thinned.length; i++) {
        flatPts[i * 2] = Math.round(number(thinned[i][0]));
        flatPts[i * 2 + 1] = Math.min(1000, Math.round(number(thinned[i][1])));
      }
      const lastPtUsed = thinned.length > 0 ? flatPts[flatPts.length - 1] : 0;
      const peakUsed = Math.min(1000, Math.max(Math.round(number(row.maxUsedTenths)), lastPtUsed));

      const byUser = Object.create(null);
      if (row.devices && typeof row.devices === 'object') {
        for (const dev of Object.values(row.devices)) {
          const uid = typeof dev?.u === 'string' ? dev.u : '';
          if (!uid) continue;
          if (validUsers && !validUsers.has(uid)) continue;
          let acc = byUser[uid];
          if (!acc) {
            acc = { tokens: 0, cost: 0 };
            byUser[uid] = acc;
          }
          acc.tokens += number(dev?.t);
          acc.cost += number(dev?.c);
        }
      }

      const m = {};
      let totalTokens = 0;
      let totalCost = 0;
      for (const uid of Object.keys(byUser).sort()) {
        const ut = Math.round(byUser[uid].tokens);
        const uc = roundCost(byUser[uid].cost);
        if (ut > 0 || uc > 0) {
          m[uid] = [ut, uc];
          totalTokens += ut;
          totalCost += byUser[uid].cost;
        }
      }

      return {
        s: row.startSec,
        r: row.resetSec,
        u: peakUsed,
        o: row.lastObservedSec || 0,
        src: QUOTA_SOURCES.has(row.source) ? row.source : 'oauth',
        p: flatPts,
        t: totalTokens,
        c: roundCost(totalCost),
        m
      };
    });

    series.push({
      pr: bucket.provider,
      a: bucket.accountKey,
      pl: bucket.pool,
      lb: latestLabel || bucket.pool,
      k: bucket.windowKind,
      wm: latestWm,
      plan: latestPlan,
      w: windows
    });

    const prevAcct = accountInfo.get(bucket.accountKey);
    if (!prevAcct) {
      accountInfo.set(bucket.accountKey, {
        id: bucket.accountKey,
        provider: bucket.provider,
        plan: latestPlan,
        obs: latestPlan ? latestPlanObs : 0
      });
    } else if (latestPlan) {
      const downgradingUltra = isUltraPlanDowngrade(prevAcct.plan, latestPlan);
      const upgradingUltra = isUltraPlanUpgrade(prevAcct.plan, latestPlan);
      if (!downgradingUltra && (!prevAcct.plan || upgradingUltra || latestPlanObs >= prevAcct.obs)) {
        prevAcct.plan = latestPlan;
        prevAcct.obs = Math.max(latestPlanObs, prevAcct.obs);
      }
    }
  }

  if (series.length === 0) return null;

  const sortedAccountIds = sortAccountIdsByPriority(accountInfo.keys(), configured, privateMeta);

  const usedAliases = new Set(existingAliasMap.values());
  for (const id of sortedAccountIds) {
    const rawAlias = typeof configured[id] === 'string' ? configured[id] : configured[id]?.alias;
    const configuredAlias = cleanLabel(rawAlias, 60);
    const maskedHint = sanitizeMaskedEmailHint(privateMeta?.[id]?.hint);
    const known = configuredAlias || maskedHint || existingAliasMap.get(id) || '';
    if (known) usedAliases.add(known);
  }

  let agyAutoIndex = 1;
  let codexAutoIndex = 1;
  const resolvedPlanById = new Map();
  const accounts = sortedAccountIds.map((id) => {
    const info = accountInfo.get(id);
    const rawAlias = typeof configured[id] === 'string' ? configured[id] : configured[id]?.alias;
    const configuredAlias = cleanLabel(rawAlias, 60);
    const maskedHint = sanitizeMaskedEmailHint(privateMeta?.[id]?.hint);
    let alias = configuredAlias || maskedHint || existingAliasMap.get(id) || '';
    if (!alias) {
      if (info.provider === 'codex') {
        do {
          alias = `Codex 账号 #${codexAutoIndex++}`;
        } while (usedAliases.has(alias));
      } else {
        do {
          alias = `AGY 账号 #${agyAutoIndex++}`;
        } while (usedAliases.has(alias));
      }
      usedAliases.add(alias);
    }
    const privatePlan = cleanLabel(privateMeta?.[id]?.plan, 40);
    const privatePlanSec = parseEpochSec(privateMeta?.[id]?.planUpdatedAt);
    const existingPlan = existingPlanMap.get(id) || '';
    let plan = info.plan || '';
    if (privatePlan) {
      if (!plan || isUltraPlanUpgrade(plan, privatePlan)) {
        plan = privatePlan;
      } else if (!isUltraPlanDowngrade(plan, privatePlan) && Number.isFinite(privatePlanSec) && privatePlanSec >= (info.obs || 0)) {
        plan = privatePlan;
      }
    }
    if (!plan || isUltraPlanUpgrade(plan, existingPlan)) {
      plan = existingPlan;
    }
    resolvedPlanById.set(id, plan);
    return {
      id,
      alias,
      provider: info.provider,
      plan
    };
  });
  for (const item of series) {
    item.plan = resolvedPlanById.get(item.a) || '';
  }

  return {
    v: 1,
    accounts,
    series
  };
}

function buildPublicAccounts(observedKeys, groupsConfig = {}, privateMeta = {}) {
  const configured = (groupsConfig && typeof groupsConfig.accounts === 'object' && groupsConfig.accounts) || {};
  const keySet = new Set();
  for (const k of observedKeys || []) if (ACCOUNT_KEY_RE.test(k)) keySet.add(k);
  for (const k of Object.keys(configured)) if (ACCOUNT_KEY_RE.test(k)) keySet.add(k);

  const sorted = sortAccountIdsByPriority(keySet, configured, privateMeta);

  const usedAliases = new Set();
  for (const id of sorted) {
    const rawAlias = typeof configured[id] === 'string' ? configured[id] : configured[id]?.alias;
    const configuredAlias = cleanLabel(rawAlias, 60);
    const maskedHint = sanitizeMaskedEmailHint(privateMeta?.[id]?.hint);
    const known = configuredAlias || maskedHint || '';
    if (known) usedAliases.add(known);
  }

  let agyAutoIndex = 1;
  let codexAutoIndex = 1;
  return sorted.map((id) => {
    const provider = providerForAccountKey(id);
    const plan = cleanLabel(privateMeta?.[id]?.plan, 40);
    const rawAlias = typeof configured[id] === 'string' ? configured[id] : configured[id]?.alias;
    const configuredAlias = cleanLabel(rawAlias, 60);
    const maskedHint = sanitizeMaskedEmailHint(privateMeta?.[id]?.hint);
    let alias = configuredAlias || maskedHint || '';
    if (!alias) {
      if (provider === 'codex') {
        do {
          alias = `Codex 账号 #${codexAutoIndex++}`;
        } while (usedAliases.has(alias));
      } else {
        do {
          alias = `AGY 账号 #${agyAutoIndex++}`;
        } while (usedAliases.has(alias));
      }
      usedAliases.add(alias);
    }
    return { id, alias, provider, plan };
  });
}

function normalizeGroupsConfig(rawConfig, users = [], publicAccounts = []) {
  const rawGroups = Array.isArray(rawConfig?.groups) ? rawConfig.groups : [];
  const validUserIds = new Set(users.map((u) => u.id));
  const validAccountIds = new Set(publicAccounts.map((a) => a.id));
  const seenIds = new Set();
  const result = [];

  for (const raw of rawGroups) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim().toLowerCase();
    const name = cleanLabel(raw.name, 60);
    if (!GROUP_ID_RE.test(id) || seenIds.has(id) || !name) continue;
    const mode = raw.mode === 'accounts' ? 'accounts' : 'users';
    if (mode === 'accounts') {
      const accounts = [...new Set((Array.isArray(raw.accounts) ? raw.accounts : [])
        .map((a) => String(a || '').trim().toLowerCase())
        .filter((a) => ACCOUNT_KEY_RE.test(a) && (validAccountIds.size === 0 || validAccountIds.has(a) || true)))];
      if (accounts.length === 0) continue;
      const clients = [...new Set(accounts.map(providerForAccountKey))];
      seenIds.add(id);
      result.push({ id, name, mode: 'accounts', accounts, clients });
    } else {
      const groupUsers = [...new Set((Array.isArray(raw.users) ? raw.users : [])
        .map((u) => String(u || '').trim().toLowerCase())
        .filter((u) => validUserIds.has(u)))];
      if (groupUsers.length === 0) continue;
      const clients = [...new Set((Array.isArray(raw.clients) ? raw.clients : [])
        .map((c) => cleanLabel(c, 40).toLowerCase())
        .filter(Boolean))];
      seenIds.add(id);
      result.push({ id, name, mode: 'users', users: groupUsers, clients });
    }
  }
  return result;
}

function currentMonthInTimeZone(now = Date.now(), timeZone = 'Asia/Shanghai') {
  let formatter = MONTH_FORMATTERS.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' });
    MONTH_FORMATTERS.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(now));
  let year = '';
  let month = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
  }
  return `${year}-${month}`;
}

function deriveDeviceMonthlyRow(dev, month, omitZeroUnclassified = false) {
  if (Array.isArray(dev.history?.monthly)) {
    return dev.history.monthly.find((r) => r.month === month) || null;
  }
  const prefix = month + '-';
  let acc = null;
  for (const row of dev.history?.daily || []) {
    if (typeof row?.date !== 'string' || !row.date.startsWith(prefix)) continue;
    if (!acc) {
      acc = {
        month,
        tokens: 0,
        cost: 0,
        messages: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 0,
        unclassifiedTokens: 0,
        perClient: Object.create(null),
        perModel: Object.create(null)
      };
    }
    const tokens = number(row.tokens);
    acc.tokens += tokens;
    acc.cost += number(row.cost);
    acc.messages += number(row.messages);
    acc.cacheReadTokens += number(row.cacheReadTokens);
    acc.cacheWriteTokens += number(row.cacheWriteTokens);
    acc.outputTokens += number(row.outputTokens);
    acc.unclassifiedTokens += typeof row.unclassifiedTokens === 'number'
      ? number(row.unclassifiedTokens)
      : (omitZeroUnclassified ? 0 : tokens);
    for (const mapName of ['perClient', 'perModel']) {
      const src = row[mapName];
      if (!src || typeof src !== 'object') continue;
      const dst = acc[mapName];
      for (const name of Object.keys(src)) {
        const stats = src[name];
        let old = dst[name];
        if (!old) {
          old = { tokens: 0, cost: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0 };
          dst[name] = old;
        }
        const t = number(stats?.tokens);
        old.tokens += t;
        old.cost += number(stats?.cost);
        old.cacheReadTokens += number(stats?.cacheReadTokens);
        old.cacheWriteTokens += number(stats?.cacheWriteTokens);
        old.outputTokens += number(stats?.outputTokens);
        old.unclassifiedTokens += typeof stats?.unclassifiedTokens === 'number'
          ? number(stats.unclassifiedTokens)
          : (omitZeroUnclassified ? 0 : t);
      }
    }
  }
  return acc;
}

function collectAvailableMonths(snapshot, currentMonth) {
  const months = new Set([currentMonth]);
  for (const user of snapshot.users || []) {
    for (const dev of user.devices || []) {
      if (Array.isArray(dev.history?.monthly)) {
        for (const row of dev.history.monthly) {
          if (MONTH_RE.test(row.month) && row.tokens > 0) months.add(row.month);
        }
      } else {
        for (const row of dev.history?.daily || []) {
          if (DATE_RE.test(row.date) && row.tokens > 0) months.add(row.date.slice(0, 7));
        }
      }
      for (const rows of Object.values(dev.accountHistory || {})) {
        for (const row of rows || []) {
          if (MONTH_RE.test(row.month) && row.tokens > 0) months.add(row.month);
        }
      }
    }
  }
  return [...months].sort().reverse();
}

function finalizeMembers(memberList, deviceCount) {
  const sorted = [...memberList].sort((a, b) => (b.tokens - a.tokens) || (b.costUsd - a.costUsd) || a.name.localeCompare(b.name));
  const totalTokens = sorted.reduce((s, m) => s + m.tokens, 0);
  const totalCostUsd = sorted.reduce((s, m) => s + m.costUsd, 0);
  const members = sorted.map((m) => {
    const topModel = Object.entries(m.models).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return {
      ...m,
      tokenShare: totalTokens > 0 ? m.tokens / totalTokens : 0,
      costShare: totalCostUsd > 0 ? m.costUsd / totalCostUsd : 0,
      topModel,
      breakdown: m.breakdown
        .sort((a, b) => (b.tokens - a.tokens) || a.name.localeCompare(b.name))
        .map((item) => ({ ...item, tokenShare: totalTokens > 0 ? item.tokens / totalTokens : 0 }))
    };
  });
  return { totalTokens, totalCostUsd, memberCount: members.length, deviceCount, members };
}

function computeShareForAccounts(snapshot, accountIds, month, scopeInfo) {
  const acctSet = new Set(accountIds);
  const aliasMap = new Map((snapshot.accounts || []).map((a) => [a.id, a.alias]));
  const members = [];
  let deviceCount = 0;

  for (const user of snapshot.users || []) {
    const entry = {
      id: user.id, name: user.name,
      tokens: 0, costUsd: 0, messages: 0,
      cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
      models: {}, clients: {}, breakdown: []
    };
    const matchedDevices = new Set();
    for (const dev of user.devices || []) {
      const acctHist = dev.accountHistory || {};
      for (const acctId of acctSet) {
        const row = (acctHist[acctId] || []).find((r) => r.month === month);
        if (!row || row.tokens <= 0) continue;
        matchedDevices.add(dev.id);
        entry.tokens += number(row.tokens);
        entry.costUsd += number(row.cost);
        entry.messages += number(row.messages);
        entry.cacheReadTokens += number(row.cacheReadTokens);
        entry.cacheWriteTokens += number(row.cacheWriteTokens);
        entry.outputTokens += number(row.outputTokens);
        entry.unclassifiedTokens += number(row.unclassifiedTokens);
        const clientKey = providerForAccountKey(acctId);
        entry.clients[clientKey] = (entry.clients[clientKey] || 0) + number(row.tokens);
        for (const [model, stats] of Object.entries(row.perModel || {})) {
          entry.models[model] = (entry.models[model] || 0) + number(stats?.tokens);
        }
        const label = acctSet.size > 1 ? `${dev.name} · ${aliasMap.get(acctId) || acctId}` : dev.name;
        entry.breakdown.push({ id: `${dev.id}:${acctId}`, name: label, accountId: acctId, tokens: number(row.tokens), costUsd: number(row.cost) });
      }
    }
    if (entry.tokens > 0) {
      deviceCount += matchedDevices.size;
      members.push(entry);
    }
  }
  return { scope: scopeInfo, month, ...finalizeMembers(members, deviceCount) };
}

function computeShareForUsers(snapshot, userIds, clients, month, scopeInfo) {
  const userSet = userIds && userIds.length > 0 ? new Set(userIds) : null;
  const clientSet = clients && clients.length > 0 ? new Set(clients.map((c) => c.toLowerCase())) : null;
  const omitZeroUnclassified = Number(snapshot?.schemaVersion) === 2;
  const members = [];
  let deviceCount = 0;

  for (const user of snapshot.users || []) {
    if (userSet && !userSet.has(user.id)) continue;
    const entry = {
      id: user.id, name: user.name,
      tokens: 0, costUsd: 0, messages: 0,
      cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unclassifiedTokens: 0,
      models: {}, clients: {}, breakdown: []
    };
    const devices = user.devices || [];
    deviceCount += devices.length;
    for (const dev of devices) {
      const row = deriveDeviceMonthlyRow(dev, month, omitZeroUnclassified);
      let dTokens = 0, dCost = 0, dCr = 0, dCw = 0, dOut = 0, dUncl = 0;
      if (row) {
        if (!clientSet) {
          dTokens = number(row.tokens);
          dCost = number(row.cost);
          dCr = number(row.cacheReadTokens);
          dCw = number(row.cacheWriteTokens);
          dOut = number(row.outputTokens);
          dUncl = number(row.unclassifiedTokens);
          entry.messages += number(row.messages);
          for (const [c, stats] of Object.entries(row.perClient || {})) {
            entry.clients[c] = (entry.clients[c] || 0) + number(stats?.tokens);
          }
          for (const [m, stats] of Object.entries(row.perModel || {})) {
            entry.models[m] = (entry.models[m] || 0) + number(stats?.tokens);
          }
        } else {
          const matchedClientKeys = [];
          for (const [c, stats] of Object.entries(row.perClient || {})) {
            if (!clientSet.has(c.toLowerCase())) continue;
            if (number(stats?.tokens) > 0) matchedClientKeys.push(c.toLowerCase());
            dTokens += number(stats?.tokens);
            dCost += number(stats?.cost);
            dCr += number(stats?.cacheReadTokens);
            dCw += number(stats?.cacheWriteTokens);
            dOut += number(stats?.outputTokens);
            dUncl += number(stats?.unclassifiedTokens);
            entry.clients[c] = (entry.clients[c] || 0) + number(stats?.tokens);
          }
          // When all matched tokens come from antigravity or codex, use exact per-model from matching accountHistory rows if present
          let usedAccountHistoryModels = false;
          if (matchedClientKeys.length === 1 && (matchedClientKeys[0] === 'antigravity' || matchedClientKeys[0] === 'codex') && dev.accountHistory) {
            const targetProvider = matchedClientKeys[0];
            for (const [acctKey, rows] of Object.entries(dev.accountHistory)) {
              const matchesProvider = targetProvider === 'codex'
                ? acctKey.startsWith('codex_')
                : (acctKey === 'unattributed' || acctKey.startsWith('agy_'));
              if (!matchesProvider) continue;
              const aRow = (rows || []).find((r) => r.month === month);
              if (!aRow || number(aRow.tokens) <= 0) continue;
              usedAccountHistoryModels = true;
              for (const [m, stats] of Object.entries(aRow.perModel || {})) {
                entry.models[m] = (entry.models[m] || 0) + number(stats?.tokens);
              }
            }
          }
          if (!usedAccountHistoryModels && dTokens > 0 && row.tokens > 0 && dTokens >= row.tokens * 0.99) {
            for (const [m, stats] of Object.entries(row.perModel || {})) {
              entry.models[m] = (entry.models[m] || 0) + number(stats?.tokens);
            }
          }
        }
      }
      entry.tokens += dTokens;
      entry.costUsd += dCost;
      entry.cacheReadTokens += dCr;
      entry.cacheWriteTokens += dCw;
      entry.outputTokens += dOut;
      entry.unclassifiedTokens += dUncl;
      entry.breakdown.push({ id: dev.id, name: dev.name, platform: dev.platform, stale: dev.stale, tokens: dTokens, costUsd: dCost });
    }
    members.push(entry);
  }
  return { scope: scopeInfo, month, ...finalizeMembers(members, deviceCount) };
}

function accountScopeInfo(acct) {
  const provider = acct.provider === 'codex' || acct.provider === 'antigravity'
    ? acct.provider
    : providerForAccountKey(acct.id);
  return {
    kind: 'account',
    id: acct.id,
    name: acct.alias,
    mode: 'accounts',
    accounts: [acct.id],
    provider,
    plan: acct.plan || '',
    clients: [provider === 'codex' ? 'codex' : 'antigravity']
  };
}

function accountsGroupClients(group) {
  return [...new Set((group.accounts || []).map(providerForAccountKey))];
}

function buildMonthlyShareSnapshot(snapshot, options = {}) {
  const timeZone = snapshot.timeZone || options.timeZone || 'Asia/Shanghai';
  const now = options.now ?? Date.now();
  const currentMonth = currentMonthInTimeZone(now, timeZone);
  const availableMonths = collectAvailableMonths(snapshot, currentMonth);
  const month = MONTH_RE.test(String(options.month || '')) ? String(options.month) : currentMonth;
  const groups = snapshot.groups || [];
  const accounts = snapshot.accounts || [];

  const clientsParam = Array.isArray(options.clients) ? options.clients
    : String(options.clients || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

  if (options.group) {
    const group = groups.find((g) => g.id === options.group);
    if (!group) return null;
    const report = group.mode === 'accounts'
      ? computeShareForAccounts(snapshot, group.accounts, month, { kind: 'group', id: group.id, name: group.name, mode: 'accounts', accounts: group.accounts, clients: accountsGroupClients(group) })
      : computeShareForUsers(snapshot, group.users, clientsParam.length ? clientsParam : group.clients, month, { kind: 'group', id: group.id, name: group.name, mode: 'users', users: group.users, clients: clientsParam.length ? clientsParam : group.clients });
    return { generatedAt: new Date(now).toISOString(), timeZone, currentMonth, availableMonths, ...report };
  }

  if (options.account) {
    const acct = accounts.find((a) => a.id === options.account);
    if (!acct) return null;
    const report = computeShareForAccounts(snapshot, [acct.id], month, accountScopeInfo(acct));
    return { generatedAt: new Date(now).toISOString(), timeZone, currentMonth, availableMonths, ...report };
  }

  if (options.users) {
    const userList = Array.isArray(options.users) ? options.users
      : String(options.users).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const report = computeShareForUsers(snapshot, userList, clientsParam, month, { kind: 'users', id: userList.join(','), name: '自定义分组', mode: 'users', users: userList, clients: clientsParam });
    return { generatedAt: new Date(now).toISOString(), timeZone, currentMonth, availableMonths, ...report };
  }

  // Default overview snapshot (also pushed to Cloudflare KV)
  return {
    generatedAt: new Date(now).toISOString(),
    timeZone,
    month,
    currentMonth,
    availableMonths,
    groups: groups.map((g) => g.mode === 'accounts'
      ? computeShareForAccounts(snapshot, g.accounts, month, { kind: 'group', id: g.id, name: g.name, mode: 'accounts', accounts: g.accounts, clients: accountsGroupClients(g) })
      : computeShareForUsers(snapshot, g.users, g.clients, month, { kind: 'group', id: g.id, name: g.name, mode: 'users', users: g.users, clients: g.clients })),
    accounts: accounts.map((a) => computeShareForAccounts(snapshot, [a.id], month, accountScopeInfo(a))),
    allUsers: computeShareForUsers(snapshot, [], clientsParam, month, { kind: 'users', id: 'all', name: '全部成员', mode: 'users', users: (snapshot.users || []).map((u) => u.id), clients: clientsParam })
  };
}

module.exports = {
  ACCOUNT_KEY_RE,
  QUOTA_ACCOUNT_KEY_RE,
  STORED_ACCOUNT_KEY_RE,
  QUOTA_PROVIDERS,
  QUOTA_WINDOW_KINDS,
  QUOTA_SOURCES,
  QUOTA_POOL_RE,
  CLIENT_VERSION_RE,
  number,
  roundCost,
  providerForAccountKey,
  cleanLabel,
  isGenericUltraPlan,
  isSpecificUltraPlan,
  isUltraPlanDowngrade,
  isUltraPlanUpgrade,
  isFullDomainMaskedHint,
  sanitizeMaskedEmailHint,
  mergeMaskedEmailHint,
  publicPeriod,
  publicUser,
  publicDeviceId,
  nextDeviceExpiryAt,
  combinePeriods,
  historyRow,
  accountHistoryRow,
  thinQuotaPoints,
  mergeQuotaPoints,
  buildPublicQuotaWindows,
  projectPublicStats,
  buildPublicAccounts,
  normalizeGroupsConfig,
  currentMonthInTimeZone,
  buildMonthlyShareSnapshot
};
