#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

let cachedHelpers = null;
function getHelpers() {
  if (!cachedHelpers) {
    const { mergeAccountRows } = require('../src/archive');
    const { sanitizeMaskedEmailHint } = require('../src/public-data');
    cachedHelpers = { mergeAccountRows, sanitizeMaskedEmailHint };
  }
  return cachedHelpers;
}

function getDatabaseSync() {
  return require('node:sqlite').DatabaseSync;
}

const USER_ID_RE = /^[a-z0-9-]{1,40}$/;
const AGY_ACCOUNT_RE = /^agy_[0-9a-f]{12}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');

const VALUE_FLAGS = new Set(['--user', '--device', '--account', '--from', '--to', '--data-dir', '--backup-dir']);
const BOOL_FLAGS = new Set(['--help', '-h', '--list', '--apply', '--json', '--no-backup']);

function usageText() {
  return [
    'Usage:',
    '  node deploy/backfill-unattributed.js --list [--user <userId>] [--device <deviceId>] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--data-dir <dir>] [--json]',
    '  node deploy/backfill-unattributed.js --user <userId> --device <deviceId> --account <agy_...> --from YYYY-MM-DD --to YYYY-MM-DD [--apply] [--data-dir <dir>] [--no-backup] [--json]',
    '',
    'Safely backfill confirmed single-account pre-tracking `unattributed` Antigravity daily history',
    'into an `agy_<12hex>` account in data/history.sqlite (dry-run by default; zero writes unless --apply).',
    '',
    'Options:',
    '  --list                 Inspect existing unattributed (user, device, date) daily rows (read-only)',
    '  --user <userId>        Lowercase user ID (validated against config/users.json if present)',
    '  --device <deviceId>    Exact device ID in account_history (use --list to inspect)',
    '  --account <agy_...>    Target Antigravity account key matching /^agy_[0-9a-f]{12}$/',
    '  --from <YYYY-MM-DD>    Start date (inclusive)',
    '  --to <YYYY-MM-DD>      End date (inclusive, must be >= --from)',
    '  --apply                Commit changes in a single atomic SQLite transaction (default: dry-run)',
    '  --data-dir <dir>       Override data directory containing history.sqlite (default: ../data)',
    '  --backup-dir <dir>     Override backup directory (default: <root>/backups)',
    '  --no-backup            Skip pre-backfill SQLite backup when running with --apply',
    '  --json                 Emit machine-readable JSON to stdout',
    '  -h, --help             Show this help message',
    ''
  ].join('\n');
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidDeviceId(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 128
    && value.trim() === value
    && !/[\x00-\x1f\x7f]/.test(value);
}

function parseArgs(argv) {
  const opts = {
    help: false,
    list: false,
    apply: false,
    json: false,
    noBackup: false,
    user: null,
    device: null,
    account: null,
    from: null,
    to: null,
    dataDir: DEFAULT_DATA_DIR,
    backupDir: null
  };

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === '--') {
      if (i + 1 < argv.length) throw new Error(`Unexpected positional argument: ${argv[i + 1]}`);
      break;
    }

    let flag = raw;
    let inlineVal = null;
    if (raw.startsWith('--') && raw.includes('=')) {
      const eq = raw.indexOf('=');
      flag = raw.slice(0, eq);
      inlineVal = raw.slice(eq + 1);
    }

    if (BOOL_FLAGS.has(flag)) {
      if (inlineVal !== null) throw new Error(`Flag ${flag} does not accept a value`);
      if (flag === '--help' || flag === '-h') opts.help = true;
      else if (flag === '--list') opts.list = true;
      else if (flag === '--apply') opts.apply = true;
      else if (flag === '--json') opts.json = true;
      else if (flag === '--no-backup') opts.noBackup = true;
      continue;
    }

    if (VALUE_FLAGS.has(flag)) {
      let value = inlineVal;
      if (value === null) {
        if (i + 1 >= argv.length) throw new Error(`Missing value for ${flag}`);
        const next = argv[i + 1];
        if (VALUE_FLAGS.has(next) || BOOL_FLAGS.has(next)) {
          throw new Error(`Missing value for ${flag}`);
        }
        value = next;
        i += 1;
      }
      if (flag === '--user') opts.user = value;
      else if (flag === '--device') opts.device = value;
      else if (flag === '--account') opts.account = value;
      else if (flag === '--from') opts.from = value;
      else if (flag === '--to') opts.to = value;
      else if (flag === '--data-dir') opts.dataDir = value;
      else if (flag === '--backup-dir') opts.backupDir = value;
      continue;
    }

    if (raw.startsWith('-')) {
      throw new Error(`Unknown option: ${raw}`);
    }
    throw new Error(`Unexpected positional argument: ${raw}`);
  }

  if (opts.help) return opts;

  if (!opts.dataDir || !String(opts.dataDir).trim()) {
    throw new Error('Invalid --data-dir: must be a non-empty path');
  }
  opts.dataDir = path.resolve(opts.dataDir);
  if (opts.backupDir !== null) {
    if (!String(opts.backupDir).trim()) throw new Error('Invalid --backup-dir: must be a non-empty path');
    opts.backupDir = path.resolve(opts.backupDir);
  }

  if (opts.list) {
    if (opts.apply) throw new Error('Cannot combine --list with --apply');
    if (opts.noBackup) throw new Error('Cannot combine --list with --no-backup');
    if (opts.account !== null) throw new Error('Cannot combine --list with --account');
    if (opts.user !== null && !USER_ID_RE.test(opts.user)) {
      throw new Error(`Invalid --user "${opts.user}": must match /^[a-z0-9-]{1,40}$/`);
    }
    if (opts.device !== null && !isValidDeviceId(opts.device)) {
      throw new Error('Invalid --device: must be a non-empty trimmed string without control characters');
    }
    if (opts.from !== null && !isValidIsoDate(opts.from)) {
      throw new Error(`Invalid --from "${opts.from}": expected valid YYYY-MM-DD date`);
    }
    if (opts.to !== null && !isValidIsoDate(opts.to)) {
      throw new Error(`Invalid --to "${opts.to}": expected valid YYYY-MM-DD date`);
    }
    if (opts.from !== null && opts.to !== null && opts.from > opts.to) {
      throw new Error(`Invalid date range: --from (${opts.from}) must be <= --to (${opts.to})`);
    }
    return opts;
  }

  if (!opts.user) {
    throw new Error('Missing required option --user <userId> (use --list to inspect unattributed rows)');
  }
  if (!USER_ID_RE.test(opts.user)) {
    throw new Error(`Invalid --user "${opts.user}": must be lowercase letters, digits, or hyphens (/^[a-z0-9-]{1,40}$/)`);
  }
  if (!opts.device) {
    throw new Error('Missing required option --device <deviceId> (use --list to inspect device IDs)');
  }
  if (!isValidDeviceId(opts.device)) {
    throw new Error('Invalid --device: must be a non-empty trimmed string without control characters');
  }
  if (!opts.account) {
    throw new Error('Missing required option --account <agy_...>');
  }
  if (!AGY_ACCOUNT_RE.test(opts.account)) {
    throw new Error(`Invalid --account "${opts.account}": must match /^agy_[0-9a-f]{12}$/ (Antigravity accounts only)`);
  }
  if (!opts.from) {
    throw new Error('Missing required option --from YYYY-MM-DD');
  }
  if (!isValidIsoDate(opts.from)) {
    throw new Error(`Invalid --from "${opts.from}": expected valid YYYY-MM-DD date`);
  }
  if (!opts.to) {
    throw new Error('Missing required option --to YYYY-MM-DD');
  }
  if (!isValidIsoDate(opts.to)) {
    throw new Error(`Invalid --to "${opts.to}": expected valid YYYY-MM-DD date`);
  }
  if (opts.from > opts.to) {
    throw new Error(`Invalid date range: --from (${opts.from}) must be <= --to (${opts.to})`);
  }

  return opts;
}

