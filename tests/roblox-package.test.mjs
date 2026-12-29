import assert from 'node:assert/strict';
import { createStoredZip, createRobloxAssetBundle } from '../src/export/roblox/roblox-package.js';

const zip = createStoredZip([
  { name: 'Dragon.rbxm', data: new Uint8Array([0x3c, 0x72, 0x6f, 0x62, 0x6c, 0x6f, 0x78]) },
  { name: 'assets/body mesh.obj', data: 'o body\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' },
  { name: 'manifest.json', data: JSON.stringify({ assets: 1 }) }
]);
assert.equal(String.fromCharCode(...zip.slice(0, 4)), 'PK\u0003\u0004');
const endOffset = zip.length - 22;
assert.equal(new DataView(zip.buffer, zip.byteOffset + endOffset, 22).getUint32(0, true), 0x06054b50);
assert.equal(new DataView(zip.buffer, zip.byteOffset + endOffset, 22).getUint16(10, true), 3);
assert.throws(() => createStoredZip([]), /At least one/);
assert.throws(() => createStoredZip([{ name: '../escape.obj', data: 'x' }]), /safe relative path/);

const model = new Uint8Array(64); model.set(new TextEncoder().encode('<roblox!'));
const sourceProject = { format: 'radinVFX', objects: [{ id: 'mesh-1', properties: { customMeshData: { positions: [0,0,0] } } }], tracks: { 'mesh-1': [{ t: 0 }] } };
const bundle = createRobloxAssetBundle({
  modelBytes: model, modelExtension: 'rbxm', modelXml: '<roblox version="4"></roblox>',
  projectData: sourceProject, projectName: 'Test Project',
  meshes: [{ objectId: 'mesh-1', name: 'Dragon Body', data: 'o body\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n', triangles: 1 }]
});
const bundleText = new TextDecoder().decode(bundle.bytes);
for (const entry of ['model.rbxm','source/model.rbxmx','source/radinVFX-project.json','assets/001-Dragon_Body.obj','manifest.json','editable radinVFX project']) assert.ok(bundleText.includes(entry), 'bundle must contain ' + entry);
assert.equal(bundle.manifest.meshAssets.length, 1);
assert.equal(bundle.manifest.sourceProjectFile, 'source/radinVFX-project.json');
const wav = new Uint8Array(64); wav.set(new TextEncoder().encode('RIFF')); wav.set(new TextEncoder().encode('WAVE'),8);
const audioBundle = createRobloxAssetBundle({modelBytes:model,modelExtension:'rbxm',sounds:[{objectId:'sound-1',name:'Boss Roar',data:wav,duration:2.5}]});
const audioText = new TextDecoder().decode(audioBundle.bytes);
assert.ok(audioText.includes('audio/001-Boss_Roar.wav'));
assert.equal(audioBundle.manifest.audioAssets.length,1);
assert.equal(audioBundle.manifest.audioAssets[0].requiresRobloxAudioUpload,true);
assert.throws(()=>createRobloxAssetBundle({modelBytes:model,sounds:[{name:'bad',data:'not wav'}]}),/valid WAV/);

const placeBundle = createRobloxAssetBundle({ modelBytes: model, modelExtension: 'rbxl', modelXml: '<roblox version="4"><Item class="Workspace"/></roblox>', projectData: sourceProject });
assert.ok(new TextDecoder().decode(placeBundle.bytes).includes('model.rbxl'));
assert.ok(new TextDecoder().decode(placeBundle.bytes).includes('source/place.rbxlx'));
assert.throws(() => createRobloxAssetBundle({ modelBytes: model, modelExtension: 'exe' }), /RBXM or RBXL/);

console.log('Roblox local asset package tests passed.');
