import assert from 'node:assert/strict';
import {createMeshData,MESH_TYPES,validateMesh} from '../mcp/mesh-generator.js';
for(const type of MESH_TYPES){const mesh=createMeshData(type,12),stats=validateMesh(mesh);assert.ok(stats.vertices>=3,type+' vertices');assert.ok(stats.triangles>=1,type+' triangles');assert.equal(stats.uvCoordinates,mesh.uvs.length/2,type+' UVs');}
assert.throws(()=>validateMesh({positions:[0,0,0],indices:[0,1,2]}),/geometry validation/);
const torus=createMeshData('Torus',16);assert.ok(torus.uvs.length>0);assert.ok(torus.indices.every(i=>i<torus.positions.length/3));
console.log('Procedural MCP mesh generator tests passed for '+MESH_TYPES.length+' mesh types.');
