'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { createApp, computeCanonicalClientVersion } = require('../src/server');
const {
  buildMonthlyShareSnapshot,
  buildPublicAccounts,
  buildPublicQuotaWindows,
  sanitizeMaskedEmailHint,
  mergeMaskedEmailHint
} = require('../src/public-data');
const { MAX_JSON_BODY_BYTES } = require('../vendor/token-monitor/src/shared/http');
const { statsPatch } = require('../vendor/token-monitor/src/shared/hubDelta');

const users = [
  { id: 'user-a', name: '用户 A', token: 'test-a-01234567890123456789012345' },
  { id: 'user-b', name: '用户 B', token: 'test-b-01234567890123456789012345' }
];

function payload(deviceId, count, historyTokens = count) {
  const date = new Date().toISOString().slice(0, 10);
  const period = { totalTokens: count, costUsd: count / 1000000, clients: { codex: count }, models: { 'test-model': count },
    sessions: { 'private-session': { client: 'codex', sessionId: 'private-session', totalTokens: count, projectLabel: 'private-project', projectId: '/private/folder' } } };
  return { deviceId, hostname: 'private-hostname', platform: 'linux-x64', updatedAt: new Date().toISOString(),
    today: period, month: period, allTime: period, historyAvailable: true,
    limits: { providers: [{ provider: 'codex', accountEmail: 'private@example.com', accountKey: 'private-account-key' }] },
    history: { daily: [{ date, tokens: historyTokens, cost: 0, perClient: { codex: { tokens: historyTokens, cost: 0 } }, perModel: {} }],
      monthly: [{ month: date.slice(0, 7), tokens: historyTokens, cost: 0, perClient: {}, perModel: {} }] } };
}

async function fixture(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-usage-test-'));
  const clientReleaseDir = Object.hasOwn(options, 'clientReleaseDir')
    ? options.clientReleaseDir
    : path.join(dir, 'client-release');
  const app = await createApp({ ...options, clientReleaseDir, users, dataDir: dir });
  await app.start(0);
  const url = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.stop());
  const request = (route, user, body, method = body ? 'POST' : 'GET') => fetch(url + route, {
    method, headers: { ...(user ? { Authorization: `Bearer ${user.token}` } : {}), 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { app, request, dir };
}

test('daily upload budget is shared by every user and rejects before ingesting', async (t) => {
  const record = payload('laptop', 100);
  const bytes = Buffer.byteLength(JSON.stringify(record));
  const { request, app } = await fixture(t, { dailyUploadLimitBytes: bytes * 2 - 1 });
  assert.equal((await request('/api/ingest', users[0], record)).status, 200);
  const blocked = await request('/api/ingest', users[1], record);
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json()).error, 'daily_upload_limit');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal(app.hubs.get('user-b').getDevices().length, 0);
  assert.equal((await request('/api/ingest', users[0], record)).status, 429);
  const traffic = await (await request('/api/public/uploads')).json();
  assert.equal(traffic.todayBytes, bytes);
  assert.equal(traffic.users[0].totalBytes, bytes);
  assert.equal(traffic.users[1].totalBytes, 0);
  assert.equal((await request('/api/health')).status, 200);
  assert.equal((await request('/api/public/stats')).status, 200);

  process.env.DAILY_UPLOAD_LIMIT_BYTES = String(bytes);
  t.after(() => { delete process.env.DAILY_UPLOAD_LIMIT_BYTES; });
  const envBudget = await fixture(t);
  assert.equal((await envBudget.request('/api/ingest', users[0], record)).status, 200);
  assert.equal((await envBudget.request('/api/ingest', users[1], record)).status, 429);
});

test('upload budget survives restart and resets at Shanghai midnight', async (t) => {
  const record = payload('laptop', 100);
  const bytes = Buffer.byteLength(JSON.stringify(record));
  let now = Date.parse('2026-10-25T15:59:59Z');
  const options = { dailyUploadLimitBytes: bytes, now: () => now };
  const { request, app, dir } = await fixture(t, options);
  assert.equal((await request('/api/ingest', users[0], record)).status, 200);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'token-budget-restore-'));
  app.archive.db.prepare('VACUUM INTO ?').run(path.join(copy, 'history.sqlite'));
  const restored = await createApp({ ...options, users, dataDir: copy });
  await restored.start(0);
  t.after(() => restored.stop());
  const base = `http://127.0.0.1:${restored.server.address().port}`;
  const upload = () => fetch(base + '/api/ingest', { method: 'POST', headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' }, body: JSON.stringify(record) });
  assert.equal((await upload()).status, 429);
  now += 1000;
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 429);
});

test('chunked uploads charge actual bytes and invalid uploads consume the budget', async (t) => {
  const http = require('node:http');
  const { app } = await fixture(t, { dailyUploadLimitBytes: MAX_JSON_BODY_BYTES * 2 });
  const body = '{invalid json}';
  const send = () => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: app.server.address().port, path: '/api/ingest', method: 'POST', headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json', 'transfer-encoding': 'chunked' } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.write(body); req.end();
  });
  assert.equal(await send(), 400);
  const usage = app.archive.db.prepare('SELECT sum(bytes) AS bytes FROM upload_usage').get();
  assert.equal(usage.bytes, Buffer.byteLength(body));
  assert.equal(await send(), 400);
  assert.equal(app.archive.db.prepare('SELECT sum(bytes) AS bytes FROM upload_usage').get().bytes, Buffer.byteLength(body) * 2);
});

test('same device IDs are isolated by user; repeated snapshots update without summing', async (t) => {
  const { request } = await fixture(t);
  for (const [user, id, tokens] of [[users[0], 'laptop', 100], [users[0], 'desktop', 200], [users[1], 'laptop', 900], [users[0], 'laptop', 150], [users[0], 'laptop', 150]]) {
    assert.equal((await request('/api/ingest', user, payload(id, tokens))).status, 200);
  }
  const a = await (await request('/api/stats', users[0])).json();
  const b = await (await request('/api/stats', users[1])).json();
  assert.equal(a.periods.allTime.totalTokens, 350);
  assert.equal(b.periods.allTime.totalTokens, 900);
  const shared = await (await request('/api/public/stats')).json();
  assert.equal(shared.periods.allTime.totalTokens, 1250);
  assert.equal(shared.history['user-a'].daily[0].tokens, 350);
});

test('public stats revalidate unchanged data while private APIs remain uncached', async (t) => {
  const { request } = await fixture(t);
  await request('/api/ingest', users[0], payload('cache-test', 100));
  const first = await request('/api/public/stats');
  const etag = first.headers.get('etag');
  assert.ok(etag);
  assert.match(first.headers.get('cache-control'), /public.*max-age=60/);
  await first.arrayBuffer();
  const cached = await fetch(first.url, { headers: { 'if-none-match': etag } });
  assert.equal(cached.status, 304);
  assert.equal((await cached.text()).length, 0);
  await request('/api/ingest', users[0], payload('cache-test', 200));
  const changed = await fetch(first.url, { headers: { 'if-none-match': etag } });
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get('etag'), etag);
  const privateStats = await request('/api/stats', users[0]);
  assert.equal(privateStats.headers.get('cache-control'), 'no-store');
  const html = await (await request('/')).text();
  const script = html.match(/\/app\.js\?v=[a-f0-9]+/)[0];
  assert.match((await request(script)).headers.get('cache-control'), /immutable/);
});

test('public responses expose only usage; private endpoints reject missing or wrong tokens', async (t) => {
  const { request } = await fixture(t);
  await request('/api/ingest', users[0], payload('secret-device-name', 100));
  const pub = JSON.stringify(await (await request('/api/public/stats')).json());
  for (const privateString of ['secret-device-name', 'private-hostname', 'private@example.com', 'private-account-key', 'private-session', 'private-project', '/private/folder', users[0].token]) assert.ok(!pub.includes(privateString), privateString);
  for (const route of ['/api/stats', '/api/devices', '/api/history', '/api/subscriptions']) {
    assert.equal((await request(route)).status, 401);
    assert.equal((await request(route, { token: 'incorrect-token' })).status, 401);
  }
  assert.equal((await request('/api/ingest', null, payload('bad', 5))).status, 401);
  assert.equal((await request('/config/users.json')).status, 404);
  assert.equal((await request('/src/server.js')).status, 404);
  assert.equal((await request('/api/health')).status, 200);
});

test('daily archive retains older rows, survives restart, and deletes only the owning user device', async (t) => {
  const { request, app, dir } = await fixture(t);
  const value = payload('laptop', 100);
  value.history.daily.push({ date: '2026-01-01', tokens: 33, perClient: {}, perModel: {} });
  await request('/api/ingest', users[0], value);
  await request('/api/ingest', users[1], payload('laptop', 900));
  await request('/api/ingest', users[0], payload('laptop', 200));
  assert.ok(app.archive.read('user-a').some((row) => row.date === '2026-01-01' && row.tokens === 33));
  const stored = JSON.parse(fs.readFileSync(path.join(dir, 'user-a.json'), 'utf8'));
  assert.equal(stored.devices.laptop.periods.allTime.totalTokens, 200);
  const secondDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-usage-restore-'));
  for (const name of ['user-a.json', 'user-b.json']) fs.copyFileSync(path.join(dir, name), path.join(secondDir, name));
  app.archive.db.prepare('VACUUM INTO ?').run(path.join(secondDir, 'history.sqlite'));
  const restored = await createApp({ users, dataDir: secondDir });
  try {
    assert.equal(restored.publicSnapshot().users[0].periods.allTime.totalTokens, 200);
    assert.ok(restored.archive.read('user-a').some((row) => row.date === '2026-01-01' && row.tokens === 33));
  } finally { await restored.stop(); }
  assert.equal((await request('/api/devices/laptop', users[0], null, 'DELETE')).status, 200);
  assert.equal(app.archive.read('user-a').length, 0);
  assert.equal(app.hubs.get('user-b').getDevices().length, 1);
});

test('invalid and oversized ingest are rejected without affecting totals', async (t) => {
  const { request, app } = await fixture(t);
  assert.equal((await request('/api/ingest', users[0], {})).status, 400);
  assert.equal((await request('/api/ingest', users[0], { deviceId: 'large', ignored: 'x'.repeat(MAX_JSON_BODY_BYTES + 1) })).status, 413);
  assert.equal(app.hubs.get('user-a').getDevices().length, 0);
});

test('uploaded device names are isolated, retained, renamed and restored without duplicating usage', async (t) => {
  const { request, app, dir } = await fixture(t);
  await request('/api/ingest', users[0], { ...payload('same-id', 100), displayName: '台式机 #1' });
  await request('/api/ingest', users[1], { ...payload('same-id', 200), displayName: '工作电脑' });
  await request('/api/ingest', users[0], payload('same-id', 100));
  let data = await (await request('/api/public/stats')).json();
  assert.equal(data.users[0].devices[0].name, '台式机 #1');
  assert.equal(data.users[1].devices[0].name, '工作电脑');
  await request('/api/ingest', users[0], { ...payload('same-id', 150), displayName: '新名称' });
  data = await (await request('/api/public/stats')).json();
  assert.equal(data.users[0].devices[0].name, '新名称');
  assert.equal(data.users[0].devices.length, 1);
  assert.equal(data.users[0].periods.allTime.totalTokens, 150);
  const restoredDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-device-names-'));
  for (const name of ['user-a.json', 'user-b.json', 'device-names.json']) fs.copyFileSync(path.join(dir, name), path.join(restoredDir, name));
  const restored = await createApp({ users, dataDir: restoredDir });
  try { assert.equal(restored.publicSnapshot().users[0].devices[0].name, '新名称'); } finally { await restored.stop(); }
  await request('/api/devices/same-id', users[0], null, 'DELETE');
  const names = JSON.parse(fs.readFileSync(path.join(dir, 'device-names.json'), 'utf8'));
  assert.ok(!Object.hasOwn(names, 'user-a\u0000same-id'));
  assert.equal(names['user-b\u0000same-id'], '工作电脑');
});

test('daily token components and messages survive archival without inventing missing input data', async (t) => {
  const { request } = await fixture(t);
  const record = payload('components', 100);
  Object.assign(record.history.daily[0], { messages: 3, cacheReadTokens: 60, outputTokens: 10, cacheWriteTokens: 5, tokenComponentsAvailable: true });
  Object.assign(record.history.daily[0].perClient.codex, { cacheReadTokens: 60, outputTokens: 10, cacheWriteTokens: 5 });
  record.history.daily[0].perModel = { model: { tokens: 100, cost: 0, cacheReadTokens: 60, outputTokens: 10, cacheWriteTokens: 5 } };
  Object.assign(record.allTime, { capabilities: { tokenComponents: true }, modelCacheReads: { 'test-model': 60 }, modelCacheWrites: { 'test-model': 5 }, modelOutputs: { 'test-model': 10 } });
  await request('/api/ingest', users[0], record);
  const data = await (await request('/api/public/stats')).json();
  const day = data.history['user-a'].daily[0];
  assert.equal(day.cacheReadTokens, 60);
  assert.equal(day.outputTokens, 10);
  assert.equal(day.messages, 3);
  assert.equal(day.unclassifiedTokens, 0);
  assert.equal(day.perModel.model.cacheReadTokens, 60);
  assert.equal(day.perModel.model.unclassifiedTokens, 0);
  assert.equal(data.users[0].periods.allTime.modelCacheReads['test-model'], 60);
});

