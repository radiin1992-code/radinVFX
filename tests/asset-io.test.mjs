import assert from 'node:assert/strict';
import * as T from 'three';
import { sceneToRadinObjects, validateImportedGeometry, import3DAssetFiles, extractZipModelFiles } from '../src/asset-io.js';
import { packGlb, buildPortableGlb } from '../src/export/portable-formats.js';
import { createStoredZip } from '../src/export/roblox/roblox-package.js';

const valid = validateImportedGeometry([0,0,0,1,0,0,0,1,0],[0,1,2]);
assert.equal(valid.valid,true);
assert.equal(validateImportedGeometry([0,0,0],[0,1,2]).valid,false);
assert.equal(validateImportedGeometry([0,0,0,1,0,0,0,1,0],[0,1,9]).valid,false);

const root = new T.Group();
const mesh = new T.Mesh(new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(1,0,0),new T.Vector3(0,1,0)]),new T.MeshStandardMaterial({color:0x33aa77,roughness:.4}));
mesh.geometry.setIndex([0,1,2]);
mesh.position.set(2,3,4); root.add(mesh);
const converted = sceneToRadinObjects(root,{format:'test'});
assert.equal(converted.objects.length,1);
assert.deepEqual(converted.objects[0].position,[2.5,3.5,4]);
assert.equal(converted.objects[0].properties.roughness,.4);
assert.equal(converted.objects[0].properties.customMeshData.indices.length,3);
assert.equal(converted.objects[0].properties.proceduralType,'ImportedMesh');

const obj = new File(['o Triangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'],'triangle.obj',{type:'text/plain'});
const imported = await import3DAssetFiles([obj]);
assert.equal(imported.objects.length,1);
assert.equal(imported.stats.triangles,1);
const zipBytes = createStoredZip([{name:'scene/triangle.obj',data:'o Zipped\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'}]);
const zipped = new File([zipBytes],'triangle-bundle.zip',{type:'application/zip'});
const zipImported = await import3DAssetFiles([zipped]);
assert.equal(zipImported.stats.meshes,1);
assert.equal(zipImported.stats.triangles,1);
const multiObj = 'o First\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\no Second\nv 2 0 0\nv 3 0 0\nv 2 1 0\nf 4 5 6\n';
const multiZip = new File([createStoredZip([{name:'scene.obj',data:multiObj}])],'multi-scene.zip',{type:'application/zip'});
const multiImported = await import3DAssetFiles([multiZip]);
assert.equal(multiImported.stats.meshes,2);
assert.equal(multiImported.stats.triangles,2);
const robloxXml='<roblox version="4"><Item class="Model" referent="RBX_TEST"><Properties><string name="Name">Bundled</string></Properties></Item></roblox>';
const robloxZip=new File([createStoredZip([{name:'model/model.rbxmx',data:robloxXml},{name:'manifest.json',data:'{}'}])],'roblox-assets.zip',{type:'application/zip'});
const extracted=await extractZipModelFiles(robloxZip);
assert.equal(extracted.length,2);
assert.equal(extracted.find(file=>file.name.endsWith('.rbxmx')).name,'model/model.rbxmx');
assert.equal(await extracted.find(file=>file.name.endsWith('.rbxmx')).text(),robloxXml);


const gltf={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],buffers:[{byteLength:4,uri:'data:application/octet-stream;base64,AQIDBA=='}],bufferViews:[],accessors:[]};
const glb=packGlb(gltf);
assert.equal(new DataView(glb.buffer).getUint32(0,true),0x46546c67);
assert.equal(new DataView(glb.buffer).getUint32(4,true),2);
assert.equal(new DataView(glb.buffer).getUint32(8,true),glb.length);
assert.equal(new DataView(glb.buffer).getUint32(12,true)%4,0);
const roundtrip = buildPortableGlb([{id:'roundtrip',name:'Triangle',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:'#55aa88',properties:{customMeshData:{positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],blockified:true}}}]);
const roundtripFile = new File([roundtrip.bytes],'roundtrip.glb',{type:'model/gltf-binary'});
const roundtripImport = await import3DAssetFiles([roundtripFile]);
assert.equal(roundtripImport.stats.meshes,1);
assert.equal(roundtripImport.stats.triangles,1);

console.log('Asset import and portable GLB tests passed.');
