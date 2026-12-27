import assert from 'node:assert/strict';
import { buildAssembly } from '../mcp/assembly-builder.js';

const scene = [];
const result = buildAssembly(scene, {
  name: 'Dragon',
  parts: [
    { name: 'Torso', position: [0, 4, 0], size: [2, 1, 2], color: '#b02030' },
    { name: 'Head', position: [0, 5, -2], size: [1, 1, 1], color: '#222222', studs: false },
    { name: 'Eye', position: [.3, 5.2, -2.4], size: [.2, .2, .2], shape: 'sphere', color: '#ffd700' }
  ]
});
assert.equal(result.sourcePartCount, 3);
assert.equal(result.name, 'Dragon');
assert.ok(result.studCount > 0);
assert.equal(scene.length, result.generatedObjectCount);
assert.ok(scene.every(o => o.properties.internalAssemblyId === result.assemblyId));
assert.ok(scene.some(o => o.name.includes('Stud_')));
assert.ok(scene.some(o => o.className === 'Part' && o.properties.proceduralType === 'Sphere'));
assert.ok(scene.every(o => o.properties.anchored === true));
assert.throws(() => buildAssembly([], { parts: [] }), /At least one/);
assert.throws(() => buildAssembly([], { parts: [{ size: [0, 1, 1] }] }), /size values/);
assert.throws(() => buildAssembly([], { parts: [{ shape: 'unknown-shape' }] }), /unsupported shape/);
const meshScene=[];const meshResult=buildAssembly(meshScene,{name:'Creature',parts:[{name:'Horn',shape:'cone',size:[.5,2,.5],studs:false},{name:'Body',shape:'uvsphere',size:[2,1,1],studs:false}]});
assert.equal(meshResult.sourcePartCount,2);assert.ok(meshScene.every(o=>o.className==='MeshPart'));assert.ok(meshScene.every(o=>o.properties.customMeshData?.indices?.length>0));
assert.throws(() => buildAssembly([], { parts: Array.from({ length: 301 }, () => ({})) }), /at most 300/);
const rotated = [];
const rotatedResult = buildAssembly(rotated, {
  name: 'Rotated',
  parts: [{ position: [1, 2, 3], rotation: [0, Math.PI / 2, 0], size: [2, 1, 2] }]
});
assert.ok(rotatedResult.studCount > 0);
assert.ok(rotated.some(o => o.name.includes('Stud_') && o.position.every(Number.isFinite)));
console.log('Hidden assembly builder tests passed.');
