import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const wasmBytes = await fs.readFile('public/wasm/radinvfx_core_bg.wasm');
assert.ok(wasmBytes.length > 1024, 'Rust WASM binary must be present');
assert.deepEqual(Array.from(wasmBytes.subarray(0, 4)), [0, 97, 115, 109], 'Invalid WebAssembly magic');
const loaderUrl = pathToFileURL(process.cwd() + '/public/wasm/radinvfx_core.js');
const { default: init } = await import(loaderUrl);
const core = await init({ module_or_path: wasmBytes });
assert.ok(core.memory instanceof WebAssembly.Memory, 'Rust core must export linear memory');
assert.equal(core.radinvfx_version(), 10, 'Rust WASM ABI v10 is required');
for (const name of [
  'radinvfx_alloc','radinvfx_free','radinvfx_integrate_batch',
  'radinvfx_integrate_physics_batch','radinvfx_alloc_bytes','radinvfx_free_bytes',
  'radinvfx_mesh_validate','radinvfx_mesh_analyze','radinvfx_mesh_deform','radinvfx_mesh_subdivide','radinvfx_mesh_smooth','radinvfx_mesh_center_normalize','radinvfx_mesh_flip_normals','radinvfx_mesh_generate_uv','radinvfx_rbxm_export','radinvfx_rbxl_export'
]) assert.equal(typeof core[name], 'function', 'Missing Rust WASM export: ' + name);

// Particle integration and physics batch.
const particlePtr = core.radinvfx_alloc(6);
assert.ok(particlePtr, 'Particle allocation failed');
try {
  new Float32Array(core.memory.buffer, particlePtr, 6).set([1,2,3,2,4,-1]);
  assert.equal(core.radinvfx_integrate_batch(particlePtr, 6, .5, -2), 1);
  assert.deepEqual(Array.from(new Float32Array(core.memory.buffer, particlePtr, 6)), [2,3.5,2.5,2,3,-1]);
  new Float32Array(core.memory.buffer, particlePtr, 6).set([0,0,0,3,4,0]);
  assert.equal(core.radinvfx_integrate_physics_batch(particlePtr, 6, .5, 0,-2,0,1,2), 1);
  const physics = new Float32Array(core.memory.buffer, particlePtr, 6);
  assert.ok(Math.hypot(physics[3],physics[4],physics[5]) <= 2.00001);
  assert.ok(physics[1] < 2 && physics[0] > 0);
} finally { core.radinvfx_free(particlePtr, 6); }

// Mesh validation and topology analysis.
const positions = new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]);
const indices = new Uint32Array([0,1,2, 0,2,3]);
const reportBytes = 13 * Float32Array.BYTES_PER_ELEMENT;
const p = core.radinvfx_alloc_bytes(positions.byteLength);
const i = core.radinvfx_alloc_bytes(indices.byteLength);
const out = core.radinvfx_alloc_bytes(reportBytes);
assert.ok(p && i && out, 'Rust mesh analyzer buffers must allocate');
try {
  new Float32Array(core.memory.buffer,p,positions.length).set(positions);
  new Uint32Array(core.memory.buffer,i,indices.length).set(indices);
  assert.equal(core.radinvfx_mesh_validate(p,4,i,6),2);
  assert.equal(core.radinvfx_mesh_analyze(p,4,i,6,out,13),2);
  const r = new Float32Array(core.memory.buffer,out,13);
  assert.deepEqual(Array.from(r.slice(0,6)),[4,2,5,4,0,0]);
  assert.ok(Math.abs(r[6]-1)<1e-6,'Surface area must be one square unit');
  assert.deepEqual(Array.from(r.slice(7,13)),[0,0,0,1,1,0]);
} finally {
  core.radinvfx_free_bytes(p,positions.byteLength);
  core.radinvfx_free_bytes(i,indices.byteLength);
  core.radinvfx_free_bytes(out,reportBytes);
}

