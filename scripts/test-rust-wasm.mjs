import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const loaderUrl = pathToFileURL(process.cwd() + '/public/wasm/radinvfx_core.js');
const wasmBytes = await fs.readFile('public/wasm/radinvfx_core_bg.wasm');
const { default: init } = await import(loaderUrl);
const core = await init({ module_or_path: wasmBytes });
assert.equal(core.radinvfx_version(), 5, 'Rust WASM ABI v5 is required');
for (const name of ['radinvfx_alloc_bytes','radinvfx_free_bytes','radinvfx_mesh_validate','radinvfx_mesh_analyze']) {
  assert.equal(typeof core[name], 'function', 'Missing Rust WASM export: ' + name);
}

const positions = new Float32Array([
  0,0,0,
  1,0,0,
  1,1,0,
  0,1,0,
]);
const indices = new Uint32Array([0,1,2, 0,2,3]);
const reportBytes = 13 * Float32Array.BYTES_PER_ELEMENT;
const p = core.radinvfx_alloc_bytes(positions.byteLength);
const i = core.radinvfx_alloc_bytes(indices.byteLength);
const out = core.radinvfx_alloc_bytes(reportBytes);
assert.ok(p && i && out, 'Rust mesh analyzer buffers must allocate');
try {
  new Float32Array(core.memory.buffer, p, positions.length).set(positions);
  new Uint32Array(core.memory.buffer, i, indices.length).set(indices);
  assert.equal(core.radinvfx_mesh_validate(p, 4, i, 6), 2);
  assert.equal(core.radinvfx_mesh_analyze(p, 4, i, 6, out, 13), 2);
  const r = new Float32Array(core.memory.buffer, out, 13);
  assert.deepEqual(Array.from(r.slice(0, 6)), [4,2,5,4,0,0]);
  assert.ok(Math.abs(r[6] - 1) < 1e-6, 'Surface area must be one square unit');
  assert.deepEqual(Array.from(r.slice(7, 13)), [0,0,0,1,1,0]);
  console.log('Rust WASM v5 mesh topology analysis passed.');
} finally {
  core.radinvfx_free_bytes(p, positions.byteLength);
  core.radinvfx_free_bytes(i, indices.byteLength);
  core.radinvfx_free_bytes(out, reportBytes);
}
