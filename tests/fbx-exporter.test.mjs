import assert from 'node:assert/strict';
import { buildAsciiFbx } from '../src/export/fbx-exporter.js';

const mesh={
 positions:[0,0,0, 1,0,0, 0,1,0, 0,0,1],
 indices:[0,1,2, 0,3,1],
 uvs:[0,0, 1,0, 0,1, 0,0.5]
};
const objects=[
 {id:'body',name:'Kitsune Body',className:'MeshPart',position:[1,2,3],rotation:[0,Math.PI/2,0],size:[2,2,2],color:'#cc8844',transparency:0,properties:{roughness:.4,metalness:.2,customMeshData:mesh}},
 {id:'hidden',name:'Hidden Part',className:'MeshPart',visible:false,position:[0,0,0],size:[1,1,1],color:'#ffffff',properties:{customMeshData:mesh}},
 {id:'lamp',name:'Key Light',className:'PointLight',visible:true,properties:{}},
 {id:'spark',name:'Spark FX',className:'ParticleEmitter',visible:true,properties:{}}
];
const result=buildAsciiFbx(objects,{
 meshResolver:object=>object.properties?.customMeshData||null,
 unitScale:1,
 maxTriangles:100,
 sceneName:'Kitsune Scene',
 tracks:{body:[{time:0,position:[0,0,0]}]}
});
const text=new TextDecoder().decode(result.bytes);
assert.ok(text.startsWith('; FBX 7.4.0 project file'));
assert.ok(text.includes('FBXVersion: 7400'));
assert.ok(text.includes('Geometry::Kitsune Body'));
assert.ok(text.includes('Model::Kitsune Body'));
assert.ok(text.includes('LayerElementNormal'));
assert.ok(text.includes('LayerElementUV'));
assert.ok(text.includes('LayerElementMaterial'));
assert.ok(text.includes('PolygonVertexIndex'));
assert.ok(text.includes('P: "Lcl Translation", "Lcl Translation", "", "A", 1, 2, 3'));
assert.ok(text.includes('P: "Lcl Scaling", "Lcl Scaling", "", "A", 2, 2, 2'));
assert.ok(text.includes('P: "DiffuseColor", "Color", "", "A", 0.8, 0.5333333, 0.2666667'));
assert.equal(result.stats.meshes,1);
assert.equal(result.stats.triangles,2);
assert.equal(result.stats.materials,1);
const withHidden=buildAsciiFbx(objects,{meshResolver:object=>object.properties?.customMeshData||null,includeHidden:true});
assert.equal(withHidden.stats.meshes,2,'includeHidden exports hidden geometry when explicitly requested');
assert.ok(result.warnings.some(w=>w.includes('light object')));
assert.ok(result.warnings.some(w=>w.includes('VFX object')));
assert.ok(result.warnings.some(w=>w.includes('Animation tracks')));
assert.throws(()=>buildAsciiFbx(objects,{meshResolver:()=>mesh,maxTriangles:1}),/triangle limit/);
assert.throws(()=>buildAsciiFbx([{className:'MeshPart',properties:{customMeshData:{positions:[0,0,0],indices:[0,1,2]}}}],{meshResolver:()=>null}),/invalid vertex data|invalid triangle indices/);
assert.throws(()=>buildAsciiFbx([],{}),/There are no visible mesh objects/);
console.log('FBX exporter tests passed');
