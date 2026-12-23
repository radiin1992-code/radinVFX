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
 const base=M.createMeshData("Sphere",12);
 for(const op of M.MESH_MODIFIERS){
  const changed=M.deform(base,[{type:op,amount:.2,seed:42}]);
  if(op==="subdivide") assert.ok(changed.vertexCount>base.vertexCount,"subdivide creates midpoint vertices");\n  else if(op==="merge") assert.ok(changed.vertexCount<=base.vertexCount,"merge welds coincident vertices");\n  else assert.equal(changed.vertexCount,base.vertexCount,op+" preserves vertex count");
  if(op==="subdivide") assert.equal(changed.triangleCount,base.triangleCount*4,"subdivide quadruples triangle count");
  else if(op==="merge") assert.ok(changed.triangleCount<=base.triangleCount,"merge removes degenerate triangles only");
  else assert.equal(changed.triangleCount,base.triangleCount,op+" preserves topology");
  assert.ok(changed.positions.every(Number.isFinite),op+" produces finite coordinates");
 }
 const bounded=M.createMeshData("Sphere",1000);
 assert.ok(bounded.vertexCount<10000,"detail is safely capped");
 const deterministic=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 const repeat=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 assert.deepEqual(deterministic.positions,repeat.positions,"seeded mesh noise is deterministic");
 console.log("radinVFX mesh engine tests passed: 18 procedural mesh types, topology, modifier pipeline, detail caps and deterministic noise.");
} finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
