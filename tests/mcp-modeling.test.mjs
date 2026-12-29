import assert from 'node:assert/strict';
import { onRequest } from '../functions/mcp.js';

const mesh={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1],faceColors:['#ff0000','#00ff00'],vertexCount:4,triangleCount:2};
const scene=[{id:'mesh-1',name:'EditableQuad',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{customMeshData:structuredClone(mesh)}}];
let sceneJson=JSON.stringify(scene);
const db={prepare(sql){return{bind(...values){return{
 first:async()=>sql.includes('FROM project_tokens')?{token_id:'ci-modeling-token'}:sql.includes('SELECT scene_json')?{scene_json:sceneJson}:null,
 run:async()=>{if(sql.includes('UPDATE scenes SET scene_json'))sceneJson=values[0];return{success:true}}
}}}}};
const env={RADINVFX_DB:db},endpoint='https://fx.test/mcp';
const headers={Authorization:'Bearer '+'x'.repeat(48),'content-type':'application/json'};
const init=await onRequest({request:new Request(endpoint,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'modeling-ci',version:'1'}}})}),env});
assert.equal(init.status,200);
async function call(method,params={}){const response=await onRequest({request:new Request(endpoint,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});const body=await response.json();assert.equal(response.status,200);assert.ok(!body.error,body.error?.message);return body.result}
async function tool(name,args={}){const result=await call('tools/call',{name,arguments:args});return JSON.parse(result.content[0].text)}
const listed=await call('tools/list');
assert.ok(listed.tools.some(x=>x.name==='modeling_sculpt_asset'),'AI organic sculpt asset builder is exposed through MCP');
assert.ok(listed.tools.some(x=>x.name==='modeling_run_python'),'restricted Python modeling scripts are exposed through MCP');
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,engine:'radinVFX Python modeling sandbox',object_count:1,shape_count:1,objects:[{name:'Python Generated Sphere',color:'#b8b8c8',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],detail:16,shapes:[{type:'ellipsoid',at:[0,0,0],size:[1,1,1]}]}],printed:['script ran'],sandbox:{network:false,filesystem:false}}),{status:200,headers:{'content-type':'application/json'}});
const pythonModel=await tool('modeling_run_python',{code:'part("Python Generated Sphere")'});
globalThis.fetch=originalFetch;
assert.equal(pythonModel.object_count,1);
assert.ok(pythonModel.vertices>100);
assert.ok(pythonModel.triangles>100);
assert.equal(pythonModel.sandbox.network,false);
const pythonObject=JSON.parse(sceneJson).find(o=>o.name==='Python Generated Sphere');
assert.ok(pythonObject?.properties?.pythonGenerated,'Python script output is converted into a saved editable mesh');

const sculpt=await tool('modeling_sculpt_asset',{name:'Kitsune Body',detail:16,objects:[{name:'Kitsune Torso',color:'#c7c9d2',shapes:[{type:'ellipsoid',at:[0,0,0],size:[2,1.3,1],blend:.2,color:'#c7c9d2'},{type:'ellipsoid',at:[0,.55,-.55],size:[.8,.7,.8],blend:.15,color:'#f1f0e9'},{type:'capsule',at:[0,.35,-.8],to:[0,.2,-1.3],radius:.2,end_radius:.08,color:'#20202a'}]}]});
assert.equal(sculpt.object_count,1);assert.ok(sculpt.vertices>100);assert.ok(sculpt.triangles>100);assert.equal(sculpt.geometry_mode,'smooth-implicit-surface');
const sculpted=JSON.parse(sceneJson).find(o=>o.name==='Kitsune Torso');assert.ok(sculpted?.properties?.customMeshData?.indices?.length>0,'AI sculpt writes editable geometry into the project scene');assert.ok(sculpted.properties.customMeshData.blockified===undefined,'organic sculpt never creates LEGO block conversion metadata');
let current;
assert.ok(listed.tools.some(x=>x.name==='modeling_mesh_edit_edge'),'edge editor is exposed over MCP');
for (const name of ['modeling_uv_generate','modeling_uv_transform','modeling_uv_get']) {
 assert.ok(listed.tools.some(x=>x.name===name), name+' is exposed over MCP');
}
let uvResult=await tool('modeling_uv_generate',{id:'mesh-1',projection:'planar',axis:'z',padding:.02});
assert.equal(uvResult.uvCount,4);
current=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.equal(current.uvs.length,current.positions.length/3*2,'UV projection stores two coordinates per vertex');
assert.equal(current.indices.length,mesh.indices.length,'UV generation preserves mesh topology');
const uvBefore=current.uvs.slice();
uvResult=await tool('modeling_uv_transform',{id:'mesh-1',scale:[.5,.5],rotation:90,offset:[.1,.05]});
assert.equal(uvResult.uvCount,4);
current=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.notDeepEqual(current.uvs,uvBefore,'UV transform changes stored UV coordinates');
const uvPage=await tool('modeling_uv_get',{id:'mesh-1',offset:1,limit:2});
assert.equal(uvPage.total,4);
assert.equal(uvPage.coordinates.length,2);
assert.equal(uvPage.coordinates[0].vertex,1);

