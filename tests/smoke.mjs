import assert from 'node:assert/strict';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { randomInt } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert.ok(moduleScript, 'module script exists');
assert.ok(!html.includes('}\\nfunction xmlEsc'), 'no literal escaped newline before XML exporter');
assert.ok(html.includes('function validateScene()'), 'scene validator exists');
assert.ok(html.includes('new DOMParser().parseFromString(xml'), 'XML is parsed before download');
assert.ok(html.includes('ColorOverLife') && html.includes('SizeOverLife'), 'particle graph modifiers exist');
assert.ok(html.includes('async function syncScene()'), 'MCP scene sync exists');
assert.ok(html.includes('function orderedGraph') && html.includes('Connect out'), 'particle graph has explicit connections');
assert.ok(html.includes('function persistLocalProject()') && html.includes('setInterval(persistLocalProject,2000)'), 'project autosave is enabled');
assert.ok(html.includes("id=\"revokeToken\"") && html.includes("method:'DELETE'"), 'UI can revoke MCP token');
const serverSyntax = spawnSync(process.execPath, ['--check', join(process.cwd(), 'mcp', 'server.js')], { encoding: 'utf8' });
assert.equal(serverSyntax.status, 0, 'MCP server syntax: ' + serverSyntax.stderr);
const syntaxFile = join(tmpdir(), 'radinvfx-inline-check.mjs');
await writeFile(syntaxFile, moduleScript);
const syntax = spawnSync(process.execPath, ['--check', syntaxFile], { encoding: 'utf8' });
await rm(syntaxFile, { force: true });
assert.equal(syntax.status, 0, 'browser module syntax: ' + syntax.stderr);

const port = 32000 + randomInt(10000);
const child = spawn(process.execPath, ['mcp/server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe']
});
let childOutput='';child.stdout.on('data',d=>childOutput+=d);child.stderr.on('data',d=>childOutput+=d);
const base = 'http://127.0.0.1:' + port;
try {
  let healthy = false;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) { healthy = true; break; } } catch {}
    await delay(150);
  }
  assert.ok(healthy, 'server starts and health endpoint responds. child output: '+childOutput+' exitCode: '+child.exitCode);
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
  const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), { requestInit: { headers: { Authorization: 'Bearer ' + token } } });
  const client = new Client({ name: 'radinVFX-ci-smoke', version: '1.0.0' });
  await client.connect(transport);
  const toolList = await client.listTools();
  assert.ok(toolList.tools.some(t => t.name === 'scene_connect_graph_nodes'));
  const added = await client.callTool({ name: 'scene_add_object', arguments: { className: 'ParticleEmitter', name: 'CIEmitter', properties: { graph: [{ id: 'node-a', type: 'Force' }, { id: 'node-b', type: 'Drag' }], links: [] } } });
  const emitter = JSON.parse(added.content[0].text);
  const connected = await client.callTool({ name: 'scene_connect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-a', to: 'node-b' } });
  assert.ok(connected.content[0].text.includes('"connected": true'));
  const cycle = await client.callTool({ name: 'scene_connect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-b', to: 'node-a' } });
  assert.equal(cycle.isError, true, 'graph cycles are rejected');
  const validation = await client.callTool({ name: 'scene_validate', arguments: {} });
  assert.ok(JSON.parse(validation.content[0].text).valid);
  await client.close();
  const revoke = await fetch(base + '/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
  assert.equal(revoke.status, 200);
  assert.equal((await fetch(base + '/api/scene', { headers })).status, 401, 'revoked token cannot read scene');
  console.log('radinVFX smoke tests passed: browser syntax, autosave, token revocation, REST auth/sync, MCP handshake/tools, graph links and cycle validation');
} finally {
  child.kill('SIGTERM');
}
