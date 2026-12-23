import assert from 'node:assert/strict';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { randomInt } from 'node:crypto';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const moduleScript = html.match(/<script type="module">([\\s\\S]*?)<\\/script>/)?.[1];
assert.ok(moduleScript, 'module script exists');
assert.ok(!html.includes('}\\\\nfunction xmlEsc'), 'no literal escaped newline before XML exporter');
assert.ok(html.includes('function validateScene()'), 'scene validator exists');
assert.ok(html.includes('new DOMParser().parseFromString(xml'), 'XML is parsed before download');
assert.ok(html.includes('ColorOverLife') && html.includes('SizeOverLife'), 'particle graph modifiers exist');
assert.ok(html.includes('async function syncScene()'), 'MCP scene sync exists');
const syntaxFile = join(tmpdir(), 'radinvfx-inline-check.mjs');
await writeFile(syntaxFile, moduleScript);
const syntax = spawnSync(process.execPath, ['--check', syntaxFile], { encoding: 'utf8' });
await rm(syntaxFile, { force: true });
assert.equal(syntax.status, 0, 'browser module syntax: ' + syntax.stderr);

const port = 32000 + randomInt(10000);
const child = spawn(process.execPath, ['mcp/server.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore'
});
const base = 'http://127.0.0.1:' + port;
try {
  let healthy = false;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) { healthy = true; break; } } catch {}
    await delay(150);
  }
  assert.ok(healthy, 'server starts and health endpoint responds');
  const tokenRes = await fetch(base + '/api/token', { method: 'POST' });
  assert.equal(tokenRes.status, 200);
  const { token } = await tokenRes.json();
  assert.ok(token);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const unauthorized = await fetch(base + '/api/scene');
  assert.equal(unauthorized.status, 401);
  const object = { id: 'test-part-1', className: 'Part', name: 'SmokeTestPart', position: [0,1,0], rotation: [0,0,0], size: [1,1,1], color: '#ffffff', properties: {} };
  const put = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [object] }) });
  assert.equal(put.status, 200);
  const get = await fetch(base + '/api/scene', { headers });
  assert.deepEqual((await get.json()).objects, [object]);
  const invalid = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [{ ...object, id: '' }] }) });
  assert.equal(invalid.status, 400, 'invalid scene is rejected');
  console.log('radinVFX smoke tests passed: browser syntax, health, token auth, scene sync, validation');
} finally {
  child.kill('SIGTERM');
}