function resolvePaths(dataDir, backupDirArg) {
  const resolvedDataDir = path.resolve(dataDir);
  const rootDir = path.basename(resolvedDataDir) === 'data' ? path.dirname(resolvedDataDir) : resolvedDataDir;
  return {
    dataDir: resolvedDataDir,
    rootDir,
    dbPath: path.join(resolvedDataDir, 'history.sqlite'),
    backupsDir: backupDirArg ? path.resolve(backupDirArg) : path.join(rootDir, 'backups'),
    usersConfigPath: path.join(rootDir, 'config', 'users.json'),
    privateAccountsPath: path.join(resolvedDataDir, 'agy-accounts-private.json'),
    deviceNamesPath: path.join(resolvedDataDir, 'device-names.json')
  };
}

function readJsonOptional(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadUsersConfig(usersConfigPath) {
  if (!fs.existsSync(usersConfigPath)) return null;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(usersConfigPath, 'utf8'));
  } catch (error) {
    throw new Error(`Failed to parse ${usersConfigPath}: ${error.message}`);
  }
  if (!parsed || !Array.isArray(parsed.users)) return null;
  const ids = new Set();
  const byId = new Map();
  for (const user of parsed.users) {
    if (user && typeof user.id === 'string' && user.id) {
      ids.add(user.id);
      byId.set(user.id, user);
    }
  }
  return { ids, byId };
}

