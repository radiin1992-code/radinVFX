import assert from 'node:assert/strict';
import { buildObjPackage } from '../src/export/obj-package.js';
import { import3DAssetFiles } from '../src/asset-io.js';

const triangle={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],blockified:true};
const objects=[
 {id:'a',name:'Same Name',className:'MeshPart',position:[10,0,0],rotation:[0,0,0],size:[2,1,1],color:'#ff0000',transparency:0,properties:{customMeshData:triangle,roughness:.3,metalness:.2}},
 {id:'b',name:'Same Name',className:'MeshPart',position:[-2,0,0],rotation:[0,0,0],size:[1,1,1],color:'#00ff00',transparency:0,properties:{customMeshData:triangle}}
];
const result=buildObjPackage(objects);
assert.equal(result.stats.meshes,2);
assert.equal(result.stats.triangles,2);
assert.match(new TextDecoder().decode(result.bytes),/PK/);
const imported=await import3DAssetFiles([new File([result.bytes],'scene.zip',{type:'application/zip'})]);
assert.equal(imported.stats.meshes,2);
assert.equal(imported.stats.triangles,2);
assert.deepEqual(imported.objects.map(o=>o.color).sort(),['#00ff00','#ff0000']);
const centers=imported.objects.map(o=>o.position[0]).sort((a,b)=>a-b);
assert.ok(Math.abs(centers[0]+1.5)<1e-6);
assert.ok(Math.abs(centers[1]-11)<1e-6);
console.log('OBJ package export/import round-trip tests passed.');