const islandMesh={positions:[0,0,0,1,0,0,1,1,0,0,1,0,3,0,0,4,0,0,4,1,0,3,1,0],indices:[0,1,2,0,2,3,4,5,6,4,6,7],uvs:[0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],vertexCount:8,triangleCount:4};
sceneJson=JSON.stringify([...JSON.parse(sceneJson),{id:'island-1',name:'IslandTest',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{customMeshData:structuredClone(islandMesh)}}]);
const islandReport=await tool('modeling_uv_islands',{id:'island-1'});
assert.equal(islandReport.islandCount,2);
const packed=await tool('modeling_uv_pack',{id:'island-1',padding:.02});
assert.equal(packed.islandCount,2);assert.equal(packed.placements.length,2);
const packedData=JSON.parse(sceneJson).find(x=>x.id==='island-1').properties.customMeshData;
assert.equal(packedData.uvs.length,islandMesh.uvs.length);
assert.ok(packedData.uvs.every(v=>v>=0&&v<=1));
const seamMesh={positions:[1,0,0,0,0,1,-1,0,0,0,0,-1],indices:[0,1,2,0,2,3],uvs:[.98,.5,.02,.5,.04,.5,.96,.5],faceColors:['#112233','#445566'],vertexCount:4,triangleCount:2};
sceneJson=JSON.stringify([...JSON.parse(sceneJson),{id:'seam-1',name:'SeamTest',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{customMeshData:structuredClone(seamMesh)}}]);
assert.ok(listed.tools.some(x=>x.name==='modeling_uv_split_seams'),'seam splitting is exposed over MCP');
const seamResult=await tool('modeling_uv_split_seams',{id:'seam-1'});
assert.equal(seamResult.splitTriangles,2);
assert.equal(seamResult.splitVertices,2);
const seamData=JSON.parse(sceneJson).find(x=>x.id==='seam-1').properties.customMeshData;
assert.equal(seamData.indices.length,seamMesh.indices.length,'seam split preserves triangle count');
assert.equal(seamData.faceColors.length,seamMesh.faceColors.length,'seam split preserves per-face colors');
for(let f=0;f<seamData.indices.length;f+=3){const us=seamData.indices.slice(f,f+3).map(v=>seamData.uvs[v*2]);assert.ok(Math.max(...us)-Math.min(...us)<=.5+1e-9,'each seam-corrected triangle has continuous U coordinates')}
let result=await tool('modeling_mesh_edit_edge',{id:'mesh-1',vertex_a:0,vertex_b:2,operation:'split'});
assert.equal(result.vertices,5);
assert.equal(result.triangles,4);
current=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.equal(current.uvs.length,current.positions.length/3*2,'split preserves valid UVs');
assert.equal(current.faceColors.length,current.indices.length/3,'split preserves face colors per generated triangle');
result=await tool('modeling_mesh_edit_edge',{id:'mesh-1',vertex_a:0,vertex_b:4,operation:'move',delta:[0,0,1]});
assert.equal(result.operation,'move');
current=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.equal(current.positions[2],1,'moving an edge changes the actual stored geometry');
result=await tool('modeling_mesh_edit_edge',{id:'mesh-1',vertex_a:0,vertex_b:4,operation:'collapse'});
assert.equal(result.vertices,4);
assert.ok(result.triangles>=1);
current=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.equal(current.uvs.length,current.positions.length/3*2,'collapse keeps UV buffer aligned');
assert.equal(current.faceColors.length,current.indices.length/3,'collapse keeps face colors aligned');
const graph={version:1,output:'out',nodes:[
 {id:'base',type:'RGB',value:'#12abef',inputs:{}},{id:'rough',type:'Value',value:.3,inputs:{}},{id:'metal',type:'Value',value:.7,inputs:{}},
 {id:'shader',type:'Principled',inputs:{baseColor:{node:'base'},roughness:{node:'rough'},metalness:{node:'metal'}}},
 {id:'out',type:'Output',inputs:{surface:{node:'shader'}}}
]};
const graphSet=await tool('modeling_material_graph_set',{id:'mesh-1',graph});
assert.equal(graphSet.valid,true);assert.equal(graphSet.surface.baseColor,'#12abef');
const graphGet=await tool('modeling_material_graph_get',{id:'mesh-1'});
assert.equal(graphGet.graph.nodes.length,5);
const materialResult=await tool('modeling_set_material',{id:'mesh-1',material:'Standard',roughness:.22,metalness:.8,clearcoat:.65,clearcoatRoughness:.12,transmission:.3,ior:1.52,sheen:.4,sheenColor:'#aabbcc',sheenRoughness:.25,envMapIntensity:1.4,wireframe:false,flatShading:true,doubleSided:true});
current=JSON.parse(sceneJson)[0].properties;
assert.equal(current.materialPreset,'Standard');assert.equal(current.clearcoat,.65);assert.equal(current.transmission,.3);assert.equal(current.ior,1.52);assert.equal(current.sheen,.4);assert.equal(current.sheenColor,'#aabbcc');assert.equal(current.flatShading,true);