// Native UV projection returns normalized per-vertex coordinates for all supported modes.
const uvPositions = new Float32Array([-2,1,0, 2,1,0, -2,5,0, 2,5,0]);
const uvIndices = new Uint32Array([0,1,2, 1,3,2]);
const uvPosPtr = core.radinvfx_alloc_bytes(uvPositions.byteLength);
const uvIdxPtr = core.radinvfx_alloc_bytes(uvIndices.byteLength);
const uvOutPtr = core.radinvfx_alloc_bytes(uvIndices.length*2*4);
assert.ok(uvPosPtr&&uvIdxPtr&&uvOutPtr,'Rust UV buffers must allocate');
try {
  new Float32Array(core.memory.buffer,uvPosPtr,uvPositions.length).set(uvPositions);
  new Uint32Array(core.memory.buffer,uvIdxPtr,uvIndices.length).set(uvIndices);
  assert.equal(core.radinvfx_mesh_generate_uv(uvPosPtr,4,uvIdxPtr,6,uvOutPtr,1),6);
  assert.deepEqual(Array.from(new Float32Array(core.memory.buffer,uvOutPtr,12)),[0,0,1,0,0,1,1,0,1,1,0,1]);
  for (const mode of [2,3,4]) {
    assert.equal(core.radinvfx_mesh_generate_uv(uvPosPtr,4,uvIdxPtr,6,uvOutPtr,mode),6);
    const values=new Float32Array(core.memory.buffer,uvOutPtr,12);
    assert.ok(Array.from(values).every(v=>Number.isFinite(v)&&v>=0&&v<=1),'UVs must be normalized');
  }
  assert.equal(core.radinvfx_mesh_generate_uv(uvPosPtr,4,uvIdxPtr,6,uvOutPtr,99),-5);
} finally {
  core.radinvfx_free_bytes(uvPosPtr,uvPositions.byteLength);
  core.radinvfx_free_bytes(uvIdxPtr,uvIndices.byteLength);
  core.radinvfx_free_bytes(uvOutPtr,uvIndices.length*2*4);
}

// Topology-changing subdivision preserves shared edge midpoint identity.
const subPositions = new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]);
const subIndices = new Uint32Array([0,1,2, 0,2,3]);
const subPosCapacity = (4 + 6) * 3 * Float32Array.BYTES_PER_ELEMENT;
const subIdxCapacity = subIndices.length * 4 * Uint32Array.BYTES_PER_ELEMENT;
const subInputPos = core.radinvfx_alloc_bytes(subPositions.byteLength);
const subInputIdx = core.radinvfx_alloc_bytes(subIndices.byteLength);
const subOutputPos = core.radinvfx_alloc_bytes(subPosCapacity);
const subOutputIdx = core.radinvfx_alloc_bytes(subIdxCapacity);
const subCounts = core.radinvfx_alloc_bytes(8);
assert.ok(subInputPos&&subInputIdx&&subOutputPos&&subOutputIdx&&subCounts,'Rust subdivision buffers must allocate');
try {
  new Float32Array(core.memory.buffer,subInputPos,subPositions.length).set(subPositions);
  new Uint32Array(core.memory.buffer,subInputIdx,subIndices.length).set(subIndices);
  assert.equal(core.radinvfx_mesh_subdivide(subInputPos,4,subInputIdx,6,subOutputPos,10,subOutputIdx,24,subCounts),8);
  const sizes = new Uint32Array(core.memory.buffer,subCounts,2);
  assert.deepEqual(Array.from(sizes),[9,24]);
  const outIndices = new Uint32Array(core.memory.buffer,subOutputIdx,24);
  assert.equal(outIndices[2],outIndices[13],'Shared diagonal midpoint must be reused');
} finally {
  core.radinvfx_free_bytes(subInputPos,subPositions.byteLength);
  core.radinvfx_free_bytes(subInputIdx,subIndices.byteLength);
  core.radinvfx_free_bytes(subOutputPos,subPosCapacity);
  core.radinvfx_free_bytes(subOutputIdx,subIdxCapacity);
  core.radinvfx_free_bytes(subCounts,8);
}

// Native center/normalize and triangle winding transforms are verified in WASM.
const transformValues = new Float32Array([1,2,3, 5,6,7]);
const transformPtr = core.radinvfx_alloc_bytes(transformValues.byteLength);
assert.ok(transformPtr,'Rust transform buffer must allocate');
try {
  new Float32Array(core.memory.buffer,transformPtr,6).set(transformValues);
  assert.equal(core.radinvfx_mesh_center_normalize(transformPtr,2,1),2);
  assert.deepEqual(Array.from(new Float32Array(core.memory.buffer,transformPtr,6)),[-2,-2,-2,2,2,2]);
  assert.equal(core.radinvfx_mesh_center_normalize(transformPtr,2,2),2);
  assert.deepEqual(Array.from(new Float32Array(core.memory.buffer,transformPtr,6)),[-.5,-.5,-.5,.5,.5,.5]);
} finally { core.radinvfx_free_bytes(transformPtr,transformValues.byteLength); }
const windingValues = new Uint32Array([0,1,2,4,5,6]);
const windingPtr = core.radinvfx_alloc_bytes(windingValues.byteLength);
assert.ok(windingPtr,'Rust winding buffer must allocate');
try {
  new Uint32Array(core.memory.buffer,windingPtr,6).set(windingValues);
  assert.equal(core.radinvfx_mesh_flip_normals(windingPtr,6),2);
  assert.deepEqual(Array.from(new Uint32Array(core.memory.buffer,windingPtr,6)),[0,2,1,4,6,5]);
} finally { core.radinvfx_free_bytes(windingPtr,windingValues.byteLength); }

