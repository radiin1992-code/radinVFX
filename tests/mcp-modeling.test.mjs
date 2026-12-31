import assert from 'node:assert/strict';
import { onRequest } from '../functions/mcp.js';

let sceneJson=JSON.stringify([{
  id:'mesh-uv-1',name:'UV Test Mesh',className:'MeshPart',
  properties:{customMeshData:{
    positions:[-2,1,0, 2,1,0, -2,5,0, 2,5,0],
    indices:[0,1,2,1,3,2],vertexCount:4,triangleCount:2,
    faceColors:['#ff0000','#00ff00'],blockified:true,blockCount:1,studCount:1
  }}
}]);
const db={
  prepare(sql){return{bind(...values){return{
    first:async()=>{
      if(sql.includes('FROM project_tokens'))return{token_id:'ci-modeling-token'};
      if(sql.includes('SELECT scene_json'))return{scene_json:sceneJson,updated_at:1};
      return null;
    },
    run:async()=>{
      if(sql.includes('UPDATE scenes SET scene_json'))sceneJson=values[0];
      return{success:true};
    }
  }}}}
};
const env={RADINVFX_DB:db},endpoint='https://fx.test/mcp',auth='Bearer '+'x'.repeat(48);
const init=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:auth,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'UV CI',version:'1.0'}}})}),env});
assert.equal(init.status,200);
async function call(method,params={},allowError=false){
 const response=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:auth,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});
 const body=await response.json();assert.equal(response.status,200);if(allowError&&body.error)return{jsonRpcError:body.error};assert.ok(!body.error,body.error?.message);return body.result;
}
const list=await call('tools/list');
assert.ok(list.tools.some(t=>t.name==='modeling_mesh_generate_uv'),'MCP exposes mesh UV projection');
const result=JSON.parse((await call('tools/call',{name:'modeling_mesh_generate_uv',arguments:{id:'mesh-uv-1',projection:'planarXY'}})).content[0].text);
assert.equal(result.seam_safe,true);
assert.equal(result.vertices,6);
assert.equal(result.triangles,2);
assert.equal(result.uv_coordinates,6);
const saved=JSON.parse(sceneJson)[0].properties.customMeshData;
assert.deepEqual(saved.indices,[0,1,2,3,4,5]);
assert.deepEqual(saved.uvs,[0,0,1,0,0,1,1,0,1,1,0,1]);
assert.deepEqual(saved.faceColors,['#ff0000','#00ff00'],'per-face colors survive UV seam splitting');
assert.equal(saved.blockified,false,'block metadata is invalidated after topology changes');
const invalid=await call('tools/call',{name:'modeling_mesh_generate_uv',arguments:{id:'mesh-uv-1',projection:'spherical'}},true);
assert.match(invalid.jsonRpcError?.message||'',/Unsupported UV projection/,'unsupported projections are rejected');

const toolNames=(await call('tools/list')).tools.map(t=>t.name);
assert.ok(toolNames.includes('modeling_mesh_topology'),'MCP exposes indexed topology editing');
assert.ok(toolNames.includes('modeling_mesh_analyze'),'MCP exposes mesh topology diagnostics');
await call('tools/call',{name:'modeling_mesh_set_geometry',arguments:{id:'mesh-uv-1',positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3]}});
const topology=JSON.parse((await call('tools/call',{name:'modeling_mesh_analyze',arguments:{id:'mesh-uv-1'}})).content[0].text);
assert.equal(topology.vertices,4);assert.equal(topology.faces,2);assert.equal(topology.boundaryEdges,4);assert.equal(topology.boundaryLoops,1);assert.equal(topology.watertight,false);

await call('tools/call',{name:'modeling_mesh_set_geometry',arguments:{id:'mesh-uv-1',positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1]}});
const cut=JSON.parse((await call('tools/call',{name:'modeling_mesh_topology',arguments:{id:'mesh-uv-1',operation:'loop_cut',edges:[[0,2]],factor:.5}})).content[0].text);
assert.equal(cut.vertices,5);assert.equal(cut.triangles,4);
await call('tools/call',{name:'modeling_mesh_set_geometry',arguments:{id:'mesh-uv-1',positions:[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],indices:[0,2,1,0,3,2,4,5,6,4,6,7]}});
const bridge=JSON.parse((await call('tools/call',{name:'modeling_mesh_topology',arguments:{id:'mesh-uv-1',operation:'bridge',loop_a:[0,1,2,3],loop_b:[4,5,6,7]}})).content[0].text);
assert.equal(bridge.triangles,12);
await call('tools/call',{name:'modeling_mesh_set_geometry',arguments:{id:'mesh-uv-1',positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3]}});
const bevel=JSON.parse((await call('tools/call',{name:'modeling_mesh_topology',arguments:{id:'mesh-uv-1',operation:'bevel',edge:[0,2],factor:.2}})).content[0].text);
assert.equal(bevel.vertices,8);assert.equal(bevel.triangles,4);
console.log('MCP modeling UV projection tests passed.');
