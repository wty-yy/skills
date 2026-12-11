'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { spawn, spawnSync } = require('node:child_process');

require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const encodedName = fs.existsSync(path.join(__dirname, '.env'))
  ? fs.readFileSync(path.join(__dirname, '.env'), 'utf8').match(/^TOKEN_MONITOR_DEVICE_NAME=(.+)$/m)?.[1].trim() : '';
if (encodedName?.startsWith('"')) process.env.TOKEN_MONITOR_DEVICE_NAME = JSON.parse(encodedName);

let agyAccounts = null;
try { agyAccounts = require('./agy-accounts.cjs'); } catch {}

if (require.main !== module) {
  if (agyAccounts && String(process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') !== '0') {
    try { agyAccounts.startAuthWatcher({ stateDir: path.join(__dirname, 'state') }); } catch {}
  }
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, options = {}) => {
    if (options.method?.toUpperCase() === 'POST'
      && new URL(typeof input === 'string' || input instanceof URL ? input : input.url).pathname === '/api/ingest'
      && typeof options.body === 'string') {
      let parsed = JSON.parse(options.body);
      let changed = false;
      if (process.env.TOKEN_MONITOR_DEVICE_NAME) {
        parsed = { ...parsed, displayName: process.env.TOKEN_MONITOR_DEVICE_NAME };
        changed = true;
      }
      if (agyAccounts && String(process.env.TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED ?? '1') !== '0') {
        try {
          const enriched = agyAccounts.enrichIngestPayload(parsed, { stateDir: path.join(__dirname, 'state') });
          if (enriched !== parsed) { parsed = enriched; changed = true; }
        } catch {}
      }
      if (changed) options = { ...options, body: JSON.stringify(parsed) };
    }
    return originalFetch(input, options);
  };
  try {
    const cursorMod = require(path.join(path.dirname(require.resolve('token-monitor/package.json')), 'src/shared/providers/cursor/usageSource'));
    if (typeof cursorMod?.createCursorUsageSource === 'function') {
      const origCreate = cursorMod.createCursorUsageSource;
      cursorMod.createCursorUsageSource = (...args) => {
        const source = origCreate(...args);
        return {
          ...source,
          contextMatches: (next) => source.getSnapshot().revision > 0 && source.contextMatches(next),
          ensureContext: (next) => (source.getSnapshot().revision > 0 ? source.ensureContext(next) : source.readCache(next))
        };
      };
    }
  } catch {}
} else if (process.argv.includes('--accounts')) {
  if (!agyAccounts) {
    console.error('agy-accounts.cjs is not installed in this directory.');
    process.exit(1);
  }
  const rows = agyAccounts.summarizeLocalAccounts({ stateDir: path.join(__dirname, 'state') });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(rows, null, 2));
  } else if (rows.length === 0) {
    console.log('No Antigravity accounts detected on this machine yet.');
  } else {
    console.log('Detected Antigravity accounts (privacy-hashed IDs):');
    for (const row of rows) {
      const label = row.accountKey === 'unattributed' ? 'unattributed (older/IDE pre-tracking)' : `${row.accountKey}  (${row.hint || 'masked'})`;
      console.log(`  ${label}  tokens=${row.tokens.toLocaleString()}  days=${row.days}  last=${row.lastDate || '-'}`);
    }
  }
} else {
const root = path.dirname(require.resolve('token-monitor/package.json'));
const prepared = spawnSync(process.execPath, [path.join(root, 'scripts/ensure-vendored-tokscale.js')], {
  cwd: root, env: process.env, stdio: ['ignore', 2, 2]
});
if (prepared.error || prepared.status !== 0) {
  console.error(prepared.error?.message || 'Unable to prepare the collector binary');
  process.exit(prepared.status || 1);
}
const child = spawn(process.execPath, ['--require', __filename, path.join(root, 'src/agent/agent.js'), ...process.argv.slice(2)], {
  cwd: root, env: process.env, stdio: 'inherit'
});
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => child.kill(signal));
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
}