// Native indexed-neighbour smoothing matches the editor's one-pass relax operation.
const smoothPositions = new Float32Array([0,0,0, 2,0,0, 0,2,0, 2,2,0]);
const smoothIndices = new Uint32Array([0,1,2, 1,3,2]);
const smoothPosPtr = core.radinvfx_alloc_bytes(smoothPositions.byteLength);
const smoothIdxPtr = core.radinvfx_alloc_bytes(smoothIndices.byteLength);
assert.ok(smoothPosPtr&&smoothIdxPtr,'Rust smoothing buffers must allocate');
try {
  new Float32Array(core.memory.buffer,smoothPosPtr,smoothPositions.length).set(smoothPositions);
  new Uint32Array(core.memory.buffer,smoothIdxPtr,smoothIndices.length).set(smoothIndices);
  assert.equal(core.radinvfx_mesh_smooth(smoothPosPtr,4,smoothIdxPtr,6,.5),4);
  const smoothed = new Float32Array(core.memory.buffer,smoothPosPtr,12);
  assert.ok(Math.abs(smoothed[0]-.5)<1e-6);
  assert.ok(Math.abs(smoothed[3]-4/3)<1e-6);
  assert.ok(Math.abs(smoothed[6]-2/3)<1e-6);
  assert.ok(Math.abs(smoothed[9]-1.5)<1e-6);
} finally {
  core.radinvfx_free_bytes(smoothPosPtr,smoothPositions.byteLength);
  core.radinvfx_free_bytes(smoothIdxPtr,smoothIndices.byteLength);
}

// Native Rust modifier kernel is exercised independently of the editor UI.
const deformPtr = core.radinvfx_alloc_bytes(6 * Float32Array.BYTES_PER_ELEMENT);
assert.ok(deformPtr, 'Rust modifier buffer must allocate');
try {
  new Float32Array(core.memory.buffer,deformPtr,6).set([0,0,0, 1,2,0]);
  assert.equal(core.radinvfx_mesh_deform(deformPtr,2,10,.5,13),2);
  const modified = new Float32Array(core.memory.buffer,deformPtr,6);
  assert.ok(Math.abs(modified[1])<1e-6);
  assert.ok(Math.abs(modified[4]-(2+Math.sin(5)*.5))<1e-5,'Rust wave modifier must match the browser formula');
} finally { core.radinvfx_free_bytes(deformPtr,6*Float32Array.BYTES_PER_ELEMENT); }

// Real RBXM and RBXL serialization through the shared Roblox DOM.
const enc = new TextEncoder();
const modelXml = enc.encode('<?xml version="1.0"?><roblox version="4"><Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">radinVFX_BinarySmoke</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">BinarySmokePart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></roblox>');
const placeXml = enc.encode('<?xml version="1.0"?><roblox version="4"><Item class="Workspace" referent="RBX_WORKSPACE"><Properties><string name="Name">Workspace</string></Properties><Item class="Model" referent="RBX_MODEL"><Properties><string name="Name">radinVFX_PlaceSmoke</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">PlaceSmokePart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></Item></roblox>');
function exportBinary(xml, fn, label) {
  const input = core.radinvfx_alloc_bytes(xml.byteLength);
  const capacity = 8 * 1024 * 1024;
  const output = core.radinvfx_alloc_bytes(capacity);
  assert.ok(input && output, label + ' buffers must allocate');
  try {
    new Uint8Array(core.memory.buffer,input,xml.byteLength).set(xml);
    const written = core[fn](input,xml.byteLength,output,capacity);
    assert.ok(written > 32, label + ' serializer failed with code ' + written);
    const bytes = new Uint8Array(core.memory.buffer,output,written);
    assert.deepEqual(Array.from(bytes.slice(0,8)),[60,114,111,98,108,111,120,33],label+' signature must be genuine Roblox binary');
    return written;
  } finally {
    core.radinvfx_free_bytes(input,xml.byteLength);
    core.radinvfx_free_bytes(output,capacity);
  }
}
const rbxmBytes = exportBinary(modelXml,'radinvfx_rbxm_export','RBXM');
const rbxlBytes = exportBinary(placeXml,'radinvfx_rbxl_export','RBXL');
console.log('Rust WASM ABI v10 passed: particle physics, Rust subdivision, native smoothing, native transforms, native UV projections, native mesh modifiers, mesh topology, RBXM ('+rbxmBytes+' bytes), RBXL ('+rbxlBytes+' bytes).');
