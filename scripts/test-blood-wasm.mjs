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
assert.ok(Math.abs(e.radinvfx_blood_capsule_distance(0, 0.5, 0, 0, 0, 0, 0, 1, 0, 0.5) + 0.5) < 1e-5, 'capsule centerline is inside by its radius');
assert.ok(Math.abs(e.radinvfx_blood_rounded_box_distance(0, 0, 0, 1, 1, 1, 0.1) + 1) < 1e-5, 'rounded box center distance');
assert.ok(Math.abs(e.radinvfx_blood_torus_distance(2, 0, 0, 1, 0.25) - 0.75) < 1e-5, 'torus outer-axis distance');
assert.ok(Math.abs(e.radinvfx_blood_smooth_max(0.2, 0.2, 0.4) - 0.3) < 1e-5, 'smooth intersection blends overlapping fields');
console.log('Blood WASM scalar SDF ABI smoke tests passed.');