function loadPrivateAccountHints(privateAccountsPath) {
  const { sanitizeMaskedEmailHint } = getHelpers();
  const raw = readJsonOptional(privateAccountsPath);
  const out = new Map();
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, meta] of Object.entries(raw)) {
    if (!AGY_ACCOUNT_RE.test(key) || !meta || typeof meta !== 'object') continue;
    const hint = sanitizeMaskedEmailHint(meta.hint || '');
    const plan = typeof meta.plan === 'string' ? meta.plan.trim() : '';
    out.set(key, { hint, plan });
  }
  return out;
}

function loadDeviceNameLookup(deviceNamesPath, usersConfig) {
  const uploaded = readJsonOptional(deviceNamesPath);
  return (userId, deviceId) => {
    const configured = usersConfig?.byId?.get(userId)?.devices?.[deviceId];
    if (typeof configured === 'string' && configured.trim()) return configured.trim();
    const fromData = uploaded && typeof uploaded === 'object' ? uploaded[`${userId}\u0000${deviceId}`] : '';
    if (typeof fromData === 'string' && fromData.trim()) return fromData.trim();
    return '';
  };
}

function ensureDatabaseExists(dbPath) {
  if (!fs.existsSync(dbPath)) {
    throw new Error(`SQLite database not found: ${dbPath}`);
  }
  const st = fs.statSync(dbPath);
  if (!st.isFile()) {
    throw new Error(`SQLite path is not a regular file: ${dbPath}`);
  }
}

function openReadOnlyDb(dbPath) {
  const DatabaseSync = getDatabaseSync();
  const db = new DatabaseSync(dbPath, { readOnly: true });
  db.exec('PRAGMA busy_timeout=5000; PRAGMA query_only=ON;');
  assertAccountHistoryTable(db, dbPath);
  return db;
}

function openReadWriteDb(dbPath) {
  const DatabaseSync = getDatabaseSync();
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout=5000;');
  assertAccountHistoryTable(db, dbPath);
  return db;
}

function assertAccountHistoryTable(db, dbPath) {
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='account_history'").get();
  if (!table) {
    throw new Error(`Table account_history not found in ${dbPath}`);
  }
}

function parseAccountPayload(payload, context) {
  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch (error) {
    throw new Error(`Corrupted JSON payload for ${context}: ${error.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON payload object for ${context}`);
  }
  return parsed;
}

function formatNumber(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('en-US');
}

function formatCost(cost) {
  const num = Number(cost) || 0;
  return `$${num.toFixed(4)}`;
}

