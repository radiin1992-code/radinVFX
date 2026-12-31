import test from 'node:test';
import assert from 'node:assert/strict';
import {autoWeights,normalizeWeights,skinPositions,solveTwoBoneIK,validateRig,paintWeights,interpolateRigPose} from '../src/rigging-engine.js';
const bones=[{id:'root',name:'Root',parent:null,position:[0,0,0],rotation:[0,0,0,1]},{id:'child',name:'Child',parent:'root',position:[0,1,0],rotation:[0,0,0,1]}];
test('auto weights produce normalized four-influence skin weights',()=>{const weights=autoWeights([0,0,0,0,1,0],bones);assert.equal(weights.length,2);for(const row of weights)assert.ok(Math.abs(row.reduce((s,w)=>s+w.weight,0)-1)<1e-9);assert.ok(rowCount(weights)<=4)});
function rowCount(w){return Math.max(...w.map(x=>x.length))}
test('weight normalization removes invalid influences and caps four bones',()=>{const ids=['a','b','c','d','e'];const row=normalizeWeights([[{boneId:'a',weight:1},{boneId:'b',weight:2},{boneId:'c',weight:3},{boneId:'d',weight:4},{boneId:'e',weight:5},{boneId:'bad',weight:9}]],[...ids])[0];assert.equal(row.length,4);assert.ok(Math.abs(row.reduce((s,w)=>s+w.weight,0)-1)<1e-9);assert.equal(row[0].boneId,'e')});
test('linear blend skinning preserves bind pose and applies bone rotation',()=>{const positions=[0,1,0,0,2,0],rig={bones,weights:[[{boneId:'root',weight:1}],[{boneId:'child',weight:1}]]};assert.deepEqual(skinPositions(positions,rig),positions);const rotated=skinPositions(positions,rig,{child:{rotation:[0,0,Math.sin(Math.PI/4),Math.cos(Math.PI/4)]}});assert.ok(Math.abs(rotated[3]+1)<1e-6&&Math.abs(rotated[4]-1)<1e-6)});
test('rig validation rejects hierarchy cycles and malformed weights',()=>{const rig={bones:[...bones],weights:[[{boneId:'root',weight:1}]]};assert.throws(()=>validateRig(rig,2),/one entry/i);const cycle={bones:[{...bones[0],parent:'child'},bones[1]],weights:[[],[]]};assert.throws(()=>validateRig(cycle,2),/cycle/i)});
test('two-bone IK returns a stable reachable joint and clamps unreachable targets',()=>{const solved=solveTwoBoneIK([0,0,0],[1,1,0],1,1,[0,0,1]);assert.equal(solved.reachable,true);assert.ok(Math.abs(Math.hypot(...solved.joint)-1)<1e-6);const far=solveTwoBoneIK([0,0,0],[9,0,0],1,1);assert.equal(far.reachable,false);assert.equal(far.clamped,true)});

