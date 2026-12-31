import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';


const bytes = await readFile(new URL('../public/wasm/radinvfx_blood.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
assert.equal(e.radinvfx_blood_version(), 1, 'Blood kernel ABI version');
assert.ok(e.memory instanceof WebAssembly.Memory, 'Blood module exports linear memory');
assert.equal(e.radinvfx_blood_ellipsoid_distance(0, 0, 0, 1, 1, 1), -1, 'unit ellipsoid center is inside');
assert.ok(Math.abs(e.radinvfx_blood_ellipsoid_distance(2, 0, 0, 1, 1, 1) - 1) < 1e-5, 'unit ellipsoid exterior distance');
assert.ok(Math.abs(e.radinvfx_blood_smooth_min(0.2, 0.2, 0.4) - 0.1) < 1e-5, 'smooth union blends overlapping fields');
assert.equal(typeof e.radinvfx_blood_smooth_min, 'function');
assert.ok(Math.abs(e.radinvfx_blood_capsule_distance(0, 0.5, 0, 0, 0, 0, 0, 1, 0, 0.5) + 0.5) < 1e-5, 'capsule centerline is inside by its radius');
assert.ok(Math.abs(e.radinvfx_blood_rounded_box_distance(0, 0, 0, 1, 1, 1, 0.1) + 1) < 1e-5, 'rounded box center distance');
assert.ok(Math.abs(e.radinvfx_blood_torus_distance(2, 0, 0, 1, 0.25) - 0.75) < 1e-5, 'torus outer-axis distance');
assert.ok(Math.abs(e.radinvfx_blood_smooth_max(0.2, 0.2, 0.4) - 0.3) < 1e-5, 'smooth intersection blends overlapping fields');

const meshSource = await readFile(new URL('../src/mesh-engine.js', import.meta.url), 'utf8');
const sandbox = { window: {}, console, Math, Set, Map, Number, Array, Float32Array, Uint32Array, Date };
vm.runInNewContext(meshSource, sandbox, { filename: 'src/mesh-engine.js' });
const meshEngine = sandbox.window.RadinMesh;
const generated = meshEngine.generateBloodSdfMesh(e, [{ type: 'ellipsoid', center: [0,0,0], radii: [.7,.7,.7] }], { resolution: 16, bounds: { min: [-1.1,-1.1,-1.1], max: [1.1,1.1,1.1] } });
assert.equal(meshEngine.validateMeshData(generated).valid, true, 'Blood marching-tetrahedra mesh has valid buffers');
assert.equal(generated.uvs.length, generated.indices.length * 2, 'Blood mesh carries per-corner UVs');
const topology = meshEngine.analyzeMeshTopology(generated);
assert.ok(topology.watertight, 'Blood SDF surface is not watertight: ' + JSON.stringify(topology));
assert.equal(topology.boundaryEdges, 0, 'Blood SDF surface has no boundary cracks');
assert.equal(topology.nonManifoldEdges, 0, 'Blood SDF surface has no non-manifold edges');
assert.ok(topology.faces > 100, 'Blood SDF generated a useful triangle surface');

for (const presetName of ['Creature', 'Blob', 'Tentacle', 'Organic Armor']) {
  const preset = meshEngine.createBloodForgePreset(presetName);
  const organic = meshEngine.generateBloodSdfMesh(e, preset.parts, { bounds: preset.bounds, resolution: 16, blend: .18 });
  const report = meshEngine.analyzeMeshTopology(organic);
  assert.equal(meshEngine.validateMeshData(organic).valid, true, presetName + ' preset has valid mesh buffers');
  assert.equal(report.watertight, true, presetName + ' preset is watertight: ' + JSON.stringify(report));
  assert.equal(organic.uvs.length, organic.indices.length * 2, presetName + ' preset has per-corner UVs');
}
console.log('Blood WASM → marching-tetrahedra → indexed watertight mesh integration tests passed.');

console.log('Blood WASM scalar SDF ABI smoke tests passed.');