test('HTML versions its scripts and stylesheet so cached resources cannot mix layouts', async (t) => {
  const { request } = await fixture(t);
  const html = await (await request('/')).text();
  for (const name of ['app.js', 'style.css']) {
    const match = html.match(new RegExp('/' + name.replace('.', '\\.') + '\\?v=[a-f0-9]+'));
    assert.ok(match, 'Missing resource version: ' + name);
    assert.equal((await request(match[0])).status, 200);
  }
});

test('public device histories stay separate across devices and users', async (t) => {
  const { request } = await fixture(t);
  await request('/api/ingest', users[0], { ...payload('laptop', 100), displayName: 'Laptop' });
  await request('/api/ingest', users[0], { ...payload('desktop', 200), displayName: 'Desktop' });
  await request('/api/ingest', users[1], { ...payload('laptop', 900), displayName: 'Other user' });
  const data = await (await request('/api/public/stats')).json();
  const a = data.users[0], b = data.users[1];
  assert.equal(a.devices.find((d) => d.name === 'Laptop').history.daily[0].tokens, 100);
  assert.equal(a.devices.find((d) => d.name === 'Desktop').history.daily[0].tokens, 200);
  assert.equal(b.devices[0].history.daily[0].tokens, 900);
  assert.notEqual(a.devices.find((d) => d.name === 'Laptop').id, b.devices[0].id);
  assert.equal(data.history['user-a'].daily[0].tokens, 300);
});

test('live upload totals charge every request, isolate users and hide private device IDs', async (t) => {
  const { request } = await fixture(t, { now: () => Date.parse('2026-10-25T12:00:00Z') });
  const a = { ...payload('private-device-id', 100), displayName: '笔记本 🌏' };
  const b = { ...payload('private-device-id', 900), displayName: 'Other laptop' };
  const aBytes = Buffer.byteLength(JSON.stringify(a));
  const bBytes = Buffer.byteLength(JSON.stringify(b));
  await request('/api/ingest', users[0], a);
  const first = await request('/api/public/uploads');
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.equal((await first.json()).todayBytes, aBytes);
  await request('/api/ingest', users[0], a);
  await request('/api/ingest', users[1], b);
  const response = await request('/api/public/uploads');
  const raw = await response.text();
  const data = JSON.parse(raw);
  assert.equal(data.todayBytes, 2 * aBytes + bBytes);
  assert.equal(data.monthBytes, data.todayBytes);
  assert.equal(data.remainingBytes, data.dailyLimitBytes - data.todayBytes);
  assert.equal(data.users[0].totalBytes, 2 * aBytes);
  assert.equal(data.users[0].devices[0].monthBytes, 2 * aBytes);
  assert.equal(data.users[1].devices[0].monthBytes, bBytes);
  assert.equal(data.users[0].devices[0].name, '笔记本 🌏');
  const stats = await (await request('/api/public/stats')).json();
  assert.equal(data.users[0].devices[0].id, stats.users[0].devices[0].id);
  assert.notEqual(data.users[0].devices[0].id, data.users[1].devices[0].id);
  for (const secret of ['private-device-id', 'private-hostname', 'private@example.com', 'private-session', users[0].token]) assert.ok(!raw.includes(secret), secret);
  await request('/api/devices/private-device-id', users[0], null, 'DELETE');
  const deleted = await (await request('/api/public/uploads')).json();
  assert.equal(deleted.users[0].devices.length, 0);
  assert.equal(deleted.users[0].totalBytes, 2 * aBytes);
  assert.equal(deleted.monthBytes, data.monthBytes);
});

test('upload details survive restart, preserve legacy totals and roll over at Shanghai month boundary', async (t) => {
  let now = Date.parse('2026-10-31T15:59:59Z');
  const record = payload('laptop', 100);
  const bytes = Buffer.byteLength(JSON.stringify(record));
  const { app, request, dir } = await fixture(t, { now: () => now });
  app.archive.db.prepare('INSERT INTO upload_usage VALUES (?, ?)').run('2026-10-01', 1234);
  await request('/api/ingest', users[0], record);
  const before = await (await request('/api/public/uploads')).json();
  assert.equal(before.monthBytes, bytes + 1234);
  assert.equal(before.users[0].monthBytes, bytes);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-details-restore-'));
  fs.copyFileSync(path.join(dir, 'user-a.json'), path.join(copy, 'user-a.json'));
  app.archive.db.prepare('VACUUM INTO ?').run(path.join(copy, 'history.sqlite'));
  now += 1000;
  const restored = await createApp({ users, dataDir: copy, now: () => now });
  await restored.start(0);
  t.after(() => restored.stop());
  const base = `http://127.0.0.1:${restored.server.address().port}`;
  const read = async () => (await fetch(base + '/api/public/uploads')).json();
  const rolled = await read();
  assert.equal(rolled.day, '2026-11-01');
  assert.equal(rolled.monthBytes, 0);
  assert.equal(rolled.todayBytes, 0);
  assert.equal(rolled.users[0].devices[0].monthBytes, 0);
  assert.equal(rolled.users[0].totalBytes, bytes);
  assert.equal(rolled.trackingSince, before.trackingSince);
  await fetch(base + '/api/ingest', { method: 'POST', headers: { Authorization: `Bearer ${users[0].token}` }, body: JSON.stringify(record) });
  const after = await read();
  assert.equal(after.monthBytes, bytes);
  assert.equal(after.users[0].devices[0].monthBytes, bytes);
  assert.equal(after.users[0].totalBytes, 2 * bytes);
  assert.equal(after.totalBytes, 2 * bytes + 1234);
});

test('chunked, invalid, aborted and rejected uploads report received bytes without assigning failed devices', async (t) => {
  const http = require('node:http');
  const { app, request } = await fixture(t, { dailyUploadLimitBytes: 10 * 1024 * 1024 });
  const body = JSON.stringify({ ...payload('laptop', 100), displayName: '工作电脑' });
  const send = (raw) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: app.server.address().port, path: '/api/ingest', method: 'POST', headers: { Authorization: `Bearer ${users[0].token}`, 'transfer-encoding': 'chunked' } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.write(raw); req.end();
  });
  assert.deepEqual(await Promise.all([send(body), send(body), send('{invalid}')]), [200, 200, 400]);
  const data = await (await request('/api/public/uploads')).json();
  const validBytes = Buffer.byteLength(body) * 2;
  assert.equal(data.todayBytes, validBytes + Buffer.byteLength('{invalid}'));
  assert.equal(data.users[0].totalBytes, data.todayBytes);
  assert.equal(data.users[0].devices[0].monthBytes, validBytes);
  await request('/api/ingest', users[0], { deviceId: 'too-big', ignored: 'x'.repeat(MAX_JSON_BODY_BYTES + 1) });
  await request('/api/ingest', null, payload('unauthorized', 1));
  assert.equal((await (await request('/api/public/uploads')).json()).totalBytes, data.totalBytes);
  // Keep a request in flight so a query sees its reserved budget, then abort it.
  const partial = '{partial upload';
  const req = http.request({ host: '127.0.0.1', port: app.server.address().port, path: '/api/ingest', method: 'POST', headers: { Authorization: `Bearer ${users[0].token}`, 'transfer-encoding': 'chunked' } });
  req.on('error', () => {}); req.write(partial);
  let pending;
  for (let i = 0; i < 30; i++) {
    pending = await (await request('/api/public/uploads')).json();
    if (pending.todayBytes > data.todayBytes) break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(pending.todayBytes, data.todayBytes + MAX_JSON_BODY_BYTES);
  req.destroy();
  let final;
  for (let i = 0; i < 30; i++) {
    final = await (await request('/api/public/uploads')).json();
    if (final.todayBytes === data.todayBytes + Buffer.byteLength(partial)) break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(final.todayBytes, data.todayBytes + Buffer.byteLength(partial));
  assert.equal(final.users[0].totalBytes, final.todayBytes);
  assert.equal(final.users[0].devices[0].monthBytes, validBytes);
});

test('multi-AGY account attribution, private hint isolation, groups config and monthly-share API', async (t) => {
  const sharedAcct = 'agy_111111111111';
  const personalAcct = 'agy_222222222222';
  const groupsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-groups-test-'));
  t.after(() => fs.rmSync(groupsDir, { recursive: true, force: true }));
  const groupsFile = path.join(groupsDir, 'groups.json');
  fs.writeFileSync(groupsFile, JSON.stringify({
    accounts: {
      [sharedAcct]: { alias: '家庭共享号' },
      [personalAcct]: { alias: '个人号' }
    },
    groups: [
      { id: 'family-shared', name: '家庭组 A', mode: 'accounts', accounts: [sharedAcct] },
      { id: 'all-agy', name: '指定成员 AGY', mode: 'users', users: ['user-a', 'user-b'], clients: ['antigravity'] }
    ]
  }));

  const nowMs = Date.parse('2026-12-11T08:00:00Z');
  const { request, dir } = await fixture(t, { groupsFile, now: () => nowMs });

  const makeRich = (deviceId, displayName, agyTokens, codexTokens, acctDaily) => ({
    ...payload(deviceId, agyTokens + codexTokens),
    displayName,
    history: {
      daily: [{
        date: '2026-12-10', tokens: agyTokens + codexTokens, cost: (agyTokens + codexTokens) / 1e6,
        messages: 10, cacheReadTokens: Math.floor(agyTokens * 0.8), cacheWriteTokens: 0, outputTokens: 1000, tokenComponentsAvailable: true,
        perClient: {
          antigravity: { tokens: agyTokens, cost: agyTokens / 1e6, cacheReadTokens: Math.floor(agyTokens * 0.8), cacheWriteTokens: 0, outputTokens: 800 },
          ...(codexTokens ? { codex: { tokens: codexTokens, cost: codexTokens / 1e6, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 200 } } : {})
        },
        perModel: { 'gemini-4-neon': { tokens: agyTokens, cost: agyTokens / 1e6 } }
      }],
      monthly: [{
        month: '2026-12', tokens: agyTokens + codexTokens, cost: (agyTokens + codexTokens) / 1e6,
        messages: 10, cacheReadTokens: Math.floor(agyTokens * 0.8), cacheWriteTokens: 0, outputTokens: 1000, tokenComponentsAvailable: true,
        perClient: {
          antigravity: { tokens: agyTokens, cost: agyTokens / 1e6, cacheReadTokens: Math.floor(agyTokens * 0.8), cacheWriteTokens: 0, outputTokens: 800 },
          ...(codexTokens ? { codex: { tokens: codexTokens, cost: codexTokens / 1e6, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 200 } } : {})
        },
        perModel: { 'gemini-4-neon': { tokens: agyTokens, cost: agyTokens / 1e6 } }
      }]
    },
    agyAccounts: {
      version: 1,
      accounts: {
        [sharedAcct]: { hint: 's***h@g***', lastSeen: '2026-12-10T10:00:00Z' },
        ...(acctDaily[personalAcct] ? { [personalAcct]: { hint: 'p***a@g***', lastSeen: '2026-12-10T12:00:00Z' } } : {})
      },
      daily: [{ date: '2026-12-10', accounts: acctDaily }]
    }
  });

  // user-a uses sharedAcct (600k) + personalAcct (400k) + codex (500k)
  assert.equal((await request('/api/ingest', users[0], makeRich('pc-a', 'A 的电脑', 1_000_000, 500_000, {
    [sharedAcct]: { tokens: 600_000, cost: 0.6, messages: 6, cacheReadTokens: 480_000, cacheWriteTokens: 0, outputTokens: 500, perModel: { 'gemini-4-neon': { tokens: 600_000, cost: 0.6 } } },
    [personalAcct]: { tokens: 400_000, cost: 0.4, messages: 4, cacheReadTokens: 320_000, cacheWriteTokens: 0, outputTokens: 300, perModel: { 'gemini-4-carbon': { tokens: 400_000, cost: 0.4 } } }
  }))).status, 200);

  // user-b uses sharedAcct (400k) only
  assert.equal((await request('/api/ingest', users[1], makeRich('pc-b', 'B 的电脑', 400_000, 0, {
    [sharedAcct]: { tokens: 400_000, cost: 0.4, messages: 4, cacheReadTokens: 320_000, cacheWriteTokens: 0, outputTokens: 400, perModel: { 'gemini-4-neon': { tokens: 400_000, cost: 0.4 } } }
  }))).status, 200);

  // Private hints stay strictly on disk and never appear in public endpoints
  const privateMeta = JSON.parse(fs.readFileSync(path.join(dir, 'agy-accounts-private.json'), 'utf8'));
  assert.equal(privateMeta[sharedAcct].hint, 's***h@g***');

  const statsRes = await (await request('/api/public/stats')).json();
  const statsJson = JSON.stringify(statsRes);
  assert.equal(statsJson.includes('s***h@g***'), false, 'private hint must not leak to /api/public/stats');
  assert.equal(statsJson.includes('p***a@g***'), false);
  assert.deepEqual(statsRes.accounts.map((a) => a.alias), ['家庭共享号', '个人号']);
  assert.equal(statsRes.history['user-a'].accounts.daily[sharedAcct][0].tokens, 600_000);
  assert.equal(statsRes.history['user-a'].accounts.daily[personalAcct][0].tokens, 400_000);

  // Monthly share for account-based family group excludes personalAcct & codex!
  const familyShare = await (await request('/api/public/monthly-share?group=family-shared&month=2026-12')).json();
  assert.equal(familyShare.totalTokens, 1_000_000);
  assert.equal(familyShare.members.length, 2);
  assert.equal(familyShare.members[0].id, 'user-a');
  assert.equal(familyShare.members[0].tokens, 600_000);
  assert.equal(familyShare.members[0].tokenShare, 0.6);
  assert.equal(familyShare.members[1].id, 'user-b');
  assert.equal(familyShare.members[1].tokens, 400_000);

  // Monthly share for user-based group filtered to antigravity excludes codex (500k)
  const userGroupShare = await (await request('/api/public/monthly-share?group=all-agy&month=2026-12')).json();
  assert.equal(userGroupShare.totalTokens, 1_400_000);

  // Monthly share by direct ?account= query and default overview snapshot
  const acctShare = await (await request(`/api/public/monthly-share?account=${sharedAcct}&month=2026-12`)).json();
  assert.equal(acctShare.totalTokens, 1_000_000);
  const overview = await (await request('/api/public/monthly-share')).json();
  assert.equal(overview.groups.length, 2);
  assert.equal(overview.accounts.length, 2);
  assert.equal((await request('/api/public/monthly-share?group=missing')).status, 404);
});

