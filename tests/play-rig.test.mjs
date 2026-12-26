import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const moduleTag = html.match(/<script type="module">([\s\S]*?)<\/script>/);
assert.ok(moduleTag, 'editor module is inlined into the standalone HTML');
const appJs = moduleTag[1];
const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], {input: appJs, encoding: 'utf8'});
assert.equal(syntax.status, 0, 'inlined editor module must parse: ' + syntax.stderr);
for (const feature of [
  'function makePlayer()', 'function rigRobloxAvatarModel(model)',
  'state==="Walk"', 'state==="Run"',
  'state==="Jump"', 'state==="Fall"', 'state==="Land"', 'id="sprintBtn"',
  'id="characterAnimator"', 'function charAddKey()', 'function charSample(track,time)',
  'radinvfx_rbxm_export', 'radinvfx_rbxl_export'
 ]) assert.ok(html.includes(feature), 'missing bundled editor feature: ' + feature);
assert.ok(appJs.includes('animatePlayerRig'), 'player rig animation routine survives the standalone module bundle');
assert.ok(html.includes('id="lobby"') && html.includes('id="lobbyNew"') && html.includes('id="lobbyMcp"'), 'lobby navigation is bundled');
assert.ok(!html.includes('id="robloxStartGate"') && !html.includes('id="robloxGateUsername"'), 'avatar gate UI must stay removed');
console.log('radinVFX standalone editor, no-avatar UI and binary-export checks passed.');
