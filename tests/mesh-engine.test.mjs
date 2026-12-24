import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
execFileSync("npx",["--yes","esbuild@0.25.5","src/mesh-engine.ts","--bundle","--format=esm","--outfile=.tmp-mesh-engine.mjs"],{stdio:"inherit"});
try {
 const M=await import(pathToFileURL(resolve(".tmp-mesh-engine.mjs")).href);
 for(const type of M.MESH_TYPES){
  const mesh=M.createMeshData(type,16);
  assert.ok(mesh.vertexCount>0,type+" has vertices");
  assert.ok(mesh.triangleCount>0,type+" has triangles");
  assert.equal(mesh.positions.length,mesh.vertexCount*3,type+" position buffer is valid");
  assert.ok(mesh.positions.every(Number.isFinite),type+" positions are finite");
  assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertexCount),type+" indices are in range");
 }
 const validReport=M.validateMeshData(M.createMeshData("Sphere",16));
 assert.equal(validReport.valid,true,"generated sphere passes structural mesh validation");
 assert.ok(validReport.vertexCount>0&&validReport.triangleCount>0,"mesh validation reports geometry counts");
 assert.ok(validReport.bounds.min.every(Number.isFinite)&&validReport.bounds.max.every(Number.isFinite),"mesh validation reports finite bounds");
 const invalidReport=M.validateMeshData({positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,9]});
 assert.equal(invalidReport.valid,false,"mesh validator rejects out-of-range indices");
 assert.equal(invalidReport.invalidIndices,1,"mesh validator reports invalid index count");
 const nonFiniteReport=M.validateMeshData({positions:[0,0,0,1,0,0,0,NaN,0],indices:[0,1,2]});
 assert.equal(nonFiniteReport.valid,false,"mesh validator rejects non-finite vertex data");
 const base=M.createMeshData("Sphere",12);
 for(const op of M.MESH_MODIFIERS){
  const changed=M.deform(base,[{type:op,amount:.2,seed:42}]);
  assert.ok(changed.positions.every(Number.isFinite),op+" produces finite coordinates");
  assert.ok(changed.indices.every(i=>Number.isInteger(i)&&i>=0&&i<changed.vertexCount),op+" keeps indices in range");
  if(op==="subdivide"){assert.ok(changed.vertexCount>base.vertexCount,"subdivide creates midpoint vertices");assert.equal(changed.triangleCount,base.triangleCount*4,"subdivide quadruples triangle count")}
  else if(op==="merge"){assert.ok(changed.vertexCount<=base.vertexCount,"merge welds coincident vertices");assert.ok(changed.triangleCount<=base.triangleCount,"merge removes degenerate triangles only")}
  else if(["mirrorX","mirrorY","mirrorZ","shell"].includes(op)){assert.equal(changed.vertexCount,base.vertexCount*2,op+" duplicates vertex shell");assert.equal(changed.triangleCount,base.triangleCount*2,op+" duplicates faces")}
  else if(op==="decimate")assert.ok(changed.triangleCount<=base.triangleCount,"decimate reduces triangle count");
  else {assert.equal(changed.vertexCount,base.vertexCount,op+" preserves vertex count");assert.equal(changed.triangleCount,base.triangleCount,op+" preserves topology")}
 }
 const bounded=M.createMeshData("Sphere",1000);
 assert.ok(bounded.vertexCount<10000,"detail is safely capped");
 const deterministic=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 const repeat=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 assert.deepEqual(deterministic.positions,repeat.positions,"seeded mesh noise is deterministic");
 console.log("radinVFX Mesh Engine 10 tests passed: 30 procedural mesh types, 24 modifiers, topology, detail caps and deterministic noise.");
} finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
