import assert from 'node:assert/strict';
import { buildOrganicMesh } from '../src/organic-mesh.js';

const mesh=buildOrganicMesh({detail:18,color:'#d9dce6',shapes:[
 {type:'ellipsoid',at:[0,0,0],size:[2,1.4,1],blend:.2,color:'#d9dce6'},
 {type:'ellipsoid',at:[0,.55,-.55],size:[.8,.7,.8],blend:.18,color:'#f0f0f5'},
 {type:'capsule',at:[0,.35,-.8],to:[0,.2,-1.45],radius:.22,end_radius:.08,color:'#20202a'}
]});
assert.ok(mesh.vertexCount>100,'organic sculpt creates a real triangulated surface');
assert.ok(mesh.triangleCount>100,'organic sculpt creates detailed triangle topology');
assert.equal(mesh.positions.length,mesh.vertexCount*3);
assert.equal(mesh.indices.length,mesh.triangleCount*3);
assert.equal(mesh.uvs.length,mesh.vertexCount*2);
assert.equal(mesh.faceColors.length,mesh.triangleCount);
assert.ok(mesh.positions.every(Number.isFinite));
assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertexCount));
assert.ok(mesh.faceColors.every(c=>/^#[0-9a-f]{6}$/i.test(c)));
const cut=buildOrganicMesh({detail:16,shapes:[
 {type:'ellipsoid',at:[0,0,0],size:[2,2,2],blend:.1},
 {type:'ellipsoid',at:[0,0,0],size:[.8,.8,2.4],operation:'cut'}
]});
assert.ok(cut.triangleCount>0,'boolean cuts retain the outside surface');
assert.throws(()=>buildOrganicMesh({shapes:[]}),/1–72 shapes/);
assert.throws(()=>buildOrganicMesh({shapes:[{type:'invalid'}]}),/unsupported type/);
assert.throws(()=>buildOrganicMesh({shapes:[{type:'ellipsoid',at:[0,Infinity,0]}]}),/invalid coordinates/);
assert.throws(()=>buildOrganicMesh({shapes:Array.from({length:73},()=>({type:'ellipsoid'}))}),/1–72 shapes/);
console.log('Organic implicit-surface modeling tests passed.');
