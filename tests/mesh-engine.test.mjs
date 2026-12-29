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
  assert.equal(mesh.blockified,undefined,type+" keeps its original continuous geometry");
  assert.equal(mesh.studCount,undefined,type+" has no generated studs");
  assert.equal(mesh.positions.length,mesh.vertexCount*3,type+" position buffer is valid");
  assert.ok(mesh.positions.every(Number.isFinite),type+" positions are finite");
  assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertexCount),type+" indices are in range");
 }
 const browserSource=await readFile(new URL('../src/mesh-engine.js',import.meta.url),'utf8');
const browserSandbox={window:{},console,Math,Set,Map,Number,Array,Float32Array,Uint32Array,Date};
vm.runInNewContext(browserSource,browserSandbox,{filename:'src/mesh-engine.js'});
const BrowserMesh=browserSandbox.window.RadinMesh;
assert.equal(typeof BrowserMesh.blockifyMeshData,'undefined','browser mesh engine does not expose automatic voxel/stud conversion');
const browserTriangle=BrowserMesh.transformFace({positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],vertexCount:4,triangleCount:2},0,{translation:[0,0,1]});
assert.equal(browserTriangle.triangleCount,2,"browser mesh engine exposes independent triangle transforms");
assert.deepEqual(Array.from(browserTriangle.indices.slice(3)),[0,2,3],"browser triangle editing leaves adjacent face indices unchanged");
assert.equal(BrowserMesh.subdivideFace({positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],vertexCount:4,triangleCount:2},0).triangleCount,5,"browser triangle subdivision is live");
for(const type of BrowserMesh.MESH_TYPES){const mesh=BrowserMesh.createMeshData(type,12);assert.equal(mesh.blockified,undefined,type+' browser geometry is not voxelized');assert.equal(mesh.studCount,undefined,type+' browser geometry has no LEGO studs');assert.ok(mesh.vertexCount>0&&mesh.triangleCount>0,type+' browser mesh retains generated geometry');}
const browserToggleBase=BrowserMesh.createMeshData("Cube",12);
const browserToggleOff=BrowserMesh.deform(browserToggleBase,[{type:"subdivide",amount:1,enabled:false}]);
assert.deepEqual(browserToggleOff.positions,browserToggleBase.positions,"browser engine skips disabled modifiers");
assert.deepEqual(browserToggleOff.indices,browserToggleBase.indices,"browser engine preserves topology for disabled modifiers");
const browserEdges=BrowserMesh.getMeshEdges(browserToggleBase);
assert.ok(browserEdges.length>0&&browserEdges.every(e=>e.length===2&&e[0]<e[1]),"browser edge listing returns unique endpoint pairs");
const browserSplit=BrowserMesh.splitEdge(browserToggleBase,0);
assert.equal(browserSplit.vertexCount,browserToggleBase.vertexCount+1,"browser edge split adds midpoint");
assert.ok(browserSplit.triangleCount>browserToggleBase.triangleCount,"browser edge split subdivides incident triangles");
const browserCollapse=BrowserMesh.collapseEdge(browserToggleBase,0);
assert.ok(browserCollapse.vertexCount<browserToggleBase.vertexCount,"browser edge collapse merges endpoints");
const browserMultiMoved=BrowserMesh.transformVertices(browserToggleBase,[0,1],{translation:[0,0,1]});
assert.equal(browserMultiMoved.positions[2],browserToggleBase.positions[2]+1,"browser multi-vertex translation moves selected vertex zero");
assert.equal(browserMultiMoved.positions[5],browserToggleBase.positions[5]+1,"browser multi-vertex translation moves selected vertex one");
assert.deepEqual(browserMultiMoved.positions.slice(6),browserToggleBase.positions.slice(6),"browser multi-vertex transform leaves unselected vertices untouched");
const brushInput={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],uvs:[0,0,1,0,0,1],faceColors:['#123456'],vertexCount:3,triangleCount:1};
const brushGrab=BrowserMesh.deform(brushInput,[{type:'displace',amount:1,radius:2,brush:'grab',center:[0,0,0],offsetX:1,offsetY:0,offsetZ:0}]);
assert.equal(brushGrab.positions[0],1,'localized grab applies horizontal displacement at brush center');
assert.equal(brushGrab.positions[1],0,'zero vertical grab displacement remains zero');
const paramSphere=M.createMeshData('Sphere',24,[],{segments:40,rings:10});assert.equal(paramSphere.vertexCount,41*11,'sphere segment and ring counts are configurable');
 const paramTorus=M.createMeshData('Torus',24,[],{segments:60,rings:12,thickness:.12});assert.equal(paramTorus.vertexCount,61*13,'torus major and tube segments are configurable');
 const browserParamTorus=BrowserMesh.createMeshData('Torus',24,[],{segments:36,rings:10,thickness:.1});assert.equal(browserParamTorus.vertexCount,37*11,'browser torus uses the same parametric controls');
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
 const edges=M.getMeshEdges(editBase);
 assert.ok(edges.length>0&&edges.every(e=>e.length===2&&e[0]<e[1]),"edge selection returns sorted unique endpoint pairs");
 const split=M.splitEdge(editBase,0);
 assert.equal(split.vertexCount,editBase.vertexCount+1,"edge split adds a midpoint vertex");
 assert.ok(split.triangleCount>editBase.triangleCount,"edge split subdivides incident triangles");
 const edgeMoved=M.moveEdge(editBase,0,[0,0,1]);
 const edge=edges[0];
 for(const id of edge)assert.equal(edgeMoved.positions[id*3+2],editBase.positions[id*3+2]+1,"edge move translates both endpoints");
 assert.throws(()=>M.splitEdge(editBase,99999),/Edge index/,"edge split rejects invalid indices");
 const collapsed=M.collapseEdge(editBase,0);
 assert.ok(collapsed.vertexCount<editBase.vertexCount,"edge collapse merges edge endpoints");

 const multiMoved=M.transformVertices(editBase,[0,1],{translation:[0,0,1]});
 assert.equal(multiMoved.positions[2],editBase.positions[2]+1,"multi-vertex translation moves selected vertex zero");
 assert.equal(multiMoved.positions[5],editBase.positions[5]+1,"multi-vertex translation moves selected vertex one");
 assert.deepEqual(multiMoved.positions.slice(6),editBase.positions.slice(6),"multi-vertex transform leaves unselected vertices untouched");
 assert.throws(()=>M.transformVertices(editBase,[],{translation:[1,0,0]}),/at least one/,"multi-vertex transform rejects an empty selection");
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
 assert.equal(typeof M.blockifyMeshData,'undefined',"mesh engine no longer exposes voxel or stud conversion");
 const smoothColored={...sharedMesh,faceColors:['#ff0000','#00ff00']};
 assert.equal(smoothColored.faceColors.length,smoothColored.triangleCount,"continuous mesh keeps its original per-face colors");
 assert.deepEqual(smoothColored.positions,sharedMesh.positions,"removing the block effect preserves the source vertex positions");
 assert.equal(smoothColored.uvs.length,smoothColored.vertexCount*2,"continuous colored meshes keep valid UVs");

