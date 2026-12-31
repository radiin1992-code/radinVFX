import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('../public/wasm/radinvfx_blood.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
assert.equal(e.radinvfx_blood_version(), 1, 'Blood kernel ABI version');
assert.ok(e.memory instanceof WebAssembly.Memory, 'Blood module exports linear memory');
assert.equal(e.radinvfx_blood_ellipsoid_distance(0, 0, 0, 1, 1, 1), -1, 'unit ellipsoid center is inside');
assert.ok(Math.abs(e.radinvfx_blood_ellipsoid_distance(2, 0, 0, 1, 1, 1) - 1) < 1e-5, 'unit ellipsoid surface distance');
assert.equal(typeof e.radinvfx_blood_sample_ellipsoids, 'function', 'vectorized SDF sampler is exported');

const alloc = (floats) => {
  const ptr = e.blood_alloc(floats * 4, 4);
  assert.ok(ptr, 'Blood allocator returns a non-null pointer');
  return ptr;
};
const points = new Float32Array([0, 0, 0, 2, 0, 0]);
const shapes = new Float32Array([0, 0, 0, 1, 1, 1]);
const pointPtr = alloc(points.length), shapePtr = alloc(shapes.length), outputPtr = alloc(2);
try {
  new Float32Array(e.memory.buffer, pointPtr, points.length).set(points);
  new Float32Array(e.memory.buffer, shapePtr, shapes.length).set(shapes);
  const count = e.radinvfx_blood_sample_ellipsoids(pointPtr, points.length, shapePtr, shapes.length, outputPtr, 2, 0.15);
  assert.equal(count, 2, 'Blood sampler returns one value per point');
  const output = new Float32Array(e.memory.buffer, outputPtr, 2);
  assert.ok(Math.abs(output[0] + 1) < 1e-5, 'sampled center is inside');
  assert.ok(Math.abs(output[1] - 1) < 1e-5, 'sampled exterior distance matches scalar kernel');
} finally {
  e.blood_free(pointPtr, points.length * 4);
  e.blood_free(shapePtr, shapes.length * 4);
  e.blood_free(outputPtr, 2 * 4);
}
console.log('Blood WASM SDF ABI smoke tests passed.');