sceneJson=JSON.stringify([...JSON.parse(sceneJson),{id:'rig-1',name:'RigMesh',className:'MeshPart',position:[0,0,0],rotation:[0,0,0],size:[1,1,1],properties:{customMeshData:structuredClone(mesh)}}]);
const bones=[{id:'root',name:'Root',position:[0,0,0],rotation:[0,0,0,1]},{id:'child',name:'Child',parent:'root',position:[0,1,0],rotation:[0,0,0,1]}];
assert.ok(listed.tools.some(x=>x.name==='modeling_rig_paint_weights'),'radial bone weight painting is exposed over MCP');
const rigCreated=await tool('modeling_rig_create',{id:'rig-1',bones});
assert.equal(rigCreated.valid,true);assert.equal(rigCreated.bones,2);assert.equal(rigCreated.weightedVertices,4);
const rigWeights=[[{boneId:'root',weight:1}],[{boneId:'child',weight:1}],[{boneId:'child',weight:1}],[{boneId:'root',weight:1}]];
const rigSet=await tool('modeling_rig_set_weights',{id:'rig-1',weights:rigWeights});
assert.equal(rigSet.vertices,4);
const painted=await tool('modeling_rig_paint_weights',{id:'rig-1',bone_id:'child',center:[0,0,0],radius:2,strength:.8,weight:.9,mode:'replace'});
assert.equal(painted.boneId,'child');assert.ok(painted.affected>0);assert.ok(painted.maxInfluences<=4);
const rigSkin=await tool('modeling_rig_skin',{id:'rig-1',pose:{child:{rotation:[0,0,Math.sin(Math.PI/4),Math.cos(Math.PI/4)]}}});
assert.equal(rigSkin.skinned,true);assert.equal(rigSkin.vertices,4);
const rigGet=await tool('modeling_rig_get',{id:'rig-1'});
assert.equal(rigGet.rig.bones.length,2);assert.ok(rigGet.pose.child);
const ik=await tool('modeling_rig_ik_solve',{root:[0,0,0],target:[1,1,0],upperLength:1,lowerLength:1,pole:[0,0,1]});
assert.equal(ik.reachable,true);assert.ok(Math.abs(Math.hypot(...ik.joint)-1)<1e-6);
assert.ok(listed.tools.some(x=>x.name==='modeling_rig_skin'),'skeletal skinning is exposed over MCP');
const invalid=await onRequest({request:new Request(endpoint,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'modeling_mesh_edit_edge',arguments:{id:'mesh-1',vertex_a:0,vertex_b:99,operation:'split'}}})}),env});
const invalidBody=await invalid.json();
assert.ok(invalidBody.result?.isError||invalidBody.error,'invalid edge selection is reported instead of mutating the mesh');
console.log('radinVFX MCP modeling tests passed: edge split, move, collapse, UV/color preservation and invalid selection handling.');