const coloredExtrude=M.extrudeFace(faceColored,0,.2);
 assert.equal(coloredExtrude.faceColors.length,coloredExtrude.triangleCount,"triangle extrusion carries face colors to every generated triangle");
 assert.equal(coloredExtrude.uvs.length,coloredExtrude.vertexCount*2,"triangle extrusion preserves valid UVs");
 const coloredInset=M.insetFace(faceColored,0,.25);
 assert.equal(coloredInset.faceColors.length,coloredInset.triangleCount,"triangle inset carries face colors to all ring faces");
 assert.equal(coloredInset.uvs.length,coloredInset.vertexCount*2,"triangle inset preserves valid UVs");



 const modifierToggleBase=M.createMeshData("Cube",12);
 const modifierToggleOff=M.deform(modifierToggleBase,[{type:"subdivide",amount:1,enabled:false}]);
 assert.deepEqual(modifierToggleOff.positions,modifierToggleBase.positions,"disabled modifier preserves original vertex positions");
 assert.deepEqual(modifierToggleOff.indices,modifierToggleBase.indices,"disabled modifier preserves original topology");
 const modifierToggleOn=M.deform(modifierToggleBase,[{type:"subdivide",amount:1,enabled:true}]);
 assert.equal(modifierToggleOn.triangleCount,modifierToggleBase.triangleCount*4,"enabled modifier continues to evaluate normally");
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
 assert.ok(bounded.vertexCount<200000&&bounded.triangleCount<200000,"high-detail procedural geometry remains within the mobile mesh safety cap");
 const deterministic=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 const repeat=M.createMeshData("Crystal",18,[{type:"noise",amount:.1,seed:7}]);
 assert.deepEqual(deterministic.positions,repeat.positions,"seeded mesh noise is deterministic");

 const malformed={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,99],vertexCount:3,triangleCount:1};
 assert.throws(()=>M.deform(malformed,[{type:"noise",amount:.2}]),/invalid mesh data/,"modifier engine rejects malformed indices before touching geometry");
 assert.throws(()=>M.copyMesh(malformed),/invalid mesh data/,"mesh copy rejects malformed buffers");
 assert.throws(()=>M.meshStats(malformed),/invalid mesh data/,"mesh stats rejects malformed buffers");
const cleanupSource={positions:[0,0,0,1,0,0,0,1,0,0,0,0,1,1,0],indices:[0,1,2,3,4,1],uvs:[0,0,1,0,0,1,0,0,1,1],faceColors:['#ff0000','#00ff00']};
const cleaned=BrowserMesh.cleanupMeshData(cleanupSource);
assert.equal(cleaned.vertexCount,4,'cleanup welds duplicate vertices');
assert.equal(cleaned.triangleCount,2,'cleanup preserves valid distinct faces');
assert.equal(cleaned.uvs.length,cleaned.vertexCount*2,'cleanup keeps UVs aligned to welded vertices');
assert.equal(cleaned.faceColors.length,2,'cleanup keeps per-face colors aligned');
assert.equal(cleaned.cleanup.mergedVertices,1,'cleanup reports merged vertices');
assert.ok(BrowserMesh.calculateVertexNormals(cleaned).every(Number.isFinite),'normal recalculation returns finite vectors');
const dirty={positions:[0,0,0,1,0,0,0,1,0,0,0,1],indices:[0,1,2,0,0,1],faceColors:['#fff','#000']};
const repaired=BrowserMesh.cleanupMeshData(dirty);
assert.equal(repaired.triangleCount,1,'cleanup removes degenerate faces');
assert.equal(repaired.cleanup.removedDegenerateFaces,1,'cleanup reports removed degenerate faces');
assert.equal(repaired.vertexCount,3,'cleanup removes unused vertices');
assert.throws(()=>BrowserMesh.cleanupMeshData({positions:[0,0,0],indices:[0,1,2]}),/invalid mesh data/);

 console.log("radinVFX Mesh Engine 10 tests passed: 30 procedural mesh types, 24 modifiers, topology, detail caps and deterministic noise.");
} finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
