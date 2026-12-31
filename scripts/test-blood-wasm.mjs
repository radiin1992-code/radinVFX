import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('../public/wasm/radinvfx_blood.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
assert.equal(e.radinvfx_blood_version(), 1, 'Blood kernel ABI version');
assert.ok(e.memory instanceof WebAssembly.Memory, 'Blood module exports linear memory');
assert.equal(e.radinvfx_blood_ellipsoid_distance(0, 0, 0, 1, 1, 1), -1, 'unit ellipsoid center is inside');
assert.ok(Math.abs(e.radinvfx_blood_ellipsoid_distance(2, 0, 0, 1, 1, 1) - 1) < 1e-5, 'unit ellipsoid exterior distance');
assert.ok(Math.abs(e.radinvfx_blood_smooth_min(0.2, 0.2, 0.4) - 0.1) < 1e-5, 'smooth union blends overlapping fields');
assert.equal(typeof e.radinvfx_blood_smooth_min, 'function');
console.log('Blood WASM scalar SDF ABI smoke tests passed.');