test('gzip ingest charges wire bytes, rejects zip bombs with 413 and unsupported encodings with 415', async (t) => {
  const { app, request } = await fixture(t);
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  const record = payload('gz-laptop', 500);
  const rawJson = Buffer.from(JSON.stringify(record));
  const gzipped = zlib.gzipSync(rawJson);
  assert.ok(gzipped.length < rawJson.length);

  const okRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'content-encoding': 'gzip'
    },
    body: gzipped
  });
  assert.equal(okRes.status, 200);
  const okAck = await okRes.json();
  assert.equal(okAck.ok, true);
  assert.deepEqual(okAck.capabilities, { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1 });

  const traffic = await (await request('/api/public/uploads')).json();
  assert.equal(traffic.todayBytes, gzipped.length);
  assert.equal(traffic.users[0].devices[0].todayBytes, gzipped.length);

  // Zip bomb: tiny compressed wire body expanding beyond MAX_JSON_BODY_BYTES -> 413 + Connection: close
  const bomb = zlib.gzipSync(Buffer.alloc(MAX_JSON_BODY_BYTES + 128 * 1024, 0x20));
  assert.ok(bomb.length < 32 * 1024);
  const bombRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[1].token}`,
      'content-type': 'application/json',
      'content-encoding': 'gzip'
    },
    body: bomb
  });
  assert.equal(bombRes.status, 413);
  assert.equal((bombRes.headers.get('connection') || '').toLowerCase(), 'close');
  assert.equal(app.hubs.get('user-b').getDevices().length, 0);

  // Unsupported and chained Content-Encoding -> 415
  for (const enc of ['br', 'deflate', 'gzip, gzip']) {
    const res = await fetch(baseUrl + '/api/ingest', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${users[1].token}`,
        'content-type': 'application/json',
        'content-encoding': enc
      },
      body: gzipped
    });
    assert.equal(res.status, 415, `expected 415 for ${enc}`);
  }

  // Corrupt gzip payload -> 400
  const corruptRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[1].token}`,
      'content-type': 'application/json',
      'content-encoding': 'gzip'
    },
    body: Buffer.from('not-valid-gzip-bytes')
  });
  assert.equal(corruptRes.status, 400);
});

test('delta ingest, sidecar agyAccounts/displayName, legacy client compat gate and patch caps', async (t) => {
  const { app, request, dir } = await fixture(t, { now: () => Date.parse('2026-12-11T08:00:00Z') });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  const acctKey = 'agy_abcdef012345';

  // Legacy 0.108.0 run.cjs client sends x-token-monitor-upload: 1 + displayName WITHOUT x-token-usage-agy-delta: 1
  const legacyRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({ ...payload('legacy-dev', 100), displayName: 'Legacy PC' })
  });
  assert.equal(legacyRes.status, 200);
  const legacyAck = await legacyRes.json();
  assert.equal(legacyAck.upload, undefined, 'legacy client with displayName must not get upload baseline');
  assert.deepEqual(legacyAck.capabilities, { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1 });

  // Stock upstream client with neither displayName nor agyAccounts DOES get upload baseline
  const stockRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[1].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify(payload('stock-dev', 150))
  });
  assert.equal(stockRes.status, 200);
  const stockAck = await stockRes.json();
  assert.equal(stockAck.upload?.version, 1);
  assert.equal(typeof stockAck.upload?.revision, 'string');

  // Upgraded client sends x-token-usage-agy-delta: 1 + displayName + agyAccounts
  const basePayload = payload('delta-dev', 200);
  basePayload.history.daily = [{ date: '2026-12-11', tokens: 200, cost: 0.2, perClient: { antigravity: { tokens: 200, cost: 0.2 } }, perModel: {} }];
  basePayload.history.monthly = [{ month: '2026-12', tokens: 200, cost: 0.2, perClient: { antigravity: { tokens: 200, cost: 0.2 } }, perModel: {} }];
  const initialAgy = {
    version: 1,
    accounts: { [acctKey]: { hint: 'd***a@g***', lastSeen: '2026-12-11T08:00:00Z' } },
    daily: [{ date: '2026-12-11', accounts: { [acctKey]: { tokens: 200, cost: 0.2, messages: 2, cacheReadTokens: 100, outputTokens: 20, perModel: { 'gemini-4': { tokens: 200, cost: 0.2 } } } } }]
  };
  const firstRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({ ...basePayload, displayName: 'Delta PC', agyAccounts: initialAgy })
  });
  assert.equal(firstRes.status, 200);
  const firstAck = await firstRes.json();
  assert.equal(firstAck.upload?.version, 1);
  const rev1 = firstAck.upload.revision;

  // Unchanged captureAccounts returns false (no redundant rollup work)
  assert.equal(app.archive.captureAccounts('user-a', 'delta-dev', initialAgy), false);

  // Record mtime of device-names.json before sending delta with unchanged displayName
  const namesPath = path.join(dir, 'device-names.json');
  const past = new Date(Date.now() - 60_000);
  fs.utimesSync(namesPath, past, past);
  const mtimeBefore = fs.statSync(namesPath).mtimeMs;

  // Send gzipped /api/ingest/delta with updated tokens + unchanged displayName + updated agyAccounts sidecar
  const nextPayload = structuredClone(basePayload);
  nextPayload.today.totalTokens = 350;
  nextPayload.month.totalTokens = 350;
  nextPayload.allTime.totalTokens = 350;
  nextPayload.history.daily[0].tokens = 350;
  nextPayload.history.monthly[0].tokens = 350;
  const deltaEnvelope = {
    deviceId: 'delta-dev',
    baseRevision: rev1,
    patch: statsPatch(basePayload, nextPayload),
    displayName: 'Delta PC',
    agyAccounts: {
      version: 1,
      accounts: { [acctKey]: { hint: 'd***a@g***', lastSeen: '2026-12-11T08:00:00Z' } },
      daily: [{ date: '2026-12-11', accounts: { [acctKey]: { tokens: 350, cost: 0.35, messages: 3, cacheReadTokens: 180, outputTokens: 30, perModel: { 'gemini-4': { tokens: 350, cost: 0.35 } } } } }]
    }
  };
  const deltaRes = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'content-encoding': 'gzip',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: zlib.gzipSync(Buffer.from(JSON.stringify(deltaEnvelope)))
  });
  assert.equal(deltaRes.status, 200);
  const deltaAck = await deltaRes.json();
  assert.equal(deltaAck.upload?.version, 1);
  assert.notEqual(deltaAck.upload.revision, rev1);
  assert.equal(fs.statSync(namesPath).mtimeMs, mtimeBefore, 'unchanged displayName must not rewrite device-names.json');

  const stats = await (await request('/api/public/stats')).json();
  const userA = stats.users.find((u) => u.id === 'user-a');
  const deltaDev = userA.devices.find((d) => d.name === 'Delta PC');
  assert.equal(deltaDev.periods.allTime.totalTokens, 350);
  assert.equal(stats.history['user-a'].accounts.daily[acctKey][0].tokens, 350);

  // Stale baseRevision -> 409
  const staleRes = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'delta-dev', baseRevision: rev1, patch: [] })
  });
  assert.equal(staleRes.status, 409);

  // Patch length > 5000 -> 400
  const hugePatch = Array.from({ length: 5001 }, () => ({ op: 'replace', path: '/updatedAt', value: '2026-12-11T08:01:00Z' }));
  const tooManyOps = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'delta-dev', baseRevision: deltaAck.upload.revision, patch: hugePatch })
  });
  assert.equal(tooManyOps.status, 400);

  // Pointer depth > 32 -> 400
  const deepPath = '/a'.repeat(33);
  const tooDeep = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'delta-dev', baseRevision: deltaAck.upload.revision, patch: [{ op: 'add', path: deepPath, value: 1 }] })
  });
  assert.equal(tooDeep.status, 400);
});

test('heartbeat echoes baseline, rejects midnight rollover with 409, and expired periods preserve componentsAvailable', async (t) => {
  let now = Date.parse('2026-12-11T15:00:00Z');
  const { app, request } = await fixture(t, { now: () => now });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  const makeTimedPayload = (deviceId, tokens, todayEndsAt, monthEndsAt) => {
    const p = payload(deviceId, tokens);
    p.updatedAt = new Date(now).toISOString();
    p.periodWindows = {
      today: { key: '2026-12-11', endsAt: todayEndsAt },
      month: { key: '2026-12', endsAt: monthEndsAt }
    };
    for (const k of ['today', 'month', 'allTime']) {
      p[k].capabilities = { tokenComponents: true };
      p[k].cacheReadTokens = Math.floor(tokens * 0.5);
      p[k].outputTokens = Math.floor(tokens * 0.1);
    }
    return p;
  };

  const dev1 = makeTimedPayload('hb-dev-1', 100, '2026-12-11T16:00:00Z', '2026-12-31T16:00:00Z');
  const firstRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify(dev1)
  });
  assert.equal(firstRes.status, 200);
  const rev = (await firstRes.json()).upload.revision;

  // Idle generatedAt & etag remain stable across repeated reads
  const s1Res = await request('/api/public/stats');
  const etag1 = s1Res.headers.get('etag');
  const s1 = await s1Res.json();
  now += 10_000;
  const s2Res = await request('/api/public/stats');
  const s2 = await s2Res.json();
  assert.equal(s2Res.headers.get('etag'), etag1);
  assert.equal(s2.generatedAt, s1.generatedAt);

  // Heartbeat before midnight -> 200 and echoes upload baseline + updates updatedAt
  now = Date.parse('2026-12-11T15:30:00Z');
  const hbRes = await fetch(baseUrl + '/api/ingest/heartbeat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'hb-dev-1', baseRevision: rev })
  });
  assert.equal(hbRes.status, 200);
  const hbAck = await hbRes.json();
  assert.deepEqual(hbAck, {
    ok: true,
    deviceId: 'hb-dev-1',
    upload: { version: 1, revision: rev },
    capabilities: { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1 }
  });
  const afterHb = await (await request('/api/public/stats')).json();
  assert.equal(afterHb.users[0].devices[0].updatedAt, '2026-12-11T15:30:00.000Z');
  assert.equal(afterHb.users[0].devices[0].stale, false);

  // Heartbeat with wrong revision -> 409
  const badHb = await fetch(baseUrl + '/api/ingest/heartbeat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'hb-dev-1', baseRevision: 'wrong-rev' })
  });
  assert.equal(badHb.status, 409);

  // Advance past Shanghai midnight (today.endsAt) -> heartbeat MUST return 409
  now = Date.parse('2026-12-11T16:00:05Z');
  const expiredHb = await fetch(baseUrl + '/api/ingest/heartbeat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'hb-dev-1', baseRevision: rev })
  });
  assert.equal(expiredHb.status, 409);

  // Second device ingests on new day; expired dev-1 must NOT break user's componentsAvailable!
  const dev2 = makeTimedPayload('hb-dev-2', 200, '2026-12-12T16:00:00Z', '2026-12-31T16:00:00Z');
  assert.equal((await request('/api/ingest', users[0], dev2)).status, 200);
  const postMidnight = await (await request('/api/public/stats')).json();
  assert.equal(postMidnight.users[0].periods.today.totalTokens, 200);
  assert.equal(postMidnight.users[0].periods.today.componentsAvailable, true);
  assert.equal(postMidnight.users[0].devices[0].periods.today.totalTokens, 0);
  assert.equal(postMidnight.users[0].devices[0].periods.today.componentsAvailable, true);
});

test('DELETE evicts delta baseline and heartbeat; unsupported write routes return 404', async (t) => {
  const { app, request } = await fixture(t);
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  const rec = payload('ephemeral', 100);
  const initRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({ ...rec, displayName: 'Temp Device' })
  });
  assert.equal(initRes.status, 200);
  const rev = (await initRes.json()).upload.revision;

  assert.equal((await request('/api/devices/ephemeral', users[0], null, 'DELETE')).status, 200);
  assert.equal(app.hubs.get('user-a').getDevices().length, 0);

  // Stale delta and heartbeat cannot resurrect deleted device
  const deltaAfterDelete = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'ephemeral', baseRevision: rev, patch: [] })
  });
  assert.equal(deltaAfterDelete.status, 409);
  const hbAfterDelete = await fetch(baseUrl + '/api/ingest/heartbeat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'ephemeral', baseRevision: rev })
  });
  assert.equal(hbAfterDelete.status, 409);
  assert.equal(app.hubs.get('user-a').getDevices().length, 0);

  // Quota-bypass write routes are rejected with 404
  assert.equal((await request('/api/ingest/compact', users[0], { deviceId: 'x' }, 'POST')).status, 404);
  assert.equal((await request('/api/fixed-ranges?deviceId=x', users[0], {}, 'PUT')).status, 404);
  assert.equal((await request('/api/all-time-projects?deviceId=x', users[0], {}, 'PUT')).status, 404);
});

test('per-user daily upload cap isolates one runaway user without blocking others', async (t) => {
  const record = payload('laptop', 100);
  const bytes = Buffer.byteLength(JSON.stringify(record));
  const { request, app } = await fixture(t, {
    dailyUploadLimitBytes: bytes * 5,
    dailyUserUploadLimitBytes: bytes
  });
  assert.equal((await request('/api/ingest', users[0], record)).status, 200);
  const userBlocked = await request('/api/ingest', users[0], record);
  assert.equal(userBlocked.status, 429);
  const errBody = await userBlocked.json();
  assert.equal(errBody.error, 'daily_upload_limit');
  assert.equal(errBody.scope, 'user');
  assert.equal(errBody.limitBytes, bytes);

  // User B is unaffected by User A's per-user cap
  assert.equal((await request('/api/ingest', users[1], record)).status, 200);
  assert.equal(app.hubs.get('user-b').getDevices().length, 1);
  const traffic = await (await request('/api/public/uploads')).json();
  assert.equal(traffic.todayBytes, bytes * 2);
});

test('PUBLIC_STATS_SCHEMA v1 and v2 projection and buildMonthlyShareSnapshot compatibility', async (t) => {
  const nowMs = Date.parse('2026-12-11T08:00:00Z');
  const acctKey = 'agy_999999999999';
  const rich = {
    ...payload('schema-dev', 1000),
    displayName: 'Schema PC',
    history: {
      daily: [{
        date: '2026-12-10', tokens: 1000, cost: 1.234567,
        messages: 0, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100, unpricedTokens: 0,
        tokenComponentsAvailable: true,
        perClient: { antigravity: { tokens: 1000, cost: 1.234567, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100 } },
        perModel: { 'gemini-4': { tokens: 1000, cost: 1.234567, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100 } }
      }],
      monthly: [{
        month: '2026-12', tokens: 1000, cost: 1.234567,
        messages: 0, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100, unpricedTokens: 0,
        tokenComponentsAvailable: true,
        perClient: { antigravity: { tokens: 1000, cost: 1.234567, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100 } },
        perModel: { 'gemini-4': { tokens: 1000, cost: 1.234567, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100 } }
      }]
    },
    agyAccounts: {
      version: 1,
      accounts: { [acctKey]: { hint: 's***a@g***', lastSeen: '2026-12-10T10:00:00Z' } },
      daily: [{ date: '2026-12-10', accounts: { [acctKey]: { tokens: 1000, cost: 1.234567, messages: 0, cacheReadTokens: 800, cacheWriteTokens: 0, outputTokens: 100, perModel: { 'gemini-4': { tokens: 1000, cost: 1.234567 } } } } }]
    }
  };

  // Schema v1 (default)
  const v1Fix = await fixture(t, { now: () => nowMs });
  assert.equal((await v1Fix.request('/api/ingest', users[0], rich)).status, 200);
  const v1 = await (await v1Fix.request('/api/public/stats')).json();
  assert.equal(v1.schemaVersion, undefined);
  assert.ok(v1.periods);
  assert.ok(Array.isArray(v1.history['user-a'].daily));
  assert.equal(v1.history['user-a'].monthly, undefined);
  assert.equal(v1.history['user-a'].accounts.monthly, undefined);
  assert.ok(Array.isArray(v1.history['user-a'].accounts.daily[acctKey]));
  assert.ok(Array.isArray(v1.users[0].devices[0].history.monthly));
  const v1Day = v1.history['user-a'].daily[0];
  assert.equal(v1Day.cost, 1.2346);
  assert.equal(v1Day.unclassifiedTokens, 0);
  assert.equal(Object.hasOwn(v1Day, 'cacheWriteTokens'), false);
  assert.equal(Object.hasOwn(v1Day, 'messages'), false);
  assert.equal(Object.hasOwn(v1Day, 'unpricedTokens'), false);

  // Schema v2 (via PUBLIC_STATS_SCHEMA=2 env)
  process.env.PUBLIC_STATS_SCHEMA = '2';
  t.after(() => { delete process.env.PUBLIC_STATS_SCHEMA; });
  const v2Fix = await fixture(t, { now: () => nowMs });
  assert.equal((await v2Fix.request('/api/ingest', users[0], rich)).status, 200);
  const v2 = await (await v2Fix.request('/api/public/stats')).json();
  assert.equal(v2.schemaVersion, 2);
  assert.equal(v2.periods, undefined);
  assert.equal(v2.history['user-a'].daily, undefined);
  assert.equal(v2.users[0].devices[0].history.monthly, undefined);
  assert.ok(Array.isArray(v2.history['user-a'].accounts.daily[acctKey]));
  const v2Day = v2.users[0].devices[0].history.daily[0];
  assert.equal(v2Day.cost, 1.2346);
  assert.equal(Object.hasOwn(v2Day, 'unclassifiedTokens'), false);
  assert.equal(Object.hasOwn(v2Day.perModel['gemini-4'], 'unclassifiedTokens'), false);

  // buildMonthlyShareSnapshot works identically on both v1 and v2 projected snapshots
  const shareFromApi = await (await v2Fix.request('/api/public/monthly-share')).json();
  const shareFromV2 = buildMonthlyShareSnapshot(v2, { now: nowMs });
  const shareFromV1 = buildMonthlyShareSnapshot(v1, { now: nowMs });
  assert.equal(shareFromV2.allUsers.totalTokens, 1000);
  assert.equal(shareFromV2.allUsers.members[0].unclassifiedTokens, 0);
  assert.deepEqual(shareFromV2.availableMonths, shareFromApi.availableMonths);
  assert.equal(shareFromV2.allUsers.totalTokens, shareFromV1.allUsers.totalTokens);
  assert.equal(shareFromV2.accounts[0].totalTokens, 1000);
});

function writeClientReleaseFixture(releaseDir, filesMap, manifestOverrides = {}) {
  fs.mkdirSync(releaseDir, { recursive: true });
  const sortedNames = Object.keys(filesMap).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const filesMeta = {};
  const hashes = {};
  for (const name of sortedNames) {
    const buf = Buffer.from(filesMap[name], 'utf8');
    fs.writeFileSync(path.join(releaseDir, name), buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    hashes[name] = sha256;
    filesMeta[name] = { sha256, size: buf.byteLength };
  }
  const canonicalInput = sortedNames.map((n) => `${n}:${hashes[n]}\n`).join('');
  const version = crypto.createHash('sha256').update(canonicalInput, 'utf8').digest('hex').slice(0, 16);
  assert.equal(version, computeCanonicalClientVersion(hashes));
  const manifest = {
    schemaVersion: 1,
    version,
    commit: '1234567890abcdef1234567890abcdef12345678',
    updatedAt: '2026-12-11T10:00:00Z',
    minNodeMajor: 22,
    files: filesMeta,
    ...manifestOverrides
  };
  const tmp = path.join(releaseDir, `manifest.${crypto.randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, path.join(releaseDir, 'manifest.json'));
  return { version, manifest };
}