test('radial weight paint replaces and normalizes nearby vertices while respecting four influences',()=>{
 const rig={bones:[...bones,{id:'extra',name:'Extra',parent:null,position:[0,0,1],rotation:[0,0,0,1]}],weights:[[{boneId:'root',weight:1}],[{boneId:'root',weight:1}]]};
 const result=paintWeights([0,0,0,0,2,0],rig,{boneId:'child',center:[0,0,0],radius:1,strength:1,mode:'replace',weight:1});
 assert.equal(result.affected,1);assert.ok(rig.weights[0].some(w=>w.boneId==='child'));assert.ok(Math.abs(rig.weights[0].reduce((s,w)=>s+w.weight,0)-1)<1e-9);assert.ok(rig.weights.every(row=>row.length<=4));
});
test('weight paint supports additive, subtractive and adjacency smoothing modes',()=>{
 const rig={bones:[...bones],weights:[[{boneId:'root',weight:1}],[{boneId:'root',weight:.2},{boneId:'child',weight:.8}]]};
 paintWeights([0,0,0,0,0,0],rig,{boneId:'child',center:[0,0,0],radius:2,strength:1,mode:'add',weight:.2});
 assert.ok(rig.weights[0].find(w=>w.boneId==='child').weight>0);
 paintWeights([0,0,0,0,0,0],rig,{boneId:'child',center:[0,0,0],radius:2,strength:1,mode:'subtract',weight:.1});
 const before=rig.weights[0].find(w=>w.boneId==='child').weight;
 paintWeights([0,0,0,0,0,0],rig,{boneId:'child',center:[0,0,0],radius:2,strength:1,mode:'smooth',adjacency:[[1],[0]]});
 assert.notEqual(rig.weights[0].find(w=>w.boneId==='child').weight,before);
});
test('weight paint rejects unknown bones, invalid radii and incomplete smoothing adjacency',()=>{
 const rig={bones,weights:[[{boneId:'root',weight:1}],[{boneId:'child',weight:1}]]};
 assert.throws(()=>paintWeights([0,0,0,0,1,0],rig,{boneId:'missing',center:[0,0,0],radius:1}),/Unknown paint bone/);
 assert.throws(()=>paintWeights([0,0,0,0,1,0],rig,{boneId:'root',center:[0,0,0],radius:0}),/radius/);
 assert.throws(()=>paintWeights([0,0,0,0,1,0],rig,{boneId:'root',center:[0,0,0],radius:1,mode:'smooth'}),/adjacency/);
});

test('rig animation interpolates shortest-path bone rotations and translations',()=>{
 const half=interpolateRigPose({arm:{rotation:[0,0,0,1],translation:[0,0,0]}},{arm:{rotation:[0,0,1,0],translation:[2,4,6]}},.5);
 assert.ok(Math.abs(half.arm.rotation[2]-Math.SQRT1_2)<1e-6);
 assert.ok(Math.abs(half.arm.rotation[3]-Math.SQRT1_2)<1e-6);
 assert.deepEqual(half.arm.translation,[1,2,3]);
 const same=interpolateRigPose({arm:{rotation:[0,0,0,1]}},{arm:{rotation:[0,0,0,-1]}},.5);
 assert.ok(Math.abs(Math.abs(same.arm.rotation[3])-1)<1e-8);
});

test('rig validation rejects non-finite quaternions and non-normalized duplicate weights',()=>{
 const badRotation={bones:[{...bones[0],rotation:[0,0,NaN,1]}],weights:[[{boneId:'root',weight:1}]]};
 assert.throws(()=>validateRig(badRotation,1),/finite XYZW quaternion/);
 const badWeights={bones:[...bones],weights:[[{boneId:'root',weight:.2}],[{boneId:'child',weight:.4}]]};
 assert.throws(()=>validateRig(badWeights,2),/normalized to a sum of one/);
});
test('weight normalization merges duplicate bone entries before enforcing four influences',()=>{
 const normalized=normalizeWeights([[{boneId:'a',weight:.2},{boneId:'a',weight:.3},{boneId:'b',weight:.5}]],['a','b'])[0];
 assert.equal(normalized.length,2);
 assert.ok(Math.abs(normalized.find(w=>w.boneId==='a').weight-.5)<1e-9);
 assert.ok(Math.abs(normalized.reduce((sum,w)=>sum+w.weight,0)-1)<1e-9);
});
test('skinning writes directly into a fixed-size output buffer for large vertex arrays',()=>{
 const positions=Array.from({length:3000},(_,i)=>i%3===0?i/3:0);
 const rig={bones,weights:Array.from({length:1000},()=>[{boneId:'root',weight:1}])};
 const result=skinPositions(positions,rig);
 assert.equal(result.length,positions.length);
 assert.deepEqual(result,positions);
});
test('two-bone IK rejects malformed vectors and non-positive lengths',()=>{
 assert.throws(()=>solveTwoBoneIK([0,0],[1,1,1],1,1),/finite XYZ vectors/);
 assert.throws(()=>solveTwoBoneIK([0,0,0],[1,1,1],0,1),/positive finite bone lengths/);
});

test('rigging enforces the mobile vertex safety ceiling',()=>{
 assert.throws(()=>validateRig({bones,weights:[]},200001),/200,000/);
});
