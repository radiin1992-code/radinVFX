import assert from 'node:assert/strict';
import { buildCreature } from '../mcp/creature-forge.js';

const scene = [];
const result = buildCreature(scene, {
  name: 'Stone Golem',
  position: [0, 3, 0],
  detail: 16,
  blend: 0.22,
  color: '#8b9baf',
  shapes: [
    { form: 'Ball', how: 'Add', at: [0, 0, 0], size: [2.4, 2.8, 1.7] },
    { form: 'Ball', how: 'Add', at: [0, 1.65, -0.05], size: [1.35, 1.3, 1.25] },
    { form: 'Limb', how: 'Add', at: [-0.85, 0.45, 0], to: [-1.25, -0.85, 0], radius: 0.42, end_radius: 0.3, mirror: true },
    { form: 'Limb', how: 'Add', at: [0, -0.8, 0], to: [0, -1.6, -0.1], radius: 0.48, end_radius: 0.34, mirror: true },
    { form: 'Limb', how: 'Add', at: [-0.45, 2.05, 0], to: [-0.7, 2.65, 0.05], radius: 0.2, end_radius: 0.04, mirror: true },
    { form: 'Ball', how: 'Cut', at: [0, 1.7, -0.61], size: [0.8, 0.24, 0.3], blend: 0.04 }
  ]
}, () => 'creature-test-id');

assert.equal(scene.length, 1, 'a whole creature is stored as one scene object');
assert.equal(result.id, 'creature-test-id');
assert.equal(result.name, 'Stone Golem');
assert.equal(result.className, 'MeshPart');
assert.ok(result.vertexCount >= 3);
assert.ok(result.triangleCount >= 1);
assert.ok(result.triangleCount <= 30000);
const mesh = scene[0].properties.customMeshData;
assert.equal(scene[0].properties.proceduralType, 'CreatureSDF');
assert.equal(scene[0].properties.blockified, false, 'organic skin is not voxel-blockified');
assert.equal(mesh.positions.length, result.vertexCount * 3);
assert.equal(mesh.indices.length, result.triangleCount * 3);
assert.equal(mesh.uvs.length, result.vertexCount * 2);
assert.ok(mesh.positions.every(Number.isFinite));
assert.ok(mesh.uvs.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
assert.ok(mesh.indices.every(i => Number.isInteger(i) && i >= 0 && i < result.vertexCount));
assert.deepEqual(scene[0].position, [0, 3, 0]);

assert.throws(() => buildCreature([], { shapes: [] }), /between 1 and 80/);
assert.throws(() => buildCreature([], { shapes: [{ form: 'Limb', at: [0,0,0] }] }), /needs a "to" endpoint/);
assert.throws(() => buildCreature([], { shapes: [{ form: 'Ball', at: [0,0,0], size: [0,1,1] }] }), /size must be in/);
assert.throws(() => buildCreature(Array(2000).fill({}), { shapes: [{ form: 'Ball' }] }), /2,000 object limit/);
console.log('Single-mesh SDF creature forge tests passed.');
