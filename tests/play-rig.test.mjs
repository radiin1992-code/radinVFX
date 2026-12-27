import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const sourceApp = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const moduleStart = html.indexOf('<script type="module">');
const moduleEnd = html.indexOf('</script>', moduleStart);
assert.ok(moduleStart >= 0 && moduleEnd > moduleStart, 'editor module is inlined into the standalone HTML');
const appJs = html.slice(moduleStart + '<script type="module">'.length, moduleEnd);
const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], {input: appJs, encoding: 'utf8'});
assert.equal(syntax.status, 0, 'inlined editor module must parse: ' + syntax.stderr);

for (const feature of [
  'function makePlayer()', 'function rigRobloxAvatarModel(model)',
  'function animatePlayerRig(p,dt,state,speed)', "state==='Walk'", "state==='Run'",
  "state==='Jump'", "state==='Fall'", "state==='Land'", 'function charAddKey()',
  'function charSample(track,time,channel=', 'radinvfx_rbxm_export', 'radinvfx_rbxl_export'
]) assert.ok(sourceApp.includes(feature), 'missing editor source feature: ' + feature);

for (const feature of ['id="sprintBtn"', 'id="characterAnimator"', 'id="lobby"',
  'id="lobbyNew"', 'id="lobbyMcp"']) {
  assert.ok(html.includes(feature), 'missing bundled editor UI: ' + feature);
}
assert.ok(appJs.includes('animatePlayerRig'), 'player rig animation routine survives the standalone module bundle');
assert.ok(appJs.includes('radinvfx_rbxm_export') && appJs.includes('radinvfx_rbxl_export'), 'binary exporter bindings survive the standalone module bundle');
assert.ok(!html.includes('id="robloxStartGate"') && !html.includes('id="robloxGateUsername"'), 'avatar gate UI must stay removed');
console.log('radinVFX standalone editor, no-avatar UI and binary-export checks passed.');
