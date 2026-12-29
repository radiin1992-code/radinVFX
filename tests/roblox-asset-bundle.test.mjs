import assert from 'node:assert/strict';
import { createRobloxAssetBundle } from '../src/export/roblox/roblox-package.js';

const model = new Uint8Array(32);
model.set(new TextEncoder().encode('<roblox!'));
const bundle = createRobloxAssetBundle({
  modelBytes: model,
  projectName: 'Kitsune Test',
  meshes: [
    { objectId: 'mesh-1', name: 'Body / Main', triangles: 128, data: 'o Body\\nv 0 0 0\\nv 1 0 0\\nv 0 1 0\\nf 1 2 3\\n', transform: { position: [0,1,0] } },
    { objectId: 'mesh-2', name: 'Body / Main', triangles: 12, data: 'o Tail\\nv 0 0 0\\nv 0 1 0\\nv 1 0 0\\nf 1 2 3\\n' }
  ]
});
assert.equal(bundle.meshCount, 2);
assert.equal(bundle.fileCount, 5);
assert.equal(bundle.bytes[0], 0x50);
assert.equal(bundle.bytes[1], 0x4b);
const archiveText = new TextDecoder().decode(bundle.bytes);
assert.ok(archiveText.includes('model.rbxm'));
assert.ok(archiveText.includes('assets/001-Body_Main.obj'));
assert.ok(archiveText.includes('assets/002-Body_Main.obj'));
assert.ok(archiveText.includes('manifest.json'));
assert.ok(bundle.manifest.meshAssets.every(x => x.requiresRobloxAssetUpload));
assert.throws(() => createRobloxAssetBundle({ modelBytes: model, meshes: [{ name: 'empty', data: '' }] }), /no OBJ data/);
assert.throws(() => createRobloxAssetBundle({ modelBytes: model, meshes: Array.from({length:257},()=>({data:'x'})) }), /at most 256/);
assert.throws(() => createRobloxAssetBundle({ modelBytes: new Uint8Array([1,2,3]) }), /verified Roblox binary/);
console.log('Roblox asset bundle tests passed.');
