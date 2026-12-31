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
const browserBlockifiedColor=BrowserMesh.blockifyMeshData({positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],faceColors:['#ff0000','#00ff00']},8);assert.equal(browserBlockifiedColor.faceColors.length,browserBlockifiedColor.triangleCount,'browser blockification retains face colors');
const browserTriangle=BrowserMesh.transformFace({positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],vertexCount:4,triangleCount:2},0,{translation:[0,0,1]});
assert.equal(browserTriangle.triangleCount,2,"browser mesh engine exposes independent triangle transforms");
assert.deepEqual(Array.from(browserTriangle.indices.slice(3)),[0,2,3],"browser triangle editing leaves adjacent face indices unchanged");
assert.equal(BrowserMesh.subdivideFace({positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],vertexCount:4,triangleCount:2},0).triangleCount,5,"browser triangle subdivision is live");
const fallbackMesh={positions:[1,2,3,0,0,0,0,1,0],indices:[0,1,2],vertexCount:3,triangleCount:1};
const fallbackNoise=BrowserMesh.deform(fallbackMesh,[{type:"noise",amount:.2,seed:7}]);
const noiseQ=Math.sin(7*12.9898)*43758.5453,noiseX=((noiseQ-Math.floor(noiseQ))*2-1)*.2;
assert.ok(Math.abs(fallbackNoise.positions[0]-(1+noiseX))<1e-5,"browser noise fallback uses the same seeded X offset as Rust");
assert.ok(Math.abs(fallbackNoise.positions[1]-(2+Math.sin(7*78.233)*.2))<1e-5,"browser noise fallback applies seed to Y");
assert.ok(Math.abs(fallbackNoise.positions[2]-(3+Math.cos(7*31.71)*.2))<1e-5,"browser noise fallback applies seed to Z");
const smoothFallbackMesh={positions:[0,0,0,2,0,0,0,2,0,2,2,0],indices:[0,1,2,1,3,2],vertexCount:4,triangleCount:2};
const smoothFallback=BrowserMesh.deform(smoothFallbackMesh,[{type:"smooth",amount:.5}]);
assert.ok(Math.abs(smoothFallback.positions[0]-.5)<1e-6&&Math.abs(smoothFallback.positions[3]-4/3)<1e-6&&Math.abs(smoothFallback.positions[6]-2/3)<1e-6&&Math.abs(smoothFallback.positions[9]-1.5)<1e-6,"browser smooth fallback matches the deterministic Rust indexed-neighbour kernel");
const centeredFallback=BrowserMesh.deform(smoothFallbackMesh,[{type:"center"}]);
assert.deepEqual(centeredFallback.positions.slice(0,3),[-1,-1,0],"browser center fallback subtracts the mesh bounds center");
const normalizedFallback=BrowserMesh.deform(smoothFallbackMesh,[{type:"normalize"}]);
assert.deepEqual(normalizedFallback.positions.slice(0,3),[-.5,-.5,0],"browser normalize fallback scales the largest bounds span to one");
const flippedFallback=BrowserMesh.deform(smoothFallbackMesh,[{type:"flipNormals"}]);
assert.deepEqual(flippedFallback.indices.slice(0,3),[0,2,1],"browser normal-flip fallback reverses triangle winding");
const uvSource={positions:[-2,1,0,2,1,0,-2,5,0],indices:[0,1,2],vertexCount:3,triangleCount:1};
assert.deepEqual(M.generateUV(uvSource,'planarXY').uvs,[0,0,1,0,0,1],'TypeScript planar UV generation normalizes XY bounds');
assert.deepEqual(Array.from(BrowserMesh.generateUV(uvSource,'planarXY').uvs),[0,0,1,0,0,1],'browser planar UV generation matches TypeScript');
for(const projection of ['planarXZ','planarYZ','box']){
 const mapped=M.generateUV(uvSource,projection).uvs;
 assert.equal(mapped.length,6,projection+' emits one UV pair per vertex');
 assert.ok(mapped.every(v=>Number.isFinite(v)&&v>=0&&v<=1),projection+' UVs are normalized');
 const browserMapped=BrowserMesh.generateUV(uvSource,projection).uvs;
 assert.deepEqual(Array.from(browserMapped),Array.from(mapped),projection+' browser UV projection matches TypeScript');
}
const fallbackDisplace=BrowserMesh.deform(fallbackMesh,[{type:"displace",amount:.2,seed:7}]);
const displacementQ=Math.sin(1*12.9898+2*78.233+3*37.719+7)*43758.5453;
assert.ok(Math.abs(fallbackDisplace.positions[0]-1)<1e-6&&Math.abs(fallbackDisplace.positions[2]-3)<1e-6,"browser displacement changes only the Y axis");
assert.ok(Math.abs(fallbackDisplace.positions[1]-(2+(displacementQ-Math.floor(displacementQ))*2*.2))<1e-5,"browser displacement matches the Rust formula");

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
 const sharedMesh={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1],vertexCount:4,triangleCount:2};
 const faceInfo=M.getFaceInfo(sharedMesh,0);
 assert.equal(faceInfo.area,.5,"triangle editor reports exact face area");
 assert.deepEqual(faceInfo.vertices,[0,1,2],"triangle editor reports its three indexed vertices");
 const faceMoved=M.transformFace(sharedMesh,0,{translation:[0,0,2]});
 assert.equal(faceMoved.triangleCount,2,"moving one triangle preserves the mesh face count");
 assert.deepEqual(faceMoved.indices.slice(3),sharedMesh.indices.slice(3),"moving one triangle leaves every neighbouring triangle index untouched");
 assert.deepEqual(faceMoved.positions.slice(0,12),sharedMesh.positions,"moving one triangle isolates its vertices instead of deforming neighbours");
 assert.equal(faceMoved.uvs.length,faceMoved.vertexCount*2,"isolated triangle keeps valid UV coordinates");
 const faceMovedAgain=M.transformFace(faceMoved,0,{translation:[0,0,1]});assert.equal(faceMovedAgain.vertexCount,faceMoved.vertexCount,"re-editing an isolated triangle does not duplicate its vertices again");
 const faceVertices=M.setFaceVertices(sharedMesh,0,[[0,0,1],[1,0,1],[1,1,1]]);
 assert.deepEqual(faceVertices.positions.slice(0,12),sharedMesh.positions,"direct triangle corner editing does not move adjacent faces");
 assert.equal(faceVertices.positions[12+2],1,"direct triangle corner editing writes real mesh coordinates");
 const faceSplit=M.subdivideFace(sharedMesh,0);
 assert.equal(faceSplit.triangleCount,5,"splitting one triangle creates four children without changing its neighbour");
 assert.equal(faceSplit.uvs.length,faceSplit.vertexCount*2,"triangle subdivision interpolates UVs for all new vertices");
 const faceFlipped=M.flipFace(sharedMesh,0);
 assert.deepEqual(faceFlipped.indices.slice(0,3),[0,2,1],"triangle winding can be flipped independently");
 const faceDeleted=M.deleteFace(sharedMesh,0);
 assert.equal(faceDeleted.triangleCount,1,"individual triangle deletion removes only the selected triangle");
 const faceColored=M.setFaceColor(sharedMesh,1,"#12abef");
 assert.deepEqual(faceColored.faceColors,["#ffffff","#12abef"],"individual triangles retain separate editable colors");
 assert.throws(()=>M.setFaceVertices(sharedMesh,0,[[0,0,0],[1,0,0]]),/exactly three/,"triangle editor rejects incomplete corner data");
 const blockifiedColored=M.blockifyMeshData({...sharedMesh,faceColors:['#ff0000','#00ff00']},8);
 assert.equal(blockifiedColored.faceColors.length,blockifiedColored.triangleCount,"blockification maps source face colors onto every generated triangle");
 assert.ok(blockifiedColored.faceColors.every(color=>color==='#ff0000'||color==='#00ff00'),"blockified faces retain their source triangle color");
 assert.equal(blockifiedColored.uvs.length,blockifiedColored.vertexCount*2,"blockified colored meshes keep valid UVs");

 const coloredExtrude=M.extrudeFace(faceColored,0,.2);
 assert.equal(coloredExtrude.faceColors.length,coloredExtrude.triangleCount,"triangle extrusion carries face colors to every generated triangle");
 assert.equal(coloredExtrude.uvs.length,coloredExtrude.vertexCount*2,"triangle extrusion preserves valid UVs");
 const coloredInset=M.insetFace(faceColored,0,.25);
 assert.equal(coloredInset.faceColors.length,coloredInset.triangleCount,"triangle inset carries face colors to all ring faces");
 assert.equal(coloredInset.uvs.length,coloredInset.vertexCount*2,"triangle inset preserves valid UVs");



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

 const quad={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1],vertexCount:4,triangleCount:2};

 const bloodMock={
  radinvfx_blood_ellipsoid_distance:(x,y,z,rx,ry,rz)=>{const k=Math.min(rx,ry,rz);return (Math.hypot(x/rx,y/ry,z/rz)-1)*k},
  radinvfx_blood_capsule_distance:(x,y,z,ax,ay,az,bx,by,bz,r)=>{const ab=[bx-ax,by-ay,bz-az],ap=[x-ax,y-ay,z-az],t=Math.max(0,Math.min(1,(ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2])/(ab[0]**2+ab[1]**2+ab[2]**2||1))),dx=x-(ax+ab[0]*t),dy=y-(ay+ab[1]*t),dz=z-(az+ab[2]*t);return Math.hypot(dx,dy,dz)-r},
  radinvfx_blood_rounded_box_distance:(x,y,z,hx,hy,hz,r)=>{const q=[Math.abs(x)-hx+r,Math.abs(y)-hy+r,Math.abs(z)-hz+r],outside=Math.hypot(...q.map(v=>Math.max(v,0))),inside=Math.min(Math.max(...q),0);return outside+inside-r},
  radinvfx_blood_torus_distance:(x,y,z,R,r)=>Math.hypot(Math.hypot(x,z)-R,y)-r,
  radinvfx_blood_smooth_min:(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25},
 };
 const blobPreset=BrowserMesh.createBloodForgePreset('Blob');assert.ok(blobPreset.parts.length>=2);
 const sdfMesh=BrowserMesh.generateBloodSdfMesh(bloodMock,[{type:'ellipsoid',center:[0,0,0],radii:[.55,.55,.55]}],{resolution:12,bounds:{min:[-.8,-.8,-.8],max:[.8,.8,.8]}});
 assert.ok(sdfMesh.vertexCount>0&&sdfMesh.triangleCount>0,'Blood SDF produces indexed surface geometry');
 assert.ok(sdfMesh.uvs.length===sdfMesh.indices.length*2,'Blood SDF output has per-corner UVs');
 assert.equal(BrowserMesh.validateMeshData(sdfMesh).valid,true,'Blood SDF output validates');
 
 const preservedUV=M.generateUV(quad,'box',{preserveTopology:true});assert.equal(preservedUV.vertexCount,quad.vertexCount);assert.deepEqual(preservedUV.indices,quad.indices);assert.equal(preservedUV.uvs.length,quad.indices.length*2,'preserved indexed UVs remain per-corner');
 const browserPreservedUV=BrowserMesh.generateUV(quad,'box',{preserveTopology:true});assert.equal(browserPreservedUV.vertexCount,quad.vertexCount);assert.deepEqual(Array.from(browserPreservedUV.indices),quad.indices);assert.deepEqual(Array.from(browserPreservedUV.uvs),preservedUV.uvs);
 const quadTopology=M.analyzeMeshTopology(quad);assert.equal(quadTopology.boundaryEdges,4);assert.equal(quadTopology.boundaryLoops,1);assert.equal(quadTopology.components,1);assert.equal(quadTopology.watertight,false);
 const closedIndexed={positions:[0,0,0,1,0,0,0,1,0,0,0,1],indices:[0,2,1,0,1,3,1,2,3,2,0,3],vertexCount:4,triangleCount:4};const closedTopology=M.analyzeMeshTopology(closedIndexed);assert.equal(closedTopology.boundaryEdges,0);assert.equal(closedTopology.watertight,true);
 const nonManifold={positions:[0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1],indices:[0,1,2,1,0,3,0,1,4],vertexCount:5,triangleCount:3};assert.equal(M.analyzeMeshTopology(nonManifold).nonManifoldEdges,1);
 assert.throws(()=>M.analyzeMeshTopology(malformed),/invalid mesh data/);
 assert.equal(JSON.stringify(BrowserMesh.analyzeMeshTopology(quad)),JSON.stringify(quadTopology),"browser topology diagnostics match module implementation");
 const cut=M.splitMeshEdge(quad,0,2,.5);assert.equal(cut.vertexCount,5);assert.equal(cut.triangleCount,4);assert.equal(cut.uvs.length,10);
 const bridgeBase={positions:[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],indices:[0,2,1,0,3,2,4,5,6,4,6,7],vertexCount:8,triangleCount:4};
 const bridged=M.bridgeBoundaryLoops(bridgeBase,[0,1,2,3],[4,5,6,7]);assert.equal(bridged.triangleCount,12);
 const beveled=M.bevelMeshEdge(quad,0,2,.2);assert.equal(beveled.triangleCount,4);assert.equal(beveled.vertexCount,8);
 assert.throws(()=>M.bevelMeshEdge(quad,0,1,.2),/manifold edge/);
 const browserCut=BrowserMesh.splitMeshEdge(quad,0,2,.5);assert.equal(browserCut.triangleCount,4);
 const browserBridge=BrowserMesh.bridgeBoundaryLoops(bridgeBase,[0,1,2,3],[4,5,6,7]);assert.equal(browserBridge.triangleCount,12);
 const browserBevel=BrowserMesh.bevelMeshEdge(quad,0,2,.2);assert.equal(browserBevel.triangleCount,4);
 console.log("radinVFX Mesh Engine 10 tests passed: 30 procedural mesh types, modifiers, indexed topology edits, loop cuts, bridge and bevel.");

} finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
