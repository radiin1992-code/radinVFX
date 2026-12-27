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
assert.ok(listed.tools.some(x=>x.name==='modeling_mesh_edit_edge'),'edge editor is exposed over MCP');
let result=await tool('modeling_mesh_edit_edge',{id:'mesh-1',vertex_a:0,vertex_b:2,operation:'split'});
assert.equal(result.vertices,5);
assert.equal(result.triangles,4);
let current=JSON.parse(sceneJson)[0].properties.customMeshData;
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
const invalid=await onRequest({request:new Request(endpoint,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'modeling_mesh_edit_edge',arguments:{id:'mesh-1',vertex_a:0,vertex_b:99,operation:'split'}}})}),env});
const invalidBody=await invalid.json();
assert.ok(invalidBody.result?.isError||invalidBody.error,'invalid edge selection is reported instead of mutating the mesh');
console.log('radinVFX MCP modeling tests passed: edge split, move, collapse, UV/color preservation and invalid selection handling.');
