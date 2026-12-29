import assert from 'node:assert/strict';
import { createBaseplateObject, groundHeightAt, isBaseplateObject } from '../src/baseplate.js';

const plate = createBaseplateObject('plate-1');
assert.equal(isBaseplateObject(plate), true);
assert.deepEqual(plate.position, [0, -0.5, 0]);
assert.deepEqual(plate.size, [512, 1, 512]);
assert.equal(plate.properties.anchored, true);
assert.equal(plate.properties.robloxMaterial, 'Grass');
assert.equal(plate.properties.topSurface, 'Studs');
assert.equal(groundHeightAt([plate], 120, -120), 0.25);
assert.equal(groundHeightAt([plate], 300, 0), 0);
const raised = {className:'Part',position:[0,4,0],size:[8,2,8],properties:{anchored:true,canCollide:true}};
assert.equal(groundHeightAt([plate,raised],0,0),5.25);
assert.equal(groundHeightAt([{...raised,properties:{canCollide:false}}],0,0),0);
console.log('Baseplate scene tests passed.');
