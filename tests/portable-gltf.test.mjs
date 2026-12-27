import assert from 'node:assert/strict';
import {buildPortableGltf} from '../src/export/roblox/portable-gltf.js';
const scene=[{id:'root',name:'Root',className:'Part',position:[1,2,3],rotation:[0,0,0],size:[2,2,2],color:'#ff0000',properties:{}},{id:'mesh',name:'Custom Mesh',className:'MeshPart',parent:'root',position:[0,1,0],rotation:[0,.5,0],size:[1,2,1],color:'#00ff00',properties:{customMeshData:{positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],uvs:[0,0,1,0,0,1]}}},{id:'light',name:'Light',className:'PointLight',parent:'root',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{brightness:2}}];
const out=buildPortableGltf(scene);
assert.equal(out.stats.objects,3);assert.equal(out.stats.meshes,2);assert.equal(out.stats.triangles,13);assert.ok(out.gltf.buffers[0].uri.startsWith('data:application/octet-stream;base64,'));assert.equal(out.gltf.nodes[0].children.length,2);assert.equal(out.gltf.meshes[1].primitives[0].attributes.TEXCOORD_0!==undefined,true);
assert.throws(()=>buildPortableGltf([{id:'x',name:'Bad',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{proceduralType:'Alien'}}]),/geometry is missing/);
console.log('Portable glTF tests passed.');
