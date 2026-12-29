import assert from 'node:assert/strict';
import { buildAssembly } from '../mcp/assembly-builder.js';

const scene=[];
const result=buildAssembly(scene,{
 name:'Dragon',
 parts:[
  {name:'Torso',position:[0,4,0],size:[2,1,2],color:'#b02030'},
  {name:'Head',position:[0,5,-2],size:[1,1,1],color:'#222222'},
  {name:'Eye',position:[.3,5.2,-2.4],size:[.2,.2,.2],shape:'sphere',color:'#ffd700'}
 ]
});
assert.equal(result.sourcePartCount,3);
assert.equal(result.name,'Dragon');
assert.equal(scene[0].properties.proceduralType,'Sphere','unspecified assembly parts default to smooth organic geometry instead of cubes');
assert.ok(result.triangleCount>0);
assert.equal(result.geometryMode,'continuous-mesh');
assert.equal(scene.length,result.generatedObjectCount);
assert.ok(scene.every(o=>o.properties.internalAssemblyId===result.assemblyId));
assert.ok(scene.every(o=>o.className==='MeshPart'));
assert.ok(scene.every(o=>o.properties.customMeshData?.blockified===undefined));
assert.ok(scene.every(o=>o.properties.customMeshData?.studCount===undefined));
assert.ok(scene.every(o=>o.properties.customMeshData?.indices?.length>0));
assert.ok(scene.every(o=>o.properties.anchored===true));
assert.ok(scene.every(o=>o.properties.meshOptions&&scene[0].properties.meshOptions.segments===48),'assembly objects persist their procedural shape options');
assert.throws(()=>buildAssembly([],{parts:[]}),/At least one/);
assert.throws(()=>buildAssembly([],{parts:[{size:[0,1,1]}]}),/size values/);
assert.throws(()=>buildAssembly([],{parts:[{shape:'unknown-shape'}]}),/unsupported shape/);
const meshScene=[],meshResult=buildAssembly(meshScene,{name:'Creature',parts:[{name:'Horn',shape:'cone',size:[.5,2,.5]},{name:'Body',shape:'uvsphere',size:[2,1,1]}]});
assert.equal(meshResult.sourcePartCount,2);
assert.ok(meshScene.every(o=>o.className==='MeshPart'));
assert.ok(meshScene.every(o=>o.properties.customMeshData?.blockified===undefined));
assert.ok(meshScene.every(o=>o.properties.customMeshData?.indices?.length>0));
assert.throws(()=>buildAssembly([],{parts:Array.from({length:301},()=>({}))}),/at most 300/);
console.log('Continuous mesh assembly tests passed.');
