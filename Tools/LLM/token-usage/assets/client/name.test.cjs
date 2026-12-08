'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

test('the preload adds the configured display name only to usage uploads', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-name-test-'));
  const name = 'yy 的电脑 #1 "测试"';
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN_MONITOR_DEVICE_NAME=' + JSON.stringify(name) + '\n', { mode: 0o600 });
  const script = `
    const http = require('node:http');
    const assert = require('node:assert/strict');
    const server = http.createServer((req,res)=>{
      let raw='';req.on('data',chunk=>raw+=chunk);req.on('end',()=>{res.setHeader('content-type','application/json');res.end(raw);});
    });
    server.listen(0,'127.0.0.1',async()=>{
      const base='http://127.0.0.1:'+server.address().port;
      try {
        const options={method:'POST',body:JSON.stringify({deviceId:'stable-id',value:7})};
        const uploaded=await(await fetch(base+'/api/ingest',options)).json();
        assert.equal(uploaded.displayName,${JSON.stringify(name)});
        assert.equal(uploaded.deviceId,'stable-id');assert.equal(uploaded.value,7);
        const other=await(await fetch(base+'/unrelated',options)).json();
        assert.equal(Object.hasOwn(other,'displayName'),false);
        console.log('name injection verified');
      }catch(e){console.error(e);process.exitCode=1;}finally{server.close();}
    });`;
  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    env: { ...process.env, NODE_PATH: path.dirname(path.dirname(require.resolve('dotenv/package.json'))) },
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /verified/);
  fs.rmSync(root, { recursive: true });
});

test('the preload forces initial cursor cache read before revision 1', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'token-cursor-guard-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, 'run.cjs'), path.join(root, 'run.cjs'));
  const mockPkg = path.join(root, 'node_modules/token-monitor');
  fs.mkdirSync(path.join(mockPkg, 'src/shared/providers/cursor'), { recursive: true });
  fs.writeFileSync(path.join(mockPkg, 'package.json'), '{"name":"token-monitor","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(mockPkg, 'src/shared/providers/cursor/usageSource.js'), `
    module.exports = {
      createCursorUsageSource() {
        let rev = 0;
        const calls = [];
        return {
          getSnapshot: () => ({ revision: rev }),
          contextMatches: () => true,
          readCache: async (ctx) => { calls.push(['readCache', ctx]); rev = 1; },
          ensureContext: async (ctx) => { calls.push(['ensureContext', ctx]); },
          calls
        };
      }
    };
  `);
  const script = `
    const assert = require('node:assert/strict');
    const { createCursorUsageSource } = require('token-monitor/src/shared/providers/cursor/usageSource');
    (async () => {
      const src = createCursorUsageSource();
      assert.equal(src.contextMatches({ day: '2026-12-08' }), false);
      await src.ensureContext({ day: '2026-12-08' });
      assert.equal(src.contextMatches({ day: '2026-12-08' }), true);
      await src.ensureContext({ day: '2026-12-09' });
      assert.deepEqual(src.calls.map(c => c[0]), ['readCache', 'ensureContext']);
      console.log('cursor guard verified');
    })().catch(e => { console.error(e); process.exitCode = 1; });
  `;
  const dotenvRoot = path.dirname(path.dirname(require.resolve('dotenv/package.json')));
  const result = spawnSync(process.execPath, ['--require', path.join(root, 'run.cjs'), '-e', script], {
    cwd: root,
    env: { ...process.env, NODE_PATH: dotenvRoot },
    encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /cursor guard verified/);
});
