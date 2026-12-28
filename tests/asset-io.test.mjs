import assert from 'node:assert/strict';
import * as T from 'three';
import { sceneToRadinObjects, validateImportedGeometry, import3DAssetFiles, extractZipModelFiles, retargetSourceAnimations, resolveRobloxMeshAssets } from '../src/asset-io.js';
import { packGlb, buildPortableGlb } from '../src/export/portable-formats.js';
import { createStoredZip } from '../src/export/roblox/roblox-package.js';
import { validateRig } from '../src/rigging-engine.js';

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

// Skinned FBX/glTF geometry must retain a real editable bind-pose rig and normalized vertex weights.
const skinRoot = new T.Group();
const rootBone = new T.Bone(); rootBone.name = 'Root'; skinRoot.add(rootBone);
const spineBone = new T.Bone(); spineBone.name = 'Spine'; spineBone.position.set(0, 1, 0); rootBone.add(spineBone);
const skinGeometry = new T.BufferGeometry();
skinGeometry.setAttribute('position', new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
skinGeometry.setAttribute('skinIndex', new T.Uint16BufferAttribute([0,0,0,0, 1,0,0,0, 1,0,0,0], 4));
skinGeometry.setAttribute('skinWeight', new T.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0], 4));
skinGeometry.setIndex([0,1,2]);
const skinMesh = new T.SkinnedMesh(skinGeometry, new T.MeshStandardMaterial());
skinRoot.add(skinMesh);
skinRoot.updateMatrixWorld(true);
skinMesh.bind(new T.Skeleton([rootBone, spineBone]));
skinRoot.updateMatrixWorld(true);
const skinnedImport = sceneToRadinObjects(skinRoot, { format: 'gltf' });
const importedSkin = skinnedImport.objects[0].properties.rigData;
assert.ok(importedSkin, 'skinned mesh must include rigData');
assert.equal(importedSkin.bones.length, 2);
assert.equal(importedSkin.bones[1].parent, importedSkin.bones[0].id);
assert.equal(importedSkin.weights.length, 3);
assert.ok(importedSkin.weights.every(row => Math.abs(row.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-8));
assert.equal(validateRig(importedSkin, 3).valid, true);
assert.equal(importedSkin.restPositions.length, 9);
const sourceClip=new T.AnimationClip('Spine Turn',1,[
  new T.QuaternionKeyframeTrack('Spine.quaternion',[0,1],[0,0,0,1,0,0,Math.sin(.5),Math.cos(.5)]),
  new T.VectorKeyframeTrack('Spine.position',[0,1],[0,1,0,0,2,0])
]);
const retargeted=retargetSourceAnimations(skinnedImport.objects,[sourceClip]);
const rigTrack=retargeted.timelineTracks[skinnedImport.objects[0].id];
assert.equal(retargeted.retargeted,1);
assert.equal(retargeted.clipName,'Spine Turn');
assert.equal(rigTrack.length,2);
const spineId=importedSkin.bones.find(bone=>bone.name==='Spine').id;
assert.ok(Math.abs(rigTrack[1].rigPose[spineId].rotation[2]-Math.sin(.5))<1e-5);
assert.deepEqual(rigTrack[1].rigPose[spineId].translation,[0,1,0]);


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
const riggedGlb=buildPortableGlb([{id:'rigged-roundtrip',name:'Rigged Roundtrip',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:'#ffffff',properties:{customMeshData:{positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]},rigData:{bones:[{id:'root',name:'Root',parent:null,position:[0,0,0],rotation:[0,0,0,1]},{id:'spine',name:'Spine',parent:'root',position:[0,1,0],rotation:[0,0,0,1]}],weights:[[{boneId:'root',weight:1}],[{boneId:'spine',weight:1}],[{boneId:'spine',weight:.6},{boneId:'root',weight:.4}]]}}}]);
const riggedFile=new File([riggedGlb.bytes],'rigged-roundtrip.glb',{type:'model/gltf-binary'});
const riggedImported=await import3DAssetFiles([riggedFile]);
const riggedData=riggedImported.objects[0].properties.rigData;
assert.ok(riggedData,'GLB export/import round trip preserves the editable rig');
assert.equal(riggedData.bones.length,2);
assert.equal(riggedData.weights.length,3);
assert.ok(riggedData.weights.every(row=>Math.abs(row.reduce((sum,item)=>sum+item.weight,0)-1)<1e-6));


console.log('Asset import and portable GLB tests passed.');


const robloxFileMesh=new File([new TextEncoder().encode('version 1.00\n1\n[2,4,6][0,1,0][0.5,0.25,0] [0,0,0][0,1,0][0,0,0] [2,0,0][0,1,0][1,0,0]')],'legacy.mesh',{type:'application/octet-stream'});
const robloxMeshImport=await import3DAssetFiles([robloxFileMesh]);
assert.equal(robloxMeshImport.format,'mesh');
assert.equal(robloxMeshImport.meshVersion,'1.00');
assert.equal(robloxMeshImport.objects.length,1);
assert.deepEqual(robloxMeshImport.objects[0].properties.customMeshData.positions.slice(0,3),[1,2,3]);
const meshBytes=new TextEncoder().encode('version 1.00\\n1\\n[2,4,6][0,1,0][0.5,0.25,0] [0,0,0][0,1,0][0,0,0] [2,0,0][0,1,0][1,0,0]');
let remoteFetches=0;
const remoteObjects=[{id:'remote-a',name:'Remote A',className:'MeshPart',size:[4,6,8],properties:{meshId:'rbxassetid://987654',meshSize:[2,2,2]}},{id:'remote-b',name:'Remote B',className:'MeshPart',size:[2,2,2],properties:{meshId:'987654',meshSize:[2,2,2]}}];
const remoteResult=await resolveRobloxMeshAssets(remoteObjects,{endpoint:'https://example.test/api/roblox-mesh',fetchImpl:async url=>{remoteFetches++;assert.match(String(url),/id=987654/);return new Response(meshBytes,{status:200,headers:{'content-type':'application/octet-stream','content-length':String(meshBytes.length)}})}});
assert.equal(remoteFetches,1,'repeated Roblox MeshIds are downloaded once per import');
assert.equal(remoteResult.resolved,2);
assert.deepEqual(remoteObjects[0].properties.customMeshData.positions.slice(0,3),[2,6,12],'MeshPart source vertices are scaled by Size / MeshSize');
assert.deepEqual(remoteObjects[0].size,[1,1,1]);

