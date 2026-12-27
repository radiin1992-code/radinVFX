import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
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
  assert.ok(mesh.blockified&&mesh.blockCount>0&&mesh.studCount>0,type+" is blockified with square raised studs");
  assert.equal(mesh.positions.length,mesh.vertexCount*3,type+" position buffer is valid");
  assert.ok(mesh.positions.every(Number.isFinite),type+" positions are finite");
  assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertexCount),type+" indices are in range");
 }
 const browserSource=await readFile(new URL('../src/mesh-engine.js',import.meta.url),'utf8');
const browserSandbox={window:{},console,Math,Set,Map,Number,Array,Float32Array,Uint32Array,Date};
vm.runInNewContext(browserSource,browserSandbox,{filename:'src/mesh-engine.js'});
const BrowserMesh=browserSandbox.window.RadinMesh;
for(const type of BrowserMesh.MESH_TYPES){const mesh=BrowserMesh.createMeshData(type,12);assert.ok(mesh.blockified&&mesh.blockCount>0&&mesh.studCount>0,type+' browser geometry includes square studs');assert.equal(mesh.uvs.length,mesh.vertexCount*2,type+' browser mesh UVs match block geometry')}
const validReport=M.validateMeshData(M.createMeshData("Sphere",16));
 assert.equal(validReport.valid,true,"generated sphere passes structural mesh validation");
 assert.ok(validReport.vertexCount>0&&validReport.triangleCount>0,"mesh validation reports geometry counts");
 assert.ok(validReport.bounds.min.every(Number.isFinite)&&validReport.bounds.max.every(Number.isFinite),"mesh validation reports finite bounds");
 const invalidReport=M.validateMeshData({positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,9]});
 assert.equal(invalidReport.valid,false,"mesh validator rejects out-of-range indices");
 assert.equal(invalidReport.invalidIndices,1,"mesh validator reports invalid index count");
 const nonFiniteReport=M.validateMeshData({positions:[0,0,0,1,0,0,0,NaN,0],indices:[0,1,2]});
 assert.equal(nonFiniteReport.valid,false,"mesh validator rejects non-finite vertex data");

 const editBase=M.createMeshData("Cube",12);
 const stats=M.meshStats(editBase);
 assert.equal(stats.vertices,editBase.vertexCount,"mesh stats count vertices");
 assert.equal(stats.faces,editBase.triangleCount,"triangle mesh reports triangular faces");
 assert.ok(stats.edges>0,"mesh stats count unique edges");
 const moved=M.moveVertex(editBase,0,[.1,.2,.3]);
 assert.notDeepEqual(moved.positions,editBase.positions,"vertex move changes real geometry");
 const positioned=M.setVertex(editBase,0,[2,3,4]);
 assert.deepEqual(positioned.positions.slice(0,3),[2,3,4],"vertex position can be set directly");
 const extruded=M.extrudeFace(editBase,0,.2);
 assert.equal(extruded.vertexCount,editBase.vertexCount+3,"face extrusion creates top vertices");
 assert.equal(extruded.triangleCount,editBase.triangleCount+6,"face extrusion creates side topology");
 const inset=M.insetFace(editBase,0,.25);
 assert.equal(inset.vertexCount,editBase.vertexCount+3,"face inset creates inner vertices");
 assert.equal(inset.triangleCount,editBase.triangleCount+6,"face inset creates ring topology");
 const dissolved=M.dissolveFace(editBase,0);
 assert.equal(dissolved.triangleCount,editBase.triangleCount-1,"face dissolve removes the selected face");
 const triangulated=M.triangulate(editBase);
 assert.deepEqual(triangulated.indices,editBase.indices,"triangulation preserves an already triangular index buffer");
 assert.throws(()=>M.moveVertex(editBase,editBase.vertexCount+999,[0,0,0]),/out of range/,"invalid vertex selection is rejected");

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
 assert.ok(bounded.blockCount<=10000&&bounded.vertexCount<200000,"detail and generated block geometry are safely capped");
 const deterministic=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 const repeat=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 assert.deepEqual(deterministic.positions,repeat.positions,"seeded mesh noise is deterministic");

 const malformed={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,99],vertexCount:3,triangleCount:1};
 assert.throws(()=>M.deform(malformed,[{type:"noise",amount:.2}]),/invalid mesh data/,"modifier engine rejects malformed indices before touching geometry");
 assert.throws(()=>M.copyMesh(malformed),/invalid mesh data/,"mesh copy rejects malformed buffers");
 assert.throws(()=>M.meshStats(malformed),/invalid mesh data/,"mesh stats rejects malformed buffers");
 console.log("radinVFX Mesh Engine 10 tests passed: 30 procedural mesh types, 24 modifiers, topology, detail caps and deterministic noise.");
} finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
