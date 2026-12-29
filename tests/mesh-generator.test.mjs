import assert from 'node:assert/strict';
import {createMeshData,MESH_TYPES,validateMesh} from '../mcp/mesh-generator.js';
for(const type of MESH_TYPES){const mesh=createMeshData(type,12),stats=validateMesh(mesh);assert.ok(stats.vertices>=3,type+' vertices');assert.ok(stats.triangles>=1,type+' triangles');assert.equal(stats.uvCoordinates,mesh.uvs.length/2,type+' UVs');}
assert.throws(()=>validateMesh({positions:[0,0,0],indices:[0,1,2]}),/geometry validation/);
const parametric=createMeshData('Torus',24,{segments:40,rings:10,thickness:.12});assert.equal(parametric.vertexCount,41*11,'MCP torus supports segment, ring and thickness options');
const torus=createMeshData('Torus',16);assert.ok(torus.uvs.length>0);assert.ok(torus.indices.every(i=>i<torus.positions.length/3));
assert.equal(torus.blockified,undefined,'generated torus keeps its continuous surface without voxelization or studs');
assert.equal(torus.studCount,undefined,'generated torus has no LEGO studs');
assert.equal(torus.uvs.length,torus.positions.length/3*2,'continuous mesh keeps per-vertex UVs');
const cube=createMeshData('Cube',12);assert.equal(cube.studCount,undefined,'cube has no LEGO studs');
console.log('Procedural MCP mesh generator tests passed for '+MESH_TYPES.length+' mesh types.');