function rawHttpGet(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks)
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('client-update API advertises clientVersion in ingest/delta/heartbeat ACKs and serves gzip + ETag/304 with auth', async (t) => {
  let now = Date.parse('2026-12-11T10:00:00Z');
  const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-client-rel-'));
  t.after(() => fs.rmSync(releaseDir, { recursive: true, force: true }));

  const filesV1 = {
    'run.cjs': `'use strict';\n// ${'a'.repeat(2048)}\nmodule.exports = { v: 1 };\n`,
    'agy-accounts.cjs': `'use strict';\n// ${'b'.repeat(2048)}\nmodule.exports = { agy: 1 };\n`,
    'updater.cjs': `'use strict';\nmodule.exports = { updater: 1 };\n`
  };
  const { version: v1 } = writeClientReleaseFixture(releaseDir, filesV1);
  const { app, request } = await fixture(t, { clientReleaseDir: releaseDir, now: () => now });
  const port = app.server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  // Auth enforcement on GET /api/client-update
  assert.equal((await request('/api/client-update')).status, 401);
  assert.equal((await request('/api/client-update', { token: 'wrong-token-value' })).status, 401);
  assert.equal((await request('/api/client-update', users[0], {}, 'POST')).status, 405);

  // capabilities.clientVersion returned on /api/ingest, /api/ingest/delta, and /api/ingest/heartbeat
  const p1 = payload('release-dev', 100);
  p1.updatedAt = new Date(now).toISOString();
  const ingestRes = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify(p1)
  });
  assert.equal(ingestRes.status, 200);
  const ingestAck = await ingestRes.json();
  assert.deepEqual(ingestAck.capabilities, { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1, clientVersion: v1 });

  const p2 = structuredClone(p1);
  p2.today.totalTokens = 200;
  p2.month.totalTokens = 200;
  p2.allTime.totalTokens = 200;
  const deltaRes = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({ deviceId: 'release-dev', baseRevision: ingestAck.upload.revision, patch: statsPatch(p1, p2) })
  });
  assert.equal(deltaRes.status, 200);
  const deltaAck = await deltaRes.json();
  assert.deepEqual(deltaAck.capabilities, { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1, clientVersion: v1 });

  const hbRes = await fetch(baseUrl + '/api/ingest/heartbeat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'release-dev', baseRevision: deltaAck.upload.revision })
  });
  assert.equal(hbRes.status, 200);
  const hbAck = await hbRes.json();
  assert.deepEqual(hbAck.capabilities, { gzip: 1, heartbeat: 1, agyDelta: 1, quotaWindows: 1, clientVersion: v1 });

  // Gzipped 200 response with ETag and Cache-Control: no-store
  const gzResp = await rawHttpGet(port, '/api/client-update', {
    Authorization: `Bearer ${users[0].token}`,
    'Accept-Encoding': 'gzip'
  });
  assert.equal(gzResp.status, 200);
  assert.equal(gzResp.headers['content-encoding'], 'gzip');
  assert.equal(gzResp.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(gzResp.headers['cache-control'], 'no-store');
  assert.equal(gzResp.headers.etag, `W/"${v1}"`);
  assert.equal(gzResp.headers.vary, 'Accept-Encoding');
  const decoded = JSON.parse(zlib.gunzipSync(gzResp.body).toString('utf8'));
  assert.equal(decoded.schemaVersion, 1);
  assert.equal(decoded.version, v1);
  assert.equal(decoded.minNodeMajor, 22);
  assert.equal(decoded.files['run.cjs'].content, filesV1['run.cjs']);
  assert.equal(decoded.files['agy-accounts.cjs'].content, filesV1['agy-accounts.cjs']);
  assert.equal(decoded.files['updater.cjs'].content, filesV1['updater.cjs']);

  // Uncompressed response with X-Token-Monitor-Secret auth
  const rawResp = await rawHttpGet(port, '/api/client-update', {
    'X-Token-Monitor-Secret': users[1].token,
    'Accept-Encoding': 'identity'
  });
  assert.equal(rawResp.status, 200);
  assert.equal(rawResp.headers['content-encoding'], undefined);
  assert.ok(gzResp.body.length < rawResp.body.length);
  assert.deepEqual(JSON.parse(rawResp.body.toString('utf8')), decoded);

  // Conditional 304 Not Modified on weak and strong ETag forms
  for (const inm of [`W/"${v1}"`, `"${v1}"`]) {
    const notMod = await rawHttpGet(port, '/api/client-update', {
      Authorization: `Bearer ${users[0].token}`,
      'Accept-Encoding': 'gzip',
      'If-None-Match': inm
    });
    assert.equal(notMod.status, 304);
    assert.equal(notMod.body.length, 0);
    assert.equal(notMod.headers.etag, `W/"${v1}"`);
    assert.equal(notMod.headers['cache-control'], 'no-store');
  }
});

