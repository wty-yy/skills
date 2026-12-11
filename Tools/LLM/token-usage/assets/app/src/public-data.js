'use strict';

const crypto = require('node:crypto');
const { aggregateDevices } = require('../vendor/token-monitor/src/shared/usage');

const PERIODS = ['today', 'month', 'allTime'];
const COUNTERS = ['totalTokens', 'costUsd', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens', 'unclassifiedTokens', 'unpricedTokens'];
const MAPS = ['clients', 'clientCosts', 'models', 'modelCosts', 'modelCacheReads', 'modelCacheWrites', 'modelOutputs', 'modelUnclassifiedTokens'];
const ACCOUNT_KEY_RE = /^agy_[0-9a-f]{12}$/;
const STORED_ACCOUNT_KEY_RE = /^(?:agy_[0-9a-f]{12}|unattributed)$/;
const GROUP_ID_RE = /^[a-z0-9-]{1,40}$/;

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

function cleanLabel(value, maxLen = 80) {
  return Array.from(String(value || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim()).slice(0, maxLen).join('');
}

function numericMap(value) {
  return Object.fromEntries(Object.entries(value || {}).filter(([, count]) => typeof count === 'number' && Number.isFinite(count)).map(([key, count]) => [key.slice(0, 160), number(count)]));
}

function publicPeriod(value = {}) {
  return {
    componentsAvailable: value.capabilities?.tokenComponents === true,
    ...Object.fromEntries(COUNTERS.map((key) => [key, number(value[key])])),
    ...Object.fromEntries(MAPS.map((key) => [key, numericMap(value[key])]))
  };
}

function publicDeviceId(userId, deviceId) {
  return crypto.createHash('sha256').update(`${userId}:${deviceId}`).digest('hex').slice(0, 16);
}

function publicUser(user, hub, deviceName = () => '', deviceHistory = () => undefined, deviceAccountHistory = () => undefined) {
  const stats = hub.getStats();
  const records = hub.getDevices();
  return {
    id: user.id,
    name: user.name,
    periods: Object.fromEntries(PERIODS.map((period) => [period, publicPeriod(stats.periods[period])])),
    devices: stats.devices.map((device, index) => {
      const record = records.find((entry) => entry.deviceId === device.deviceId);
      const periods = aggregateDevices([record]).periods;
      const acctHist = deviceAccountHistory(device.deviceId);
      return {
        id: publicDeviceId(user.id, device.deviceId),
        name: user.devices?.[device.deviceId] || deviceName(device.deviceId) || `设备 ${String(index + 1).padStart(2, '0')}`,
        platform: String(device.platform || 'unknown').slice(0, 40),
        updatedAt: device.receivedAt || device.updatedAt || null,
        stale: device.stale,
        historyAvailable: record?.historyAvailable === true,
        activeDays: (record.history?.daily || []).filter((day) => day.tokens > 0).length,
        history: deviceHistory(device.deviceId),
        ...(acctHist && Object.keys(acctHist).length > 0 ? { accountHistory: acctHist } : {}),
        periods: Object.fromEntries(PERIODS.map((period) => [period, publicPeriod(periods[period])]))
      };
    })
  };
}

function combinePeriods(values) {
  const result = publicPeriod();
  result.componentsAvailable = values.every((value) => value.componentsAvailable);
  for (const value of values) {
    for (const key of COUNTERS) result[key] += number(value[key]);
    for (const key of MAPS) {
      const entries = new Map(Object.entries(result[key]));
      for (const [label, count] of Object.entries(value[key])) entries.set(label, (entries.get(label) || 0) + count);
      result[key] = Object.fromEntries(entries);
    }
  }
  return result;
}

function breakdownMap(value, tokenComponentsAvailable = false) {
  return Object.fromEntries(Object.entries(value || {}).map(([name, counters]) => [name.slice(0, 160), {
    tokens: number(counters?.tokens), cost: number(counters?.cost),
    cacheReadTokens: number(counters?.cacheReadTokens), cacheWriteTokens: number(counters?.cacheWriteTokens), outputTokens: number(counters?.outputTokens),
    unclassifiedTokens: typeof counters?.unclassifiedTokens === 'number' ? number(counters.unclassifiedTokens)
      : tokenComponentsAvailable === true ? 0 : Math.max(0, number(counters?.tokens) - number(counters?.cacheReadTokens) - number(counters?.cacheWriteTokens) - number(counters?.outputTokens))
  }]));
}

function historyRow(row, key = 'date') {
  if (!row || !new RegExp(key === 'date' ? '^\\d{4}-\\d{2}-\\d{2}$' : '^\\d{4}-\\d{2}$').test(row[key])) return null;
  const available = row.tokenComponentsAvailable === true;
  return {
    [key]: row[key], tokens: number(row.tokens), cost: number(row.cost),
    unpricedTokens: number(row.unpricedTokens),
    messages: number(row.messages),
    cacheReadTokens: number(row.cacheReadTokens), cacheWriteTokens: number(row.cacheWriteTokens),
    outputTokens: number(row.outputTokens),
    unclassifiedTokens: typeof row.unclassifiedTokens === 'number' ? number(row.unclassifiedTokens)
      : available ? 0 : Math.max(0, number(row.tokens) - number(row.cacheReadTokens) - number(row.cacheWriteTokens) - number(row.outputTokens)),
    perClient: breakdownMap(row.perClient, available), perModel: breakdownMap(row.perModel, available)
  };
}

function accountHistoryRow(row, key = 'date') {
  if (!row || !new RegExp(key === 'date' ? '^\\d{4}-\\d{2}-\\d{2}$' : '^\\d{4}-\\d{2}$').test(row[key])) return null;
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

function buildPublicAccounts(observedKeys, groupsConfig = {}, privateMeta = {}) {
  const configured = (groupsConfig && typeof groupsConfig.accounts === 'object' && groupsConfig.accounts) || {};
  const keySet = new Set();
  for (const k of observedKeys || []) if (ACCOUNT_KEY_RE.test(k)) keySet.add(k);
  for (const k of Object.keys(configured)) if (ACCOUNT_KEY_RE.test(k)) keySet.add(k);

  const sorted = [...keySet].sort((a, b) => {
    const fa = privateMeta?.[a]?.firstSeen || '';
    const fb = privateMeta?.[b]?.firstSeen || '';
    if (fa && fb && fa !== fb) return fa.localeCompare(fb);
    if (fa && !fb) return -1;
    if (!fa && fb) return 1;
    return a.localeCompare(b);
  });

  let autoIndex = 1;
  return sorted.map((id) => {
    const rawAlias = typeof configured[id] === 'string' ? configured[id] : configured[id]?.alias;
    const alias = cleanLabel(rawAlias, 60) || `AGY 账号 #${autoIndex++}`;
    return { id, alias };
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
      seenIds.add(id);
      result.push({ id, name, mode: 'accounts', accounts, clients: ['antigravity'] });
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
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(new Date(now));
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}`;
}

function collectAvailableMonths(snapshot, currentMonth) {
  const months = new Set([currentMonth]);
  for (const user of snapshot.users || []) {
    for (const dev of user.devices || []) {
      for (const row of dev.history?.monthly || []) {
        if (/^\d{4}-\d{2}$/.test(row.month) && row.tokens > 0) months.add(row.month);
      }
      for (const rows of Object.values(dev.accountHistory || {})) {
        for (const row of rows || []) {
          if (/^\d{4}-\d{2}$/.test(row.month) && row.tokens > 0) months.add(row.month);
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
        entry.clients.antigravity = (entry.clients.antigravity || 0) + number(row.tokens);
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
      const row = (dev.history?.monthly || []).find((r) => r.month === month);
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
          // When all matched tokens come from antigravity, use exact per-model from accountHistory if present
          if (matchedClientKeys.length === 1 && matchedClientKeys[0] === 'antigravity' && dev.accountHistory) {
            for (const rows of Object.values(dev.accountHistory)) {
              const aRow = (rows || []).find((r) => r.month === month);
              if (!aRow) continue;
              for (const [m, stats] of Object.entries(aRow.perModel || {})) {
                entry.models[m] = (entry.models[m] || 0) + number(stats?.tokens);
              }
            }
          } else if (dTokens > 0 && row.tokens > 0 && dTokens >= row.tokens * 0.99) {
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

function buildMonthlyShareSnapshot(snapshot, options = {}) {
  const timeZone = snapshot.timeZone || options.timeZone || 'Asia/Shanghai';
  const now = options.now ?? Date.now();
  const currentMonth = currentMonthInTimeZone(now, timeZone);
  const availableMonths = collectAvailableMonths(snapshot, currentMonth);
  const month = /^\d{4}-\d{2}$/.test(String(options.month || '')) ? String(options.month) : currentMonth;
  const groups = snapshot.groups || [];
  const accounts = snapshot.accounts || [];

  const clientsParam = Array.isArray(options.clients) ? options.clients
    : String(options.clients || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

  if (options.group) {
    const group = groups.find((g) => g.id === options.group);
    if (!group) return null;
    const report = group.mode === 'accounts'
      ? computeShareForAccounts(snapshot, group.accounts, month, { kind: 'group', id: group.id, name: group.name, mode: 'accounts', accounts: group.accounts, clients: ['antigravity'] })
      : computeShareForUsers(snapshot, group.users, clientsParam.length ? clientsParam : group.clients, month, { kind: 'group', id: group.id, name: group.name, mode: 'users', users: group.users, clients: clientsParam.length ? clientsParam : group.clients });
    return { generatedAt: new Date(now).toISOString(), timeZone, currentMonth, availableMonths, ...report };
  }

  if (options.account) {
    const acct = accounts.find((a) => a.id === options.account);
    if (!acct) return null;
    const report = computeShareForAccounts(snapshot, [acct.id], month, { kind: 'account', id: acct.id, name: acct.alias, mode: 'accounts', accounts: [acct.id], clients: ['antigravity'] });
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
      ? computeShareForAccounts(snapshot, g.accounts, month, { kind: 'group', id: g.id, name: g.name, mode: 'accounts', accounts: g.accounts, clients: ['antigravity'] })
      : computeShareForUsers(snapshot, g.users, g.clients, month, { kind: 'group', id: g.id, name: g.name, mode: 'users', users: g.users, clients: g.clients })),
    accounts: accounts.map((a) => computeShareForAccounts(snapshot, [a.id], month, { kind: 'account', id: a.id, name: a.alias, mode: 'accounts', accounts: [a.id], clients: ['antigravity'] })),
    allUsers: computeShareForUsers(snapshot, [], clientsParam, month, { kind: 'users', id: 'all', name: '全部成员', mode: 'users', users: (snapshot.users || []).map((u) => u.id), clients: clientsParam })
  };
}

module.exports = {
  ACCOUNT_KEY_RE,
  STORED_ACCOUNT_KEY_RE,
  number,
  cleanLabel,
  publicPeriod,
  publicUser,
  publicDeviceId,
  combinePeriods,
  historyRow,
  accountHistoryRow,
  buildPublicAccounts,
  normalizeGroupsConfig,
  buildMonthlyShareSnapshot
};