function formatTimestampLocal(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join('') + '-' + [
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join('');
}

function createBackup(db, backupsDir, now = new Date()) {
  fs.mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(backupsDir, 0o700);
  const stamp = formatTimestampLocal(now);
  let backupPath = path.join(backupsDir, `history-before-backfill-${stamp}.sqlite`);
  if (fs.existsSync(backupPath)) {
    backupPath = path.join(backupsDir, `history-before-backfill-${stamp}-${crypto.randomBytes(2).toString('hex')}.sqlite`);
  }
  const tmpPath = path.join(backupsDir, `.history-before-backfill-${stamp}-${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    db.prepare('VACUUM INTO ?').run(tmpPath);
    fs.chmodSync(tmpPath, 0o600);
    fs.renameSync(tmpPath, backupPath);
    return backupPath;
  } catch (error) {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw new Error(`Failed to create SQLite backup at ${backupPath}: ${error.message}`);
  }
}

function runList(opts, paths) {
  ensureDatabaseExists(paths.dbPath);
  const usersConfig = loadUsersConfig(paths.usersConfigPath);
  const privateHints = loadPrivateAccountHints(paths.privateAccountsPath);
  const deviceNameOf = loadDeviceNameLookup(paths.deviceNamesPath, usersConfig);

  const db = openReadOnlyDb(paths.dbPath);
  try {
    const clauses = ["account_key = 'unattributed'", "kind = 'daily'"];
    const params = [];
    if (opts.user !== null) {
      clauses.push('user_id = ?');
      params.push(opts.user);
    }
    if (opts.device !== null) {
      clauses.push('device_id = ?');
      params.push(opts.device);
    }
    if (opts.from !== null) {
      clauses.push('bucket >= ?');
      params.push(opts.from);
    }
    if (opts.to !== null) {
      clauses.push('bucket <= ?');
      params.push(opts.to);
    }

    const rows = db.prepare(`
      SELECT user_id, device_id, bucket, payload
      FROM account_history
      WHERE ${clauses.join(' AND ')}
      ORDER BY user_id ASC, device_id ASC, bucket ASC
    `).all(...params);

    const stmtDayAgy = db.prepare(`
      SELECT account_key
      FROM account_history
      WHERE user_id = ? AND device_id = ? AND kind = 'daily' AND bucket = ? AND account_key LIKE 'agy_%'
      ORDER BY account_key ASC
    `);
    const stmtDevAgy = db.prepare(`
      SELECT DISTINCT account_key
      FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key LIKE 'agy_%'
      ORDER BY account_key ASC
    `);

    const groupMap = new Map();
    let totalTokens = 0;
    let totalCost = 0;

    for (const r of rows) {
      const parsed = parseAccountPayload(r.payload, `${r.user_id}/${r.device_id}/unattributed/${r.bucket}`);
      const tokens = Number(parsed.tokens) || 0;
      const cost = Number(parsed.cost) || 0;
      const messages = Number(parsed.messages) || 0;
      const key = `${r.user_id}\u0000${r.device_id}`;

      let group = groupMap.get(key);
      if (!group) {
        const knownAgyAccounts = stmtDevAgy.all(r.user_id, r.device_id)
          .map((x) => x.account_key)
          .filter((k) => AGY_ACCOUNT_RE.test(k));
        group = {
          userId: r.user_id,
          deviceId: r.device_id,
          deviceName: deviceNameOf(r.user_id, r.device_id),
          days: 0,
          firstDate: r.bucket,
          lastDate: r.bucket,
          tokens: 0,
          cost: 0,
          knownAgyAccounts: knownAgyAccounts.map((id) => ({
            id,
            hint: privateHints.get(id)?.hint || ''
          })),
          rows: []
        };
        groupMap.set(key, group);
      }

      const existingAgyAccounts = stmtDayAgy.all(r.user_id, r.device_id, r.bucket)
        .map((x) => x.account_key)
        .filter((k) => AGY_ACCOUNT_RE.test(k));

      group.days += 1;
      group.lastDate = r.bucket;
      group.tokens += tokens;
      group.cost += cost;
      group.rows.push({
        date: r.bucket,
        tokens,
        cost,
        messages,
        existingAgyAccounts
      });

      totalTokens += tokens;
      totalCost += cost;
    }

    const result = {
      mode: 'list',
      dbPath: paths.dbPath,
      filters: {
        user: opts.user,
        device: opts.device,
        from: opts.from,
        to: opts.to
      },
      totalRows: rows.length,
      totalTokens,
      totalCost,
      groups: [...groupMap.values()]
    };

    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      printListHuman(result);
    }
    return result;
  } finally {
    db.close();
  }
}

function printListHuman(result) {
  console.log(`Database: ${result.dbPath}`);
  if (result.totalRows === 0) {
    console.log('No unattributed daily rows found.');
    return;
  }
  console.log(`Found ${result.totalRows} unattributed daily row(s) across ${result.groups.length} (user, device) pair(s):`);
  for (const g of result.groups) {
    const nameTag = g.deviceName ? ` (${g.deviceName})` : '';
    const agyText = g.knownAgyAccounts.length > 0
      ? g.knownAgyAccounts.map((a) => (a.hint ? `${a.id} (${a.hint})` : a.id)).join(', ')
      : 'none';
    console.log('');
    console.log(`- user=${g.userId}  device=${g.deviceId}${nameTag}`);
    console.log(`  range=${g.firstDate}..${g.lastDate} (${g.days} day(s))  tokens=${formatNumber(g.tokens)}  cost=${formatCost(g.cost)}`);
    console.log(`  known agy accounts on device: ${agyText}`);
    for (const row of g.rows) {
      const boundary = row.existingAgyAccounts.length > 0
        ? `  [boundary: already has ${row.existingAgyAccounts.join(', ')}]`
        : '';
      console.log(`    ${row.date}  tokens=${formatNumber(row.tokens)}  cost=${formatCost(row.cost)}  messages=${formatNumber(row.messages)}${boundary}`);
    }
  }
  console.log('');
  console.log(`Total unattributed: ${formatNumber(result.totalTokens)} tokens, ${formatCost(result.totalCost)}`);
}

function inspectPlan(db, opts, paths, usersConfig, privateHints) {
  const { mergeAccountRows } = getHelpers();
  const warnings = [];
  if (usersConfig) {
    if (!usersConfig.ids.has(opts.user)) {
      const known = [...usersConfig.ids].sort().join(', ') || 'none';
      throw new Error(`Unknown --user "${opts.user}": not found in ${paths.usersConfigPath} (configured users: ${known})`);
    }
  } else {
    const userExists = db.prepare('SELECT 1 FROM account_history WHERE user_id = ? LIMIT 1').get(opts.user);
    if (!userExists) {
      warnings.push(`User "${opts.user}" has no existing rows in account_history (config/users.json not found). Use --list to inspect.`);
    }
  }

  const deviceExists = db.prepare('SELECT 1 FROM account_history WHERE user_id = ? AND device_id = ? LIMIT 1').get(opts.user, opts.device);
  if (!deviceExists) {
    warnings.push(`Device "${opts.device}" for user "${opts.user}" has no rows in account_history. Use --list to inspect device IDs.`);
  }

  const targetSeenInDb = db.prepare('SELECT 1 FROM account_history WHERE account_key = ? LIMIT 1').get(opts.account);
  const targetMeta = privateHints.get(opts.account) || null;
  if (!targetSeenInDb && !targetMeta) {
    warnings.push(`Target account "${opts.account}" was not previously seen in account_history or agy-accounts-private.json.`);
  }

  const unattrRows = db.prepare(`
    SELECT bucket, payload
    FROM account_history
    WHERE user_id = ? AND device_id = ? AND account_key = 'unattributed'
      AND kind = 'daily' AND bucket >= ? AND bucket <= ?
    ORDER BY bucket ASC
  `).all(opts.user, opts.device, opts.from, opts.to);

  const stmtTargetDay = db.prepare(`
    SELECT payload
    FROM account_history
    WHERE user_id = ? AND device_id = ? AND account_key = ? AND kind = 'daily' AND bucket = ?
  `);

  const dates = [];
  const monthSet = new Set();
  let totalTokens = 0;
  let totalCost = 0;
  let totalMessages = 0;
  let pureMoveCount = 0;
  let boundaryMergeCount = 0;

  for (const row of unattrRows) {
    const date = row.bucket;
    const unattr = parseAccountPayload(row.payload, `${opts.user}/${opts.device}/unattributed/${date}`);
    unattr.date = date;
    const existingRaw = stmtTargetDay.get(opts.user, opts.device, opts.account, date);
    let existing = null;
    if (existingRaw) {
      existing = parseAccountPayload(existingRaw.payload, `${opts.user}/${opts.device}/${opts.account}/${date}`);
      existing.date = date;
    }

    const merged = existing
      ? mergeAccountRows([existing, unattr], 'date')[0]
      : mergeAccountRows([unattr], 'date')[0];

    const movedTokens = Number(unattr.tokens) || 0;
    const movedCost = Number(unattr.cost) || 0;
    const movedMessages = Number(unattr.messages) || 0;
    const boundaryMerge = Boolean(existing);

    if (boundaryMerge) boundaryMergeCount += 1;
    else pureMoveCount += 1;

    totalTokens += movedTokens;
    totalCost += movedCost;
    totalMessages += movedMessages;
    monthSet.add(date.slice(0, 7));

    dates.push({
      date,
      action: boundaryMerge ? 'merge' : 'move',
      boundaryMerge,
      movedTokens,
      movedCost,
      movedMessages,
      existingTokens: existing ? (Number(existing.tokens) || 0) : 0,
      existingCost: existing ? (Number(existing.cost) || 0) : 0,
      mergedTokens: merged.tokens,
      mergedCost: merged.cost,
      mergedModels: Object.keys(merged.perModel || {}).sort()
    });
  }

  return {
    warnings,
    targetHint: targetMeta?.hint || '',
    matchedRows: dates.length,
    pureMoveCount,
    boundaryMergeCount,
    totalTokens,
    totalCost,
    totalMessages,
    affectedMonths: [...monthSet].sort(),
    dates
  };
}

function runDryRun(opts, paths) {
  ensureDatabaseExists(paths.dbPath);
  const usersConfig = loadUsersConfig(paths.usersConfigPath);
  const privateHints = loadPrivateAccountHints(paths.privateAccountsPath);

  const db = openReadOnlyDb(paths.dbPath);
  try {
    const plan = inspectPlan(db, opts, paths, usersConfig, privateHints);
    const result = {
      mode: 'dry-run',
      applied: false,
      noop: plan.matchedRows === 0,
      dbPath: paths.dbPath,
      user: opts.user,
      device: opts.device,
      account: opts.account,
      accountHint: plan.targetHint,
      from: opts.from,
      to: opts.to,
      matchedRows: plan.matchedRows,
      pureMoveCount: plan.pureMoveCount,
      boundaryMergeCount: plan.boundaryMergeCount,
      totalTokens: plan.totalTokens,
      totalCost: plan.totalCost,
      totalMessages: plan.totalMessages,
      affectedMonths: plan.affectedMonths,
      dates: plan.dates,
      warnings: plan.warnings,
      backupPath: null
    };

    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      printDryRunHuman(result);
    }
    return result;
  } finally {
    db.close();
  }
}

function printDryRunHuman(result) {
  const hintSuffix = result.accountHint ? ` (${result.accountHint})` : '';
  console.log('[DRY-RUN] No database changes will be written.');
  console.log(`Database : ${result.dbPath}`);
  console.log(`Scope    : user=${result.user}  device=${result.device}  range=${result.from}..${result.to}`);
  console.log(`Target   : unattributed -> ${result.account}${hintSuffix}`);
  for (const w of result.warnings) {
    console.error(`Warning: ${w}`);
  }
  if (result.matchedRows === 0) {
    console.log('');
    console.log('No matching unattributed daily rows found in range. Nothing to backfill.');
    return;
  }
  console.log('');
  console.log(`Matched ${result.matchedRows} day(s) (${result.pureMoveCount} move, ${result.boundaryMergeCount} boundary merge):`);
  for (const d of result.dates) {
    if (d.boundaryMerge) {
      console.log(
        `  ${d.date}  [MERGE] +${formatNumber(d.movedTokens)} tokens (${formatCost(d.movedCost)})`
        + ` into existing ${formatNumber(d.existingTokens)} tokens (${formatCost(d.existingCost)})`
        + ` => ${formatNumber(d.mergedTokens)} tokens (${formatCost(d.mergedCost)})`
      );
    } else {
      console.log(`  ${d.date}  [MOVE]  ${formatNumber(d.movedTokens)} tokens (${formatCost(d.movedCost)})`);
    }
  }
  console.log('');
  console.log(`Total to move   : ${formatNumber(result.totalTokens)} tokens, ${formatCost(result.totalCost)} (${formatNumber(result.totalMessages)} messages)`);
  console.log(`Affected months : ${result.affectedMonths.join(', ')} (monthly rollups will be recomputed for both unattributed and ${result.account})`);
  console.log('');
  console.log('Re-run with --apply to create a 0600 SQLite backup and commit this backfill.');
}

function runApply(opts, paths) {
  const { mergeAccountRows } = getHelpers();
  ensureDatabaseExists(paths.dbPath);
  const usersConfig = loadUsersConfig(paths.usersConfigPath);
  const privateHints = loadPrivateAccountHints(paths.privateAccountsPath);

  // Pre-check read-only first so a 0-row idempotent re-run performs zero writes and creates no backup.
  let prePlan;
  {
    const roDb = openReadOnlyDb(paths.dbPath);
    try {
      prePlan = inspectPlan(roDb, opts, paths, usersConfig, privateHints);
    } finally {
      roDb.close();
    }
  }

  if (prePlan.matchedRows === 0) {
    const noopResult = {
      mode: 'apply',
      applied: false,
      noop: true,
      dbPath: paths.dbPath,
      user: opts.user,
      device: opts.device,
      account: opts.account,
      accountHint: prePlan.targetHint,
      from: opts.from,
      to: opts.to,
      matchedRows: 0,
      pureMoveCount: 0,
      boundaryMergeCount: 0,
      totalTokens: 0,
      totalCost: 0,
      totalMessages: 0,
      affectedMonths: [],
      monthlyRollups: [],
      dates: [],
      warnings: prePlan.warnings,
      backupPath: null
    };
    if (opts.json) {
      process.stdout.write(JSON.stringify(noopResult, null, 2) + '\n');
    } else {
      printApplyHuman(noopResult);
    }
    return noopResult;
  }

  const db = openReadWriteDb(paths.dbPath);
  let backupPath = null;
  try {
    if (!opts.noBackup) {
      backupPath = createBackup(db, paths.backupsDir);
    }

    const stmtSelectRange = db.prepare(`
      SELECT bucket, payload
      FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key = 'unattributed'
        AND kind = 'daily' AND bucket >= ? AND bucket <= ?
      ORDER BY bucket ASC
    `);
    const stmtGetTargetDay = db.prepare(`
      SELECT payload
      FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key = ? AND kind = 'daily' AND bucket = ?
    `);
    const stmtUpsertAccount = db.prepare(`
      INSERT INTO account_history (user_id, device_id, account_key, kind, bucket, payload)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, device_id, account_key, kind, bucket)
      DO UPDATE SET payload = excluded.payload
      WHERE payload != excluded.payload
    `);
    const stmtDeleteAccountDay = db.prepare(`
      DELETE FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key = ? AND kind = 'daily' AND bucket = ?
    `);
    const stmtSelectMonthDaily = db.prepare(`
      SELECT payload
      FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key = ? AND kind = 'daily' AND bucket LIKE ?
      ORDER BY bucket ASC
    `);
    const stmtDeleteAccountMonth = db.prepare(`
      DELETE FROM account_history
      WHERE user_id = ? AND device_id = ? AND account_key = ? AND kind = 'monthly' AND bucket = ?
    `);

    const dates = [];
    const monthlyRollups = [];
    const touchedMonths = new Set();
    let pureMoveCount = 0;
    let boundaryMergeCount = 0;
    let totalTokens = 0;
    let totalCost = 0;
    let totalMessages = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const matched = stmtSelectRange.all(opts.user, opts.device, opts.from, opts.to);
      for (const row of matched) {
        const date = row.bucket;
        const unattr = parseAccountPayload(row.payload, `${opts.user}/${opts.device}/unattributed/${date}`);
        unattr.date = date;

        const existingRaw = stmtGetTargetDay.get(opts.user, opts.device, opts.account, date);
        let existing = null;
        if (existingRaw) {
          existing = parseAccountPayload(existingRaw.payload, `${opts.user}/${opts.device}/${opts.account}/${date}`);
          existing.date = date;
        }

        const merged = existing
          ? mergeAccountRows([existing, unattr], 'date')[0]
          : mergeAccountRows([unattr], 'date')[0];

        stmtUpsertAccount.run(opts.user, opts.device, opts.account, 'daily', date, JSON.stringify(merged));
        stmtDeleteAccountDay.run(opts.user, opts.device, 'unattributed', date);

        const boundaryMerge = Boolean(existing);
        if (boundaryMerge) boundaryMergeCount += 1;
        else pureMoveCount += 1;

        const movedTokens = Number(unattr.tokens) || 0;
        const movedCost = Number(unattr.cost) || 0;
        const movedMessages = Number(unattr.messages) || 0;
        totalTokens += movedTokens;
        totalCost += movedCost;
        totalMessages += movedMessages;
        touchedMonths.add(date.slice(0, 7));

        dates.push({
          date,
          action: boundaryMerge ? 'merge' : 'move',
          boundaryMerge,
          movedTokens,
          movedCost,
          movedMessages,
          existingTokens: existing ? (Number(existing.tokens) || 0) : 0,
          existingCost: existing ? (Number(existing.cost) || 0) : 0,
          mergedTokens: merged.tokens,
          mergedCost: merged.cost,
          mergedModels: Object.keys(merged.perModel || {}).sort()
        });
      }

      const sortedMonths = [...touchedMonths].sort();
      for (const month of sortedMonths) {
        const summary = { month };
        for (const [label, acctKey] of [['unattributed', 'unattributed'], ['target', opts.account]]) {
          const dailyRows = stmtSelectMonthDaily.all(opts.user, opts.device, acctKey, `${month}-%`).map((r) => {
            const parsed = parseAccountPayload(r.payload, `${opts.user}/${opts.device}/${acctKey}/${month}`);
            parsed.month = month;
            return parsed;
          });
          if (dailyRows.length === 0) {
            stmtDeleteAccountMonth.run(opts.user, opts.device, acctKey, month);
            summary[label] = { action: 'deleted', days: 0, tokens: 0, cost: 0 };
          } else {
            const rolled = mergeAccountRows(dailyRows, 'month')[0];
            stmtUpsertAccount.run(opts.user, opts.device, acctKey, 'monthly', month, JSON.stringify(rolled));
            summary[label] = {
              action: 'recomputed',
              days: dailyRows.length,
              tokens: rolled.tokens,
              cost: rolled.cost
            };
          }
        }
        monthlyRollups.push(summary);
      }

      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw error;
    }

    const result = {
      mode: 'apply',
      applied: dates.length > 0,
      noop: dates.length === 0,
      dbPath: paths.dbPath,
      user: opts.user,
      device: opts.device,
      account: opts.account,
      accountHint: prePlan.targetHint,
      from: opts.from,
      to: opts.to,
      matchedRows: dates.length,
      pureMoveCount,
      boundaryMergeCount,
      totalTokens,
      totalCost,
      totalMessages,
      affectedMonths: monthlyRollups.map((m) => m.month),
      monthlyRollups,
      dates,
      warnings: prePlan.warnings,
      backupPath
    };

    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      printApplyHuman(result);
    }
    return result;
  } finally {
    db.close();
  }
}

function printApplyHuman(result) {
  const hintSuffix = result.accountHint ? ` (${result.accountHint})` : '';
  for (const w of result.warnings) {
    console.error(`Warning: ${w}`);
  }
  if (result.noop) {
    console.log(`[NO-OP] No matching unattributed daily rows found for user=${result.user} device=${result.device} range=${result.from}..${result.to}. Nothing changed.`);
    return;
  }
  console.log('[APPLIED] Backfill committed atomically.');
  console.log(`Database        : ${result.dbPath}`);
  console.log(`Backup          : ${result.backupPath || '(skipped via --no-backup)'}`);
  console.log(`Scope           : user=${result.user}  device=${result.device}  range=${result.from}..${result.to}`);
  console.log(`Target          : unattributed -> ${result.account}${hintSuffix}`);
  console.log(`Rows moved      : ${result.matchedRows} (${result.pureMoveCount} pure move, ${result.boundaryMergeCount} boundary merge)`);
  console.log(`Totals moved    : ${formatNumber(result.totalTokens)} tokens, ${formatCost(result.totalCost)} (${formatNumber(result.totalMessages)} messages)`);
  for (const d of result.dates) {
    const tag = d.boundaryMerge ? '[MERGED]' : '[MOVED] ';
    console.log(`  ${d.date}  ${tag} moved=${formatNumber(d.movedTokens)} (${formatCost(d.movedCost)})  target_day_total=${formatNumber(d.mergedTokens)} (${formatCost(d.mergedCost)})`);
  }
  console.log('Monthly rollups :');
  for (const m of result.monthlyRollups) {
    const uDesc = m.unattributed.action === 'deleted'
      ? 'deleted (0 daily rows left)'
      : `${formatNumber(m.unattributed.tokens)} tokens across ${m.unattributed.days} day(s)`;
    const tDesc = m.target.action === 'deleted'
      ? 'deleted'
      : `${formatNumber(m.target.tokens)} tokens (${formatCost(m.target.cost)}) across ${m.target.days} day(s)`;
    console.log(`  ${m.month}  unattributed=${uDesc} | ${result.account}=${tDesc}`);
  }
  console.log('');
  console.log('Next steps to refresh in-memory server cache & Cloudflare KV:');
  console.log('  systemctl restart token-usage.service && systemctl start token-usage-cf-push.service');
}

function runCli(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.help) {
    process.stdout.write(usageText());
    return { mode: 'help' };
  }
  const paths = resolvePaths(opts.dataDir, opts.backupDir);
  if (opts.list) {
    return runList(opts, paths);
  }
  if (opts.apply) {
    return runApply(opts, paths);
  }
  return runDryRun(opts, paths);
}

if (require.main === module) {
  try {
    runCli(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = {
  parseArgs,
  isValidIsoDate,
  resolvePaths,
  runCli
};
