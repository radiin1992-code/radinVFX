import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const robloxJs = await readFile(new URL('../src/roblox-username.js', import.meta.url), 'utf8');
const source = html + '\\n' + appJs + '\\n' + robloxJs;
assert.ok(html.includes('type="module" src="/src/app.js"'), 'editor must load its single external module script');
const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], {input: appJs, encoding: 'utf8'});
assert.equal(syntax.status, 0, 'editor module must parse: ' + syntax.stderr);
for (const feature of [
  'function makePlayer()', 'function rigRobloxAvatarModel(model)',
  'function animatePlayerRig(p,dt,state,speed)', "state==='Walk'", "state==='Run'",
  "state==='Jump'", "state==='Fall'", "state==='Land'", `id="sprintBtn"`,
  "window.addEventListener('radin:roblox-user'"
]) assert.ok(source.includes(feature), 'missing playable character feature: ' + feature);
for (const feature of [
  'id="characterAnimator"', 'id="charJoint"', 'id="charAddKey"',
  'id="charPlay"', 'id="charExport"', 'id="charImport"',
  'function charAddKey()', 'function charSample(track,time)',
  'function charApplyAt(time)', 'function charTick(dt)',
  'radinvfx.characterClip.v1', 'radinVFX-character-animation'
]) assert.ok(source.includes(feature), 'missing character animation editor feature: ' + feature);
for (const feature of [
  'id="robloxStartGate"', 'id="robloxGateUsername"', 'id="robloxGateSignIn"', 'id="robloxGateEnter"',
  'id="robloxGateAvatar"', 'function showGate()', 'async function unlockGate(user)',
  "radinvfx-roblox-avatar-user", "api/roblox/resolve-username", "PUBLIC AVATAR LOOKUP · NO LOGIN",
  "new T.BoxGeometry(512,1,512)", "texture.repeat.set(128,128)",
  "scene.background=new T.Color('#87ceeb')", 'Roblox SpawnLocation',
  "if(!window.radinRobloxUser?.sub)", "api/roblox/avatar3d?userId="
]) assert.ok(source.includes(feature), 'missing username-based Roblox avatar or Baseplate feature: ' + feature);
assert.ok(!source.includes('radinRobloxAccessToken') && !source.includes('robloxClientId'), 'avatar selection must not require OAuth or account tokens');
for (const feature of [
  'let playCameraYaw=0,playCameraPitch=.22,playCameraDistance=8',
  'function bindPlayCamera()', 'playCameraYaw-=dx*.006',
  'const rightX=Math.cos(playCameraYaw)', 'speed=sprinting?24:16',
  'player.velocityY=16.5', '3D ROBLOX AVATAR',
  'const classifyPoint=p=>', 'geometry.toNonIndexed()', 'attach(\'leftShoulder\',\'leftElbow\')', 'attach(\'leftHip\',\'leftKnee\')', 'Roblox 3D avatar · segmented articulated mesh',
  'LOCAL R15 FALLBACK · 3D AVATAR UNAVAILABLE'
]) assert.ok(source.includes(feature), 'missing Roblox third-person controller feature: ' + feature);
assert.ok(!source.includes('function loadRobloxAvatarThumbnail') && !source.includes('photoSprite'), 'Play must use a 3D character, not a 2D avatar image');
assert.ok(source.includes('new T.BufferGeometry()') && source.includes('geometry.computeVertexNormals()'), 'Roblox avatar triangles must be rebuilt into animatable segment meshes');
assert.ok(source.includes('mesh.parent?.remove(mesh)') && source.includes('mesh.geometry?.dispose()'), 'static source meshes must be replaced, not duplicated beneath the animated rig');
assert.ok(source.includes("set('leftWrist'") && source.includes("set('rightAnkle'"), 'arm and leg end joints must animate');
console.log('R15 character rig and animation smoke test passed.');