test('client-update hot-reloads after 5s throttle and safely returns 404 on missing or tampered manifests', async (t) => {
  let now = Date.parse('2026-12-11T10:00:00Z');
  const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-client-hot-'));
  t.after(() => fs.rmSync(releaseDir, { recursive: true, force: true }));

  const filesV1 = {
    'run.cjs': "'use strict';\nmodule.exports = 1;\n",
    'agy-accounts.cjs': "'use strict';\nmodule.exports = 'a1';\n"
  };
  const { version: v1 } = writeClientReleaseFixture(releaseDir, filesV1);
  const { request } = await fixture(t, { clientReleaseDir: releaseDir, now: () => now });

  const first = await request('/api/client-update', users[0]);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).version, v1);

  // Publish v2 to disk
  const filesV2 = {
    'run.cjs': "'use strict';\nmodule.exports = 2;\n",
    'agy-accounts.cjs': "'use strict';\nmodule.exports = 'a2';\n"
  };
  const { version: v2 } = writeClientReleaseFixture(releaseDir, filesV2);
  assert.notEqual(v2, v1);

  // Within 5s throttle window -> still serves cached v1
  now += 2000;
  const cached = await request('/api/client-update', users[0]);
  assert.equal(cached.status, 200);
  assert.equal((await cached.json()).version, v1);

  // After 5s throttle window -> hot-reloads v2
  now += 3500;
  const reloaded = await request('/api/client-update', users[0]);
  assert.equal(reloaded.status, 200);
  assert.equal(reloaded.headers.get('etag'), `W/"${v2}"`);
  assert.equal((await reloaded.json()).version, v2);

  // Tampered file hash in manifest -> 404 without crashing, capabilities omits clientVersion
  now += 6000;
  writeClientReleaseFixture(releaseDir, filesV2, {
    files: {
      'run.cjs': { sha256: '0'.repeat(64), size: Buffer.byteLength(filesV2['run.cjs']) },
      'agy-accounts.cjs': { sha256: crypto.createHash('sha256').update(filesV2['agy-accounts.cjs']).digest('hex'), size: Buffer.byteLength(filesV2['agy-accounts.cjs']) }
    }
  });
  const badSha = await request('/api/client-update', users[0]);
  assert.equal(badSha.status, 404);
  assert.equal((await badSha.json()).error, 'client_release_unavailable');
  const ackWithoutRelease = await (await request('/api/ingest', users[0], payload('no-rel-dev', 50))).json();
  assert.equal(Object.hasOwn(ackWithoutRelease.capabilities, 'clientVersion'), false);

  // Tampered canonical bundle version -> 404
  now += 6000;
  writeClientReleaseFixture(releaseDir, filesV2, { version: 'f'.repeat(16) });
  assert.equal((await request('/api/client-update', users[0])).status, 404);

  // Path traversal filename -> 404
  now += 6000;
  writeClientReleaseFixture(releaseDir, filesV2, {
    files: {
      '../evil.cjs': { sha256: 'a'.repeat(64), size: 1 },
      'run.cjs': { sha256: 'b'.repeat(64), size: 1 },
      'agy-accounts.cjs': { sha256: 'c'.repeat(64), size: 1 }
    }
  });
  assert.equal((await request('/api/client-update', users[0])).status, 404);

  // Missing required agy-accounts.cjs -> 404
  now += 6000;
  const onlyRunHash = crypto.createHash('sha256').update(filesV2['run.cjs']).digest('hex');
  const onlyRunVer = computeCanonicalClientVersion({ 'run.cjs': onlyRunHash });
  fs.writeFileSync(path.join(releaseDir, 'manifest.json'), JSON.stringify({
    schemaVersion: 1,
    version: onlyRunVer,
    commit: 'local',
    updatedAt: '2026-12-11T10:00:00Z',
    minNodeMajor: 22,
    files: { 'run.cjs': { sha256: onlyRunHash, size: Buffer.byteLength(filesV2['run.cjs']) } }
  }));
  assert.equal((await request('/api/client-update', users[0])).status, 404);

  // Corrupt JSON -> 404 without crashing
  now += 6000;
  fs.writeFileSync(path.join(releaseDir, 'manifest.json'), '{corrupt json!!!');
  assert.equal((await request('/api/client-update', users[0])).status, 404);

  // Missing client-release directory -> 404
  const missingFix = await fixture(t);
  const missingResp = await missingFix.request('/api/client-update', users[0]);
  assert.equal(missingResp.status, 404);
  assert.equal((await missingResp.json()).error, 'client_release_unavailable');
});

test('quotaWindows ingest/delta merge, jitter clustering, monotonic envelope, multi-user idempotency, aliases and hint isolation', async (t) => {
  const nowMs = Date.parse('2026-12-11T15:00:00Z');
  const nowSec = Math.floor(nowMs / 1000);
  const agyShared = 'agy_a1b2c3d4e5f6';
  const agyUnconf = 'agy_223344556677';
  const codexNamed = 'codex_112233445566';
  const codexAuto = 'codex_6677889900aa';

  const groupsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-quota-groups-'));
  t.after(() => fs.rmSync(groupsDir, { recursive: true, force: true }));
  const groupsFile = path.join(groupsDir, 'groups.json');
  fs.writeFileSync(groupsFile, JSON.stringify({
    accounts: {
      [agyShared]: { alias: '共享账号 Alpha' },
      [codexNamed]: { alias: '共享 Codex Pro' }
    },
    groups: []
  }));

  const { app, request, dir } = await fixture(t, { groupsFile, now: () => nowMs });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  // Empty server omits quotaWindows completely
  const emptyStats = await (await request('/api/public/stats')).json();
  assert.equal(Object.hasOwn(emptyStats, 'quotaWindows'), false);

  const w5hStart = nowSec - 120 * 60;
  const w5hReset = w5hStart + 300 * 60;
  const w5hLog429Start = w5hStart - 10 * 3600;
  const w5hLog429Reset = w5hLog429Start + 300 * 60;
  const w7dStart = nowSec - 2 * 86400;
  const w7dReset = w7dStart + 10080 * 60;

  const baseA = payload('pc-a1', 1000);
  const firstIngest = await fetch(baseUrl + '/api/ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({
      ...baseA,
      quotaWindows: {
        version: 1,
        accounts: {
          [agyShared]: { provider: 'antigravity', hint: 'al***01@example.com', plan: 'Google AI Ultra' },
          [agyUnconf]: { provider: 'antigravity', hint: 'be***09@example.com', plan: 'Google AI Ultra' },
          [codexNamed]: { provider: 'codex', hint: 'co***01@openai.com', plan: 'Pro' },
          [codexAuto]: { provider: 'codex', hint: '', plan: 'Plus' }
        },
        windows: [
          {
            provider: 'antigravity',
            accountKey: agyShared,
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: w5hStart,
            resetSec: w5hReset,
            plan: 'Google AI Ultra',
            source: 'oauth',
            observedAtSec: nowSec - 600,
            pts: [[15, 125], [75, 372]],
            tokens: 100_000,
            cost: 1.23456,
            messages: 10
          },
          {
            provider: 'antigravity',
            accountKey: agyUnconf,
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: w5hLog429Start,
            resetSec: w5hLog429Reset,
            plan: 'Google AI Ultra',
            source: 'log429',
            observedAtSec: w5hLog429Reset - 3600,
            pts: [[240, 1000]],
            tokens: 50_000,
            cost: 0.5,
            messages: 5
          },
          {
            provider: 'codex',
            accountKey: codexNamed,
            pool: 'codex',
            poolLabel: 'Codex',
            kind: '7d',
            windowMin: 10080,
            startSec: w7dStart,
            resetSec: w7dReset,
            plan: 'Pro',
            source: 'codex_jsonl',
            observedAtSec: nowSec - 300,
            // Stale-session drop: 420 -> 210 must be flattened by monotonic running-max!
            pts: [[60, 100], [180, 420], [240, 210], [300, 500]],
            tokens: 250_000,
            cost: 4.5,
            messages: 20
          },
          {
            provider: 'codex',
            accountKey: codexAuto,
            pool: 'codex',
            poolLabel: 'Codex',
            kind: '7d',
            windowMin: 10080,
            startSec: w7dStart,
            resetSec: w7dReset,
            plan: 'Plus',
            source: 'codex_jsonl',
            observedAtSec: nowSec - 300,
            pts: [[120, 300]],
            tokens: 10_000,
            cost: 0.2,
            messages: 2
          }
        ]
      }
    })
  });
  assert.equal(firstIngest.status, 200);
  const firstAck = await firstIngest.json();
  assert.equal(firstAck.capabilities.quotaWindows, 1);
  assert.ok(firstAck.upload?.revision);

  // Repeating identical captureQuotaWindows is idempotent (changed === false)
  const repeatRes = app.archive.captureQuotaWindows('user-a', 'pc-a1', {
    version: 1,
    windows: [{
      provider: 'codex',
      accountKey: codexAuto,
      pool: 'codex',
      poolLabel: 'Codex',
      kind: '7d',
      windowMin: 10080,
      startSec: w7dStart,
      resetSec: w7dReset,
      plan: 'Plus',
      source: 'codex_jsonl',
      observedAtSec: nowSec - 300,
      pts: [[120, 300]],
      tokens: 10_000,
      cost: 0.2,
      messages: 2
    }]
  }, nowMs);
  assert.equal(repeatRes.changed, false);

  // Delta ingest from user-a:pc-a1 with:
  // - +120s jitter on 5h window (<= 300s -> merges into same window, replaces usage idempotently!)
  // - oauth upgrading log429 window within +200s -> source becomes 'oauth'
  // - -600s jitter on 7d codex window (<= 900s -> merges into same 7d window!)
  // - +600s shift on 5h window (> 300s -> creates distinct window!)
  const nextA = structuredClone(baseA);
  nextA.today.totalTokens = 1200;
  nextA.month.totalTokens = 1200;
  nextA.allTime.totalTokens = 1200;
  const deltaRes = await fetch(baseUrl + '/api/ingest/delta', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${users[0].token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal'
    },
    body: JSON.stringify({
      deviceId: 'pc-a1',
      baseRevision: firstAck.upload.revision,
      patch: statsPatch(baseA, nextA),
      quotaWindows: {
        version: 1,
        windows: [
          {
            provider: 'antigravity',
            accountKey: agyShared,
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: w5hStart + 120,
            resetSec: w5hReset + 120,
            plan: 'Google AI Ultra',
            source: 'log429', // lower precedence than existing oauth -> must keep 'oauth'!
            observedAtSec: nowSec - 200,
            pts: [[73, 350], [120, 500]], // 73+2=75 (350<372 -> stays 372), 120+2=122 (500)
            tokens: 120_000, // replaces 100_000, does NOT sum to 220_000!
            cost: 1.5,
            messages: 12
          },
          {
            provider: 'antigravity',
            accountKey: agyUnconf,
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: w5hLog429Start + 200,
            resetSec: w5hLog429Reset + 200,
            plan: 'Google AI Ultra',
            source: 'oauth', // upgrades existing log429!
            observedAtSec: w5hLog429Reset - 100,
            pts: [[100, 600]],
            tokens: 55_000,
            cost: 0.55,
            messages: 6
          },
          {
            provider: 'codex',
            accountKey: codexNamed,
            pool: 'codex',
            poolLabel: 'Codex',
            kind: '7d',
            windowMin: 10080,
            startSec: w7dStart - 600,
            resetSec: w7dReset - 600,
            plan: 'Pro',
            source: 'codex_jsonl',
            observedAtSec: nowSec - 100,
            pts: [[400, 620]],
            tokens: 300_000,
            cost: 5.25,
            messages: 25
          },
          {
            provider: 'antigravity',
            accountKey: agyShared,
            pool: 'gemini',
            poolLabel: 'Gemini',
            kind: '5h',
            windowMin: 300,
            startSec: w5hStart + 600,
            resetSec: w5hReset + 600, // >300s away -> distinct window
            plan: 'Google AI Ultra',
            source: 'rpc',
            observedAtSec: nowSec,
            pts: [[10, 50]],
            tokens: 5_000,
            cost: 0.05,
            messages: 1
          }
        ]
      }
    })
  });
  assert.equal(deltaRes.status, 200);

  // Second device for user-a AND another user (user-b) contribute to same shared 5h window
  assert.equal((await request('/api/ingest', users[0], {
    ...payload('pc-a2', 200),
    quotaWindows: {
      version: 1,
      windows: [{
        provider: 'antigravity',
        accountKey: agyShared,
        pool: 'gemini',
        poolLabel: 'Gemini',
        kind: '5h',
        windowMin: 300,
        startSec: w5hStart,
        resetSec: w5hReset,
        source: 'oauth',
        observedAtSec: nowSec - 150,
        pts: [[150, 410]], // stale drop from 500 -> clamped to 500
        tokens: 20_000,
        cost: 0.25,
        messages: 3
      }]
    }
  })).status, 200);

  assert.equal((await request('/api/ingest', users[1], {
    ...payload('pc-b1', 300),
    quotaWindows: {
      version: 1,
      windows: [{
        provider: 'antigravity',
        accountKey: agyShared,
        pool: 'gemini',
        poolLabel: 'Gemini',
        kind: '5h',
        windowMin: 300,
        startSec: w5hStart,
        resetSec: w5hReset,
        source: 'oauth',
        observedAtSec: nowSec - 50,
        pts: [[191, 840]],
        tokens: 39_300,
        cost: 0.55555,
        messages: 7
      }]
    }
  })).status, 200);

  // Private metadata persisted with 0600 permissions for BOTH agy_* and codex_*
  const privFile = path.join(dir, 'agy-accounts-private.json');
  assert.equal(fs.statSync(privFile).mode & 0o777, 0o600);
  const privMeta = JSON.parse(fs.readFileSync(privFile, 'utf8'));
  assert.equal(privMeta[agyShared].hint, 'al***01@example.com');
  assert.equal(privMeta[agyUnconf].hint, 'be***09@example.com');
  assert.equal(privMeta[codexNamed].hint, 'co***01@openai.com');
  assert.equal(privMeta[codexNamed].provider, 'codex');
  assert.equal(privMeta[codexNamed].plan, 'Pro');

  // Verify public projection: configured accounts hide hints behind configured alias;
  // unconfigured accounts safely display sanitized masked email (or #N if empty); "hint" key never exposed!
  const stats = await (await request('/api/public/stats')).json();
  const rawStats = JSON.stringify(stats);
  for (const secret of ['al***01@example.com', 'co***01@openai.com', '"hint"']) {
    assert.equal(rawStats.includes(secret), false, `private data leaked: ${secret}`);
  }
  // snapshot.accounts stays AGY-only (codex_* must not pollute AGY monthly-share accounts)
  assert.equal(stats.accounts.some((a) => a.id.startsWith('codex_')), false);

  const qw = stats.quotaWindows;
  assert.equal(qw.v, 1);
  // Configured accounts appear FIRST in groups.json order, followed by unconfigured accounts
  assert.deepEqual(qw.accounts.slice(0, 2).map((a) => a.id), [agyShared, codexNamed]);
  const acctById = new Map(qw.accounts.map((a) => [a.id, a]));
  assert.equal(acctById.get(agyShared).alias, '共享账号 Alpha');
  assert.equal(acctById.get(agyShared).provider, 'antigravity');
  assert.equal(acctById.get(agyShared).plan, 'Google AI Ultra');
  assert.equal(acctById.get(agyUnconf).alias, 'be***09@example.com');
  assert.equal(acctById.get(codexNamed).alias, '共享 Codex Pro');
  assert.equal(acctById.get(codexNamed).provider, 'codex');
  assert.equal(acctById.get(codexAuto).alias, 'Codex 账号 #1');

  // Check shared AGY 5h series: 2 distinct windows (first jitter-merged, second >300s away)
  const agySharedSeries = qw.series.find((s) => s.pr === 'antigravity' && s.a === agyShared && s.pl === 'gemini' && s.k === '5h');
  assert.ok(agySharedSeries);
  assert.equal(agySharedSeries.w.length, 2);
  const merged5h = agySharedSeries.w[0];
  assert.equal(merged5h.s, w5hStart);
  assert.equal(merged5h.r, w5hReset);
  assert.equal(merged5h.u, 840);
  assert.equal(merged5h.src, 'oauth'); // preserved over lower-precedence log429
  // Monotonic non-decreasing usedTenths in flattened p:
  for (let i = 3; i < merged5h.p.length; i += 2) {
    assert.ok(merged5h.p[i] >= merged5h.p[i - 2], `non-monotonic curve: ${JSON.stringify(merged5h.p)}`);
  }
  assert.equal(merged5h.p[merged5h.p.length - 1], 840);
  // Multi-device + multi-user aggregation (user-a = 120k + 20k = 140k, user-b = 39.3k)
  assert.deepEqual(merged5h.m, {
    'user-a': [140_000, 1.75],
    'user-b': [39_300, 0.5556]
  });
  assert.equal(merged5h.t, 179_300);
  assert.equal(merged5h.c, 2.3056);

  // Check log429 upgraded to oauth
  const agyUnconfSeries = qw.series.find((s) => s.a === agyUnconf && s.k === '5h');
  assert.equal(agyUnconfSeries.w.length, 1);
  assert.equal(agyUnconfSeries.w[0].src, 'oauth');
  assert.equal(agyUnconfSeries.w[0].u, 1000);

  // Check Codex 7d series: jitter-merged (-600s within 900s), monotonic envelope eliminated 420->210 drop
  const codexSeries = qw.series.find((s) => s.pr === 'codex' && s.a === codexNamed && s.k === '7d');
  assert.equal(codexSeries.w.length, 1);
  assert.equal(codexSeries.w[0].u, 620);
  assert.equal(codexSeries.w[0].t, 300_000);
  assert.equal(codexSeries.w[0].c, 5.25);
  for (let i = 3; i < codexSeries.w[0].p.length; i += 2) {
    assert.ok(codexSeries.w[0].p[i] >= codexSeries.w[0].p[i - 2]);
  }
});

test('quotaWindows validation bounds, retention/thinning caps, DELETE cleanup, 60d prune and v1/v2 parity', async (t) => {
  let nowMs = Date.parse('2026-12-11T15:00:00Z');
  const nowSec = Math.floor(nowMs / 1000);
  const { app, request } = await fixture(t, { now: () => nowMs });
  const agyKey = 'agy_111122223333';
  const codexKey = 'codex_444455556666';

  const validWin = (overrides = {}) => ({
    provider: 'antigravity',
    accountKey: agyKey,
    pool: 'gemini',
    poolLabel: 'Gemini',
    kind: '5h',
    windowMin: 300,
    startSec: nowSec - 18000,
    resetSec: nowSec,
    plan: 'Google AI Ultra',
    source: 'oauth',
    observedAtSec: nowSec - 60,
    pts: [[30, 200]],
    tokens: 1000,
    cost: 0.1,
    messages: 2,
    ...overrides
  });

  // Strict validation rejections -> 400 with zero archive side effects
  const invalidPayloads = [
    { version: 2, windows: [validWin()] },
    { version: 1, accounts: { bad_key: { provider: 'codex' } }, windows: [] },
    { version: 1, accounts: Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`codex_${i.toString(16).padStart(12, '0')}`, { provider: 'codex' }])), windows: [] },
    { version: 1, windows: Array.from({ length: 129 }, () => validWin()) },
    { version: 1, windows: [validWin({ provider: 'openai' })] },
    { version: 1, windows: [validWin({ accountKey: 'leak@gmail.com' })] },
    { version: 1, windows: [validWin({ pool: 'Bad Pool!' })] },
    { version: 1, windows: [validWin({ kind: '24h' })] },
    { version: 1, windows: [validWin({ windowMin: 30 })] },
    { version: 1, windows: [validWin({ windowMin: 20161 })] },
    { version: 1, windows: [validWin({ startSec: nowSec, resetSec: nowSec })] },
    { version: 1, windows: [validWin({ startSec: nowSec - 70 * 86400 - 18000, resetSec: nowSec - 70 * 86400 })] },
    { version: 1, windows: [validWin({ startSec: nowSec + 15 * 86400, resetSec: nowSec + 15 * 86400 + 18000 })] },
    { version: 1, windows: [validWin({ source: 'unknown' })] },
    { version: 1, windows: [validWin({ pts: Array.from({ length: 49 }, (_, i) => [i * 5, i * 10]) })] },
    { version: 1, windows: [validWin({ pts: [[316, 100]] })] },
    { version: 1, windows: [validWin({ pts: [[10, 1001]] })] },
    { version: 1, windows: [validWin({ tokens: -1 })] },
    { version: 1, windows: [validWin({ cost: -0.01 })] },
    { version: 1, windows: [validWin({ messages: -5 })] }
  ];
  for (const bad of invalidPayloads) {
    const res = await request('/api/ingest', users[0], { ...payload('bad-dev', 10), quotaWindows: bad });
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(bad).slice(0, 120)}`);
  }
  assert.equal(app.archive.readQuotaWindows(nowMs).length, 0);

  // Retention cap (28 5h windows -> public keeps 24 most recent) + thinning (45 pts -> <=20/36 stored, <=16/32 public)
  const pts45_5h = Array.from({ length: 45 }, (_, i) => [i * 6, i * 20]);
  const pts45_7d = Array.from({ length: 45 }, (_, i) => [i * 200, i * 20]);
  const many5h = Array.from({ length: 28 }, (_, i) => {
    const r = nowSec - (27 - i) * 6 * 3600;
    return validWin({
      startSec: r - 18000,
      resetSec: r,
      observedAtSec: r - 60,
      pts: i === 27 ? pts45_5h : [[30, 100 + i * 10]],
      tokens: 1000 + i,
      cost: 0.1
    });
  });
  const win7d = validWin({
    provider: 'codex',
    accountKey: codexKey,
    pool: 'codex',
    poolLabel: 'Codex',
    kind: '7d',
    windowMin: 10080,
    startSec: nowSec - 10080 * 60,
    resetSec: nowSec,
    source: 'codex_jsonl',
    pts: pts45_7d,
    tokens: 9000,
    cost: 0.9
  });
  assert.equal((await request('/api/ingest', users[0], {
    ...payload('dev-cap', 500),
    quotaWindows: { version: 1, windows: [...many5h, win7d] }
  })).status, 200);

  const storedRows = app.archive.readQuotaWindows(nowMs);
  const stored5hLatest = storedRows.filter((r) => r.windowKind === '5h').at(-1);
  const stored7d = storedRows.find((r) => r.windowKind === '7d');
  assert.ok(stored5hLatest.pts.length <= 20);
  assert.ok(stored7d.pts.length <= 36);

  const pubCap = await (await request('/api/public/stats')).json();
  const s5h = pubCap.quotaWindows.series.find((s) => s.k === '5h');
  const s7d = pubCap.quotaWindows.series.find((s) => s.k === '7d');
  assert.equal(s5h.w.length, 24);
  assert.ok(s5h.w.at(-1).p.length <= 32);
  assert.equal(s5h.w.at(-1).p.at(-1), 44 * 20);
  assert.ok(s7d.w[0].p.length <= 64);
  assert.equal(s7d.w[0].p.at(-1), 44 * 20);

  // DELETE /api/devices/:id cleanup semantics
  const delFix = await fixture(t, { now: () => nowMs });
  const winShared = validWin({ pool: 'shared_pool', startSec: nowSec - 18000, resetSec: nowSec, pts: [[20, 300]], tokens: 500, cost: 0.5 });
  const winCurveOnly = validWin({ pool: 'curve_pool', startSec: nowSec - 18000, resetSec: nowSec, pts: [[20, 400]], tokens: 200, cost: 0.2 });
  const winEmptyPts = validWin({ pool: 'empty_pts_pool', startSec: nowSec - 18000, resetSec: nowSec, pts: [], tokens: 100, cost: 0.1 });
  assert.equal((await delFix.request('/api/ingest', users[0], {
    ...payload('dev-del-1', 100),
    quotaWindows: { version: 1, windows: [winShared, winCurveOnly, winEmptyPts] }
  })).status, 200);
  assert.equal((await delFix.request('/api/ingest', users[1], {
    ...payload('dev-keep-2', 100),
    quotaWindows: { version: 1, windows: [{ ...winShared, tokens: 300, cost: 0.3 }] }
  })).status, 200);

  assert.equal((await delFix.request('/api/devices/dev-del-1', users[0], null, 'DELETE')).status, 200);
  const afterDel = await (await delFix.request('/api/public/stats')).json();
  const sharedAfter = afterDel.quotaWindows.series.find((s) => s.pl === 'shared_pool');
  const curveAfter = afterDel.quotaWindows.series.find((s) => s.pl === 'curve_pool');
  const emptyAfter = afterDel.quotaWindows.series.find((s) => s.pl === 'empty_pts_pool');
  assert.deepEqual(sharedAfter.w[0].m, { 'user-b': [300, 0.3] });
  assert.equal(sharedAfter.w[0].t, 300);
  assert.ok(curveAfter, 'row with pts must remain intact even after last device deleted');
  assert.equal(curveAfter.w[0].u, 400);
  assert.equal(curveAfter.w[0].t, 0);
  assert.deepEqual(curveAfter.w[0].m, {});
  assert.equal(emptyAfter, undefined, 'row with empty devices AND empty pts must be deleted');
  assert.equal(delFix.app.archive.db.prepare("SELECT COUNT(*) AS n FROM quota_windows WHERE pool='empty_pts_pool'").get().n, 0);

  // 60-day throttled prune removes expired windows from SQLite once now advances > 60d
  nowMs += 61 * 86400 * 1000;
  const futureSec = Math.floor(nowMs / 1000);
  assert.equal((await delFix.request('/api/ingest', users[1], {
    ...payload('dev-keep-2', 200),
    quotaWindows: {
      version: 1,
      windows: [validWin({
        pool: 'fresh_pool',
        startSec: futureSec - 18000,
        resetSec: futureSec,
        observedAtSec: futureSec - 60,
        pts: [[10, 150]],
        tokens: 400,
        cost: 0.4
      })]
    }
  })).status, 200);
  const remainingPools = delFix.app.archive.db.prepare('SELECT pool FROM quota_windows ORDER BY pool').all().map((r) => r.pool);
  assert.deepEqual(remainingPools, ['fresh_pool']);

  // Schema v1 and v2 projection parity for quotaWindows
  const parityNow = Date.parse('2026-12-11T15:00:00Z');
  const paritySec = Math.floor(parityNow / 1000);
  const parityRec = {
    ...payload('parity-dev', 300),
    quotaWindows: {
      version: 1,
      accounts: { [agyKey]: { provider: 'antigravity', hint: 'p***1@g***', plan: 'Google AI Ultra' } },
      windows: [{
        provider: 'antigravity',
        accountKey: agyKey,
        pool: 'gemini',
        poolLabel: 'Gemini',
        kind: '5h',
        windowMin: 300,
        startSec: paritySec - 18000,
        resetSec: paritySec,
        plan: 'Google AI Ultra',
        source: 'oauth',
        observedAtSec: paritySec - 30,
        pts: [[15, 125], [191, 840]],
        tokens: 159_300,
        cost: 6.84,
        messages: 77
      }]
    }
  };
  const v1Fix = await fixture(t, { now: () => parityNow, publicStatsSchema: 1 });
  const v2Fix = await fixture(t, { now: () => parityNow, publicStatsSchema: 2 });
  assert.equal((await v1Fix.request('/api/ingest', users[0], parityRec)).status, 200);
  assert.equal((await v2Fix.request('/api/ingest', users[0], parityRec)).status, 200);
  const v1Pub = await (await v1Fix.request('/api/public/stats')).json();
  const v2Pub = await (await v2Fix.request('/api/public/stats')).json();
  assert.equal(v1Pub.schemaVersion, undefined);
  assert.equal(v2Pub.schemaVersion, 2);
  assert.deepEqual(v2Pub.quotaWindows, v1Pub.quotaWindows);
  assert.equal(v2Pub.quotaWindows.series.length, 1);
});

test('safe masked email public display: sanitization, priority ordering, legacy upgrade, and raw email rejection', async (t) => {
  // 1. Unit checks for sanitizeMaskedEmailHint & mergeMaskedEmailHint
  for (const [raw, expected] of [
    ['al***th@example.com', 'al***th@example.com'],
    ['AL***TH@EXAMPLE.COM ', 'al***th@example.com'],
    ['ab***e@example.com', 'ab***e@example.com'],
    ['ab***@example.com', 'ab***@example.com'],
    ['j***n@gmail.com', 'j***n@gmail.com'],
    ['a***@gmail.com', 'a***@gmail.com'],
    ['***@gmail.com', '***@gmail.com'],
    ['a***b@g***', 'a***b@g***'],
    ['a***@e***', 'a***@e***'],
    ['alice@gmail.com', ''],
    ['john.doe@example.com', ''],
    ['a*e@gmail.com', ''],
    ['ali***ce@gmail.com', ''],
    ['al***ice@gmail.com', ''],
    ['al***th@..com', ''],
    ['al***th@example.com extra', ''],
    ['al***th@' + 'a'.repeat(75) + '.com', ''],
    ['', ''],
    [null, '']
  ]) {
    assert.equal(sanitizeMaskedEmailHint(raw), expected, `sanitizeMaskedEmailHint(${JSON.stringify(raw)})`);
  }
  assert.equal(mergeMaskedEmailHint('al***th@example.com', 'a***h@e***'), 'al***th@example.com', 'upgrades legacy to full-domain');
  assert.equal(mergeMaskedEmailHint('a***h@e***', 'al***th@example.com'), 'al***th@example.com', 'never downgrades full-domain to legacy');
  assert.equal(mergeMaskedEmailHint('ab***e@gmail.com', 'a***e@gmail.com'), 'ab***e@gmail.com', 'upgrades 1-char prefix 5-char hint to 2-char prefix');
  assert.equal(mergeMaskedEmailHint('a***e@gmail.com', 'ab***e@gmail.com'), 'ab***e@gmail.com', 'never downgrades 2-char prefix 5-char hint to 1-char prefix');
  assert.equal(mergeMaskedEmailHint('jo***@gmail.com', 'j***n@gmail.com'), 'jo***@gmail.com', 'upgrades 1-char prefix 4-char hint to 2-char prefix');
  assert.equal(mergeMaskedEmailHint('j***n@gmail.com', 'jo***@gmail.com'), 'jo***@gmail.com', 'never downgrades 2-char prefix 4-char hint to 1-char prefix');
  assert.equal(mergeMaskedEmailHint('ab***@gmail.com', 'a***@gmail.com'), 'ab***@gmail.com', 'upgrades 1-char prefix 3-char hint to 2-char prefix');
  assert.equal(mergeMaskedEmailHint('a***@gmail.com', 'ab***@gmail.com'), 'ab***@gmail.com', 'never downgrades 2-char prefix 3-char hint to 1-char prefix');
  assert.equal(mergeMaskedEmailHint('ab***ef@gmail.com', 'ab***e@gmail.com'), 'ab***ef@gmail.com', 'prefers more total visible chars on tied prefix');
  assert.equal(mergeMaskedEmailHint('ab***e@gmail.com', 'ab***ef@gmail.com'), 'ab***ef@gmail.com', 'never downgrades total visible chars on tied prefix');
  assert.equal(mergeMaskedEmailHint('alice@example.com', 'al***th@example.com'), 'al***th@example.com', 'ignores raw email');
  assert.equal(mergeMaskedEmailHint('alice@example.com', 'bob@example.com'), '', 'strips raw emails from both sides');

  // 2. Direct public-data fallback defense even if privateMeta on disk held a raw email
  const directAccounts = buildPublicAccounts(
    ['agy_000000000001', 'agy_000000000002'],
    {},
    {
      agy_000000000001: { hint: 'raw.leak@example.com', firstSeen: '2026-12-01T00:00:00Z' },
      agy_000000000002: { hint: 'al***th@example.com', firstSeen: '2026-12-02T00:00:00Z' }
    }
  );
  assert.deepEqual(directAccounts, [
    { id: 'agy_000000000001', alias: 'AGY 账号 #1' },
    { id: 'agy_000000000002', alias: 'al***th@example.com' }
  ]);
  const directQw = buildPublicQuotaWindows(
    [{
      provider: 'codex',
      accountKey: 'codex_000000000001',
      pool: 'codex',
      poolLabel: 'Codex',
      windowKind: '5h',
      windowMin: 300,
      startSec: 1765440000,
      resetSec: 1765458000,
      maxUsedTenths: 200,
      lastObservedSec: 1765445000,
      source: 'codex_jsonl',
      pts: [[10, 200]],
      devices: {}
    }],
    {},
    { codex_000000000001: { hint: 'raw.codex@example.com' } }
  );
  assert.equal(directQw.accounts[0].alias, 'Codex 账号 #1');

  // 3. Full server ingest + public projection ordering, raw email rejection, legacy transition & anti-downgrade
  const nowMs = Date.parse('2026-12-11T15:00:00Z');
  const nowSec = Math.floor(nowMs / 1000);
  const cfgAgyZ = 'agy_ffffffffffff';
  const cfgAgyB = 'agy_bbbbbbbbbbbb';
  const cfgCodex = 'codex_cccccccccccc';
  const unconfAgyMasked = 'agy_000000000001';
  const unconfAgyRaw = 'agy_000000000002';
  const unconfAgyLegacy = 'agy_000000000003';
  const unconfCodexMasked = 'codex_000000000001';
  const unconfCodexRaw = 'codex_000000000002';

  const groupsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-mask-groups-'));
  t.after(() => fs.rmSync(groupsDir, { recursive: true, force: true }));
  const groupsFile = path.join(groupsDir, 'groups.json');
  fs.writeFileSync(groupsFile, JSON.stringify({
    accounts: {
      [cfgAgyZ]: { alias: '共享账号 Z' },
      [cfgAgyB]: { alias: '共享账号 B' },
      [cfgCodex]: { alias: '共享 Codex C' }
    },
    groups: []
  }));

  const { request, dir } = await fixture(t, { groupsFile, now: () => nowMs });
  const win5h = (provider, accountKey, pool = provider === 'codex' ? 'codex' : 'gemini') => ({
    provider,
    accountKey,
    pool,
    poolLabel: provider === 'codex' ? 'Codex' : 'Gemini',
    kind: '5h',
    windowMin: 300,
    startSec: nowSec - 18000,
    resetSec: nowSec,
    source: provider === 'codex' ? 'codex_jsonl' : 'oauth',
    observedAtSec: nowSec - 60,
    pts: [[30, 250]],
    tokens: 1000,
    cost: 0.1,
    messages: 2
  });
  const agyDay = (tokens) => ({
    tokens, cost: tokens / 1e6, messages: 1, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 100,
    perModel: { 'gemini-4': { tokens, cost: tokens / 1e6 } }
  });

  // Ingest unconfigured accounts first so their firstSeen/id are strictly earlier/smaller than configured accounts
  assert.equal((await request('/api/ingest', users[0], {
    ...payload('mask-dev-1', 5000),
    agyAccounts: {
      version: 1,
      accounts: {
        [unconfAgyMasked]: { hint: 'al***th@example.com', lastSeen: '2026-12-10T01:00:00Z' },
        [unconfAgyRaw]: { hint: 'alice.leak@gmail.com', lastSeen: '2026-12-10T02:00:00Z' },
        [unconfAgyLegacy]: { hint: 'c***7@e***', lastSeen: '2026-12-10T03:00:00Z' },
        [cfgAgyB]: { hint: 'bo***02@example.com', lastSeen: '2026-12-10T04:00:00Z' },
        [cfgAgyZ]: { hint: 'za***99@example.com', lastSeen: '2026-12-10T05:00:00Z' }
      },
      daily: [{
        date: '2026-12-10',
        accounts: {
          [unconfAgyMasked]: agyDay(1000),
          [unconfAgyRaw]: agyDay(1000),
          [unconfAgyLegacy]: agyDay(1000),
          [cfgAgyB]: agyDay(1000),
          [cfgAgyZ]: agyDay(1000)
        }
      }]
    },
    quotaWindows: {
      version: 1,
      accounts: {
        [unconfAgyMasked]: { provider: 'antigravity', hint: 'al***th@example.com' },
        [unconfAgyRaw]: { provider: 'antigravity', hint: 'alice.leak@gmail.com' },
        [unconfAgyLegacy]: { provider: 'antigravity', hint: 'c***7@e***' },
        [unconfCodexMasked]: { provider: 'codex', hint: 'j***n@example.com', plan: 'Pro' },
        [unconfCodexRaw]: { provider: 'codex', hint: 'bob.leak@example.com', plan: 'Plus' },
        [cfgAgyB]: { provider: 'antigravity', hint: 'bo***02@example.com' },
        [cfgAgyZ]: { provider: 'antigravity', hint: 'za***99@example.com' },
        [cfgCodex]: { provider: 'codex', hint: 'ch***03@example.com', plan: 'Pro' }
      },
      windows: [
        win5h('antigravity', unconfAgyMasked),
        win5h('antigravity', unconfAgyRaw),
        win5h('antigravity', unconfAgyLegacy),
        win5h('codex', unconfCodexMasked),
        win5h('codex', unconfCodexRaw),
        win5h('antigravity', cfgAgyB),
        win5h('antigravity', cfgAgyZ),
        win5h('codex', cfgCodex)
      ]
    }
  })).status, 200);

  // Raw unmasked emails must NEVER be stored even in private metadata on disk!
  const privMeta = JSON.parse(fs.readFileSync(path.join(dir, 'agy-accounts-private.json'), 'utf8'));
  assert.equal(privMeta[unconfAgyRaw].hint, '');
  assert.equal(privMeta[unconfCodexRaw].hint, '');
  assert.equal(privMeta[unconfAgyMasked].hint, 'al***th@example.com');
  assert.equal(privMeta[unconfAgyLegacy].hint, 'c***7@e***');

  const stats = await (await request('/api/public/stats')).json();
  const rawStats = JSON.stringify(stats);
  for (const forbidden of ['alice.leak@gmail.com', 'bob.leak@example.com', '"hint"', 'bo***02@example.com', 'za***99@example.com', 'ch***03@example.com']) {
    assert.equal(rawStats.includes(forbidden), false, `must not appear in public stats: ${forbidden}`);
  }

  // Deterministic ordering in stats.accounts: configured accounts FIRST (in groups.json order: Z then B), then unconfigured
  assert.deepEqual(stats.accounts, [
    { id: cfgAgyZ, alias: '共享账号 Z' },
    { id: cfgAgyB, alias: '共享账号 B' },
    { id: unconfAgyMasked, alias: 'al***th@example.com' },
    { id: unconfAgyRaw, alias: 'AGY 账号 #1' },
    { id: unconfAgyLegacy, alias: 'c***7@e***' }
  ]);

  // Deterministic ordering in stats.quotaWindows.accounts: configured FIRST (Z, B, Codex C), then unconfigured
  assert.deepEqual(
    stats.quotaWindows.accounts.map((a) => [a.id, a.alias]),
    [
      [cfgAgyZ, '共享账号 Z'],
      [cfgAgyB, '共享账号 B'],
      [cfgCodex, '共享 Codex C'],
      [unconfAgyMasked, 'al***th@example.com'],
      [unconfAgyRaw, 'AGY 账号 #1'],
      [unconfAgyLegacy, 'c***7@e***'],
      [unconfCodexMasked, 'j***n@example.com'],
      [unconfCodexRaw, 'Codex 账号 #1']
    ]
  );

  // Upgraded client uploads full-domain hint for unconfAgyLegacy -> upgrades immediately
  assert.equal((await request('/api/ingest', users[0], {
    ...payload('mask-dev-1', 5000),
    agyAccounts: {
      version: 1,
      accounts: { [unconfAgyLegacy]: { hint: 'ch***07@example.com', lastSeen: '2026-12-10T06:00:00Z' } },
      daily: []
    }
  })).status, 200);
  const afterUpgrade = await (await request('/api/public/stats')).json();
  assert.equal(afterUpgrade.accounts.find((a) => a.id === unconfAgyLegacy).alias, 'ch***07@example.com');
  assert.equal(afterUpgrade.quotaWindows.accounts.find((a) => a.id === unconfAgyLegacy).alias, 'ch***07@example.com');

  // Stale un-upgraded client sends legacy hint -> MUST NOT downgrade full-domain hint!
  assert.equal((await request('/api/ingest', users[1], {
    ...payload('mask-dev-old', 100),
    agyAccounts: {
      version: 1,
      accounts: { [unconfAgyLegacy]: { hint: 'c***7@e***', lastSeen: '2026-12-10T07:00:00Z' } },
      daily: []
    }
  })).status, 200);
  const afterStale = await (await request('/api/public/stats')).json();
  assert.equal(afterStale.accounts.find((a) => a.id === unconfAgyLegacy).alias, 'ch***07@example.com');
  assert.equal(afterStale.quotaWindows.accounts.find((a) => a.id === unconfAgyLegacy).alias, 'ch***07@example.com');

  // Upgraded client uploads 2-char prefix hint (jo***@example.com) for unconfCodexMasked (was j***n@example.com) -> upgrades and resists downgrade!
  assert.equal((await request('/api/ingest', users[0], {
    ...payload('mask-dev-1', 5000),
    quotaWindows: {
      version: 1,
      accounts: { [unconfCodexMasked]: { provider: 'codex', hint: 'jo***@example.com', plan: 'Pro' } },
      windows: [win5h('codex', unconfCodexMasked)]
    }
  })).status, 200);
  const afterShortUpgrade = await (await request('/api/public/stats')).json();
  assert.equal(afterShortUpgrade.quotaWindows.accounts.find((a) => a.id === unconfCodexMasked).alias, 'jo***@example.com');

  assert.equal((await request('/api/ingest', users[1], {
    ...payload('mask-dev-old', 100),
    quotaWindows: {
      version: 1,
      accounts: { [unconfCodexMasked]: { provider: 'codex', hint: 'j***n@example.com', plan: 'Pro' } },
      windows: [win5h('codex', unconfCodexMasked)]
    }
  })).status, 200);
  const afterShortStale = await (await request('/api/public/stats')).json();
  assert.equal(afterShortStale.quotaWindows.accounts.find((a) => a.id === unconfCodexMasked).alias, 'jo***@example.com');
});

test('exact client version tracking persists, validates headers, exposes v1/v2 public stats, avoids steady writes, and cleans up on DELETE', async (t) => {
  let now = Date.parse('2026-12-14T06:00:00Z');
  const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-ver-track-rel-'));
  t.after(() => fs.rmSync(releaseDir, { recursive: true, force: true }));

  const filesV1 = {
    'run.cjs': "'use strict';\nmodule.exports = { ver: 'v1' };\n",
    'agy-accounts.cjs': "'use strict';\nmodule.exports = { agy: 'v1' };\n"
  };
  const { version: v1 } = writeClientReleaseFixture(releaseDir, filesV1);
  const vOld = '0123456789abcdef';
  const vMid = 'fedcba9876543210';

  const { app, request, dir } = await fixture(t, { clientReleaseDir: releaseDir, now: () => now, publicStatsSchema: 1 });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  const versionsPath = path.join(dir, 'client-versions.json');

  const postWithHeaders = (route, user, body, extraHeaders = {}) => fetch(baseUrl + route, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user.token}`,
      'content-type': 'application/json',
      'x-token-monitor-upload': '1',
      'x-token-usage-agy-delta': '1',
      'x-token-monitor-response': 'minimal',
      ...extraHeaders
    },
    body: JSON.stringify(body)
  });

  // 1. Device A (latest) reports v1 on /api/ingest
  const pLatest = { ...payload('dev-latest', 100), updatedAt: new Date(now).toISOString(), displayName: 'Latest PC' };
  const rLatest = await postWithHeaders('/api/ingest', users[0], pLatest, { 'x-token-usage-client-version': v1 });
  assert.equal(rLatest.status, 200);
  const revLatest = (await rLatest.json()).upload.revision;

  // client-versions.json persisted atomically with mode 0600
  assert.equal(fs.statSync(versionsPath).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(fs.readFileSync(versionsPath, 'utf8')), { 'user-a:dev-latest': v1 });

  // Steady-state delta and heartbeat with UNCHANGED version -> 0 disk writes!
  const past = new Date(Date.now() - 60_000);
  fs.utimesSync(versionsPath, past, past);
  const mtimeBefore = fs.statSync(versionsPath).mtimeMs;

  const pLatestNext = structuredClone(pLatest);
  pLatestNext.today.totalTokens = 150;
  pLatestNext.month.totalTokens = 150;
  pLatestNext.allTime.totalTokens = 150;
  const rLatestDelta = await postWithHeaders('/api/ingest/delta', users[0], {
    deviceId: 'dev-latest',
    baseRevision: revLatest,
    patch: statsPatch(pLatest, pLatestNext)
  }, { 'x-token-usage-client-version': v1 });
  assert.equal(rLatestDelta.status, 200);
  const revLatest2 = (await rLatestDelta.json()).upload.revision;
  assert.equal(fs.statSync(versionsPath).mtimeMs, mtimeBefore, 'unchanged version on delta must not rewrite client-versions.json');

  const rLatestHb = await postWithHeaders('/api/ingest/heartbeat', users[0], {
    deviceId: 'dev-latest',
    baseRevision: revLatest2
  }, { 'x-token-usage-client-version': v1 });
  assert.equal(rLatestHb.status, 200);
  assert.equal(fs.statSync(versionsPath).mtimeMs, mtimeBefore, 'unchanged version on heartbeat must not rewrite client-versions.json');

  // 2. Device B (outdated) reports vOld on /api/ingest, updates to vMid on /api/ingest/delta, then to v1 on /api/ingest/heartbeat
  const pOut = { ...payload('dev-outdated', 200), updatedAt: new Date(now).toISOString(), displayName: 'Outdated PC' };
  const rOut = await postWithHeaders('/api/ingest', users[0], pOut, { 'x-token-usage-client-version': vOld });
  assert.equal(rOut.status, 200);
  const revOut1 = (await rOut.json()).upload.revision;

  let statsV1 = await (await request('/api/public/stats')).json();
  assert.equal(statsV1.latestClientVersion, v1);
  assert.equal(statsV1.users[0].devices.find((d) => d.name === 'Latest PC').clientVersion, v1);
  assert.equal(statsV1.users[0].devices.find((d) => d.name === 'Outdated PC').clientVersion, vOld);

  const pOut2 = structuredClone(pOut);
  pOut2.today.totalTokens = 250;
  const rOutDelta = await postWithHeaders('/api/ingest/delta', users[0], {
    deviceId: 'dev-outdated',
    baseRevision: revOut1,
    patch: statsPatch(pOut, pOut2)
  }, { 'x-token-usage-client-version': vMid });
  assert.equal(rOutDelta.status, 200);
  const revOut2 = (await rOutDelta.json()).upload.revision;
  statsV1 = await (await request('/api/public/stats')).json();
  assert.equal(statsV1.users[0].devices.find((d) => d.name === 'Outdated PC').clientVersion, vMid);

  const rOutHb = await postWithHeaders('/api/ingest/heartbeat', users[0], {
    deviceId: 'dev-outdated',
    baseRevision: revOut2
  }, { 'x-token-usage-client-version': v1 });
  assert.equal(rOutHb.status, 200);
  statsV1 = await (await request('/api/public/stats')).json();
  assert.equal(statsV1.users[0].devices.find((d) => d.name === 'Outdated PC').clientVersion, v1);

  // 3. Device C (legacy, no version header) and User B device (different user with same deviceId)
  assert.equal((await request('/api/ingest', users[0], { ...payload('dev-legacy', 50), displayName: 'Legacy PC' })).status, 200);
  assert.equal((await postWithHeaders('/api/ingest', users[1], { ...payload('dev-latest', 300), displayName: 'UserB PC' }, {
    'x-token-usage-client-version': vOld
  })).status, 200);

  // 4. Malformed header values are ignored without overwriting existing valid versions or assigning legacy devices
  for (const badHeader of [
    v1.toUpperCase(),
    'short123',
    'zzzzzzzzzzzzzzzz',
    'a'.repeat(65),
    '../etc/passwd',
    '01234567 89abcdef'
  ]) {
    assert.equal((await postWithHeaders('/api/ingest', users[0], { ...payload('dev-legacy', 50), displayName: 'Legacy PC' }, {
      'x-token-usage-client-version': badHeader
    })).status, 200);
    assert.equal((await postWithHeaders('/api/ingest', users[0], pLatest, {
      'x-token-usage-client-version': badHeader
    })).status, 200);
  }
  statsV1 = await (await request('/api/public/stats')).json();
  const legacyDev = statsV1.users[0].devices.find((d) => d.name === 'Legacy PC');
  assert.equal(Object.hasOwn(legacyDev, 'clientVersion'), false, 'legacy device must omit clientVersion');
  assert.equal(statsV1.users[0].devices.find((d) => d.name === 'Latest PC').clientVersion, v1);
  assert.equal(statsV1.users[1].devices.find((d) => d.name === 'UserB PC').clientVersion, vOld);

  // 5. Schema v2 parity: latestClientVersion + per-device clientVersion present, legacy omits clientVersion
  const v2Fix = await fixture(t, { clientReleaseDir: releaseDir, now: () => now, publicStatsSchema: 2 });
  const v2Base = `http://127.0.0.1:${v2Fix.app.server.address().port}`;
  assert.equal((await fetch(v2Base + '/api/ingest', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json', 'x-token-usage-client-version': v1 },
    body: JSON.stringify({ ...payload('v2-dev', 100), displayName: 'V2 Latest' })
  })).status, 200);
  assert.equal((await fetch(v2Base + '/api/ingest', {
    method: 'POST',
    headers: { Authorization: `Bearer ${users[0].token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload('v2-legacy', 100), displayName: 'V2 Legacy' })
  })).status, 200);
  const statsV2 = await (await v2Fix.request('/api/public/stats')).json();
  assert.equal(statsV2.schemaVersion, 2);
  assert.equal(statsV2.latestClientVersion, v1);
  assert.equal(statsV2.users[0].devices.find((d) => d.name === 'V2 Latest').clientVersion, v1);
  assert.equal(Object.hasOwn(statsV2.users[0].devices.find((d) => d.name === 'V2 Legacy'), 'clientVersion'), false);

  // 6. Hot-reload of client-release invalidates publicCache and updates latestClientVersion + ETag
  const beforeHotRes = await request('/api/public/stats');
  const beforeHotEtag = beforeHotRes.headers.get('etag');
  await beforeHotRes.arrayBuffer();
  const filesV2 = {
    'run.cjs': "'use strict';\nmodule.exports = { ver: 'v2' };\n",
    'agy-accounts.cjs': "'use strict';\nmodule.exports = { agy: 'v2' };\n"
  };
  const { version: v2 } = writeClientReleaseFixture(releaseDir, filesV2);
  assert.notEqual(v2, v1);
  now += 6000;
  const afterHotRes = await request('/api/public/stats');
  assert.notEqual(afterHotRes.headers.get('etag'), beforeHotEtag);
  const afterHot = await afterHotRes.json();
  assert.equal(afterHot.latestClientVersion, v2);

  // 7. Persistence across restart
  const restoredDir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-ver-restore-'));
  t.after(() => fs.rmSync(restoredDir, { recursive: true, force: true }));
  for (const fname of ['user-a.json', 'user-b.json', 'device-names.json', 'client-versions.json']) {
    fs.copyFileSync(path.join(dir, fname), path.join(restoredDir, fname));
  }
  app.archive.db.prepare('VACUUM INTO ?').run(path.join(restoredDir, 'history.sqlite'));
  const restored = await createApp({ users, dataDir: restoredDir, clientReleaseDir: releaseDir, now: () => now });
  try {
    const restoredStats = restored.publicSnapshot();
    assert.equal(restoredStats.latestClientVersion, v2);
    assert.equal(restoredStats.users[0].devices.find((d) => d.name === 'Latest PC').clientVersion, v1);
    assert.equal(restoredStats.users[1].devices.find((d) => d.name === 'UserB PC').clientVersion, vOld);
    assert.equal(Object.hasOwn(restoredStats.users[0].devices.find((d) => d.name === 'Legacy PC'), 'clientVersion'), false);
  } finally {
    await restored.stop();
  }

  // 8. DELETE /api/devices/:id removes only that user's device entry from client-versions.json
  assert.equal((await request('/api/devices/dev-latest', users[0], null, 'DELETE')).status, 200);
  const persistedAfterDel = JSON.parse(fs.readFileSync(versionsPath, 'utf8'));
  assert.equal(Object.hasOwn(persistedAfterDel, 'user-a:dev-latest'), false);
  assert.equal(persistedAfterDel['user-a:dev-outdated'], v1);
  assert.equal(persistedAfterDel['user-b:dev-latest'], vOld);

  // 9. Missing client-release omits top-level latestClientVersion cleanly
  const noRelFix = await fixture(t);
  const noRelStats = await (await noRelFix.request('/api/public/stats')).json();
  assert.equal(Object.hasOwn(noRelStats, 'latestClientVersion'), false);
});
