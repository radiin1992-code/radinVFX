import test from 'node:test';
import assert from 'node:assert/strict';
import { sculptMeshStroke, remeshMesh, vertexNormals, makeAdjacency, brushFalloff } from '../src/sculpt-engine.js';
const mesh={positions:[0,0,0, 1,0,0, 0,1,0, 0,0,1],indices:[0,1,2,0,3,1,0,2,3,1,3,2]};
test('sculpt validates mesh buffers and ignores vertices outside brush',()=>{
 assert.throws(()=>sculptMeshStroke({positions:[0,0],indices:[]}),/valid indexed/);
 const out=sculptMeshStroke(mesh,{center:[100,100,100],radius:1,mode:'inflate',strength:.5});
 assert.equal(out.affectedVertices,0);assert.deepEqual(out.positions,mesh.positions);
});
test('inflate moves vertices along calculated normals and reports affected count',()=>{
 const out=sculptMeshStroke(mesh,{center:[0,0,0],radius:1.5,mode:'inflate',strength:.5});
 assert.ok(out.affectedVertices>0);assert.notDeepEqual(out.positions,mesh.positions);
 assert.deepEqual(mesh.positions,[0,0,0,1,0,0,0,1,0,0,0,1]);
});
test('grab uses a radial falloff and explicit displacement vector',()=>{
 const out=sculptMeshStroke(mesh,{center:[0,0,0],radius:2,mode:'grab',strength:1,offset:[0,1,0]});
 assert.ok(out.positions[1]>0);assert.ok(out.positions[4]>0);assert.ok(out.positions[10]>0);
});
test('flatten, smooth, pinch, twist and deterministic noise are supported',()=>{
 for(const mode of ['flatten','smooth','pinch','twist','noise']){
  const a=sculptMeshStroke(mesh,{center:[0,0,0],normal:[0,1,0],radius:2,mode,strength:.4,seed:42});
  assert.equal(a.positions.length,mesh.positions.length);assert.ok(a.affectedVertices>0);
  if(mode==='noise')assert.deepEqual(a.positions,sculptMeshStroke(mesh,{center:[0,0,0],normal:[0,1,0],radius:2,mode,strength:.4,seed:42}).positions);
 }
});
test('normal and adjacency helpers return stable topology data',()=>{
 assert.equal(vertexNormals(mesh.positions,mesh.indices).length,mesh.positions.length);
 const adjacency=makeAdjacency(4,mesh.indices);assert.deepEqual(adjacency[0].sort(),[1,2,3]);
});

test('brush falloff profiles have deterministic, bounded shapes',()=>{
 assert.equal(brushFalloff(0,1,'smooth'),1);
 assert.equal(brushFalloff(.5,1,'linear'),.5);
 assert.equal(brushFalloff(.5,1,'sharp'),.125);
 assert.equal(brushFalloff(.5,1,'constant'),1);
 assert.equal(brushFalloff(1,1,'constant'),0);
 assert.equal(brushFalloff(-1,1,'smooth'),0);
 assert.equal(brushFalloff(0,0,'smooth'),0);
});
test('sculpt strokes accept linear and sharp falloff without changing mesh topology',()=>{
 for(const falloff of ['linear','sharp','constant']){const out=sculptMeshStroke(mesh,{center:[0,0,0],radius:2,mode:'inflate',strength:.4,falloff});assert.equal(out.positions.length,mesh.positions.length);assert.ok(out.affectedVertices>0)}
});

test('mirror symmetry reflects sculpt brush across selected object-origin axes',()=>{const source={positions:[-1,0,0,1,0,0,0,1,0,0,-1,0],indices:[0,2,1,0,1,3]},plain=sculptMeshStroke(source,{center:[1,0,0],radius:.35,mode:'grab',strength:1,offset:[0,1,0]}),mirrored=sculptMeshStroke(source,{center:[1,0,0],radius:.35,mode:'grab',strength:1,offset:[0,1,0],symmetry:['x']});assert.equal(plain.affectedVertices,1);assert.equal(mirrored.affectedVertices,2);assert.ok(mirrored.positions[1]>source.positions[1]);assert.ok(mirrored.positions[4]>source.positions[4])});
test('mirror symmetry accepts multiple axes and ignores invalid axis names',()=>{const source={positions:[1,1,0,-1,1,0,1,-1,0,-1,-1,0],indices:[0,1,2,1,3,2]},x=sculptMeshStroke(source,{center:[1,1,0],radius:.2,mode:'grab',strength:1,offset:[0,0,1],symmetry:['x','bad']}),xy=sculptMeshStroke(source,{center:[1,1,0],radius:.2,mode:'grab',strength:1,offset:[0,0,1],symmetry:['x','y']});assert.equal(x.affectedVertices,2);assert.equal(xy.affectedVertices,4)});

test('draw, clay, layer and crease sculpt brushes deform valid topology deterministically',()=>{
 for(const mode of ['draw','clay','layer','crease']){
  const options={center:[0,0,0],normal:[0,1,0],radius:2,mode,strength:.35,seed:91};
  const first=sculptMeshStroke(mesh,options),second=sculptMeshStroke(mesh,options);
  assert.ok(first.affectedVertices>0,mode+' should affect vertices');
  assert.equal(first.positions.length,mesh.positions.length);
  assert.deepEqual(first.indices,mesh.indices);
  assert.deepEqual(first.positions,second.positions);
  assert.ok(first.positions.every(Number.isFinite));
 }
});

test('uniform remesh subdivides shared topology and interpolates UVs and face colors',()=>{
 const source={positions:[0,0,0,2,0,0,0,2,0,2,2,0],indices:[0,1,2,1,3,2],uvs:[0,0,1,0,0,1,1,1],faceColors:['#ff0000','#00ff00']};
 const out=remeshMesh(source,{edgeLength:.8,maxIterations:3,maxTriangles:1000});
 assert.ok(out.remeshIterations>0);assert.ok(out.positions.length/3>source.positions.length/3);
 assert.equal(out.indices.length/3,source.indices.length/3*4**out.remeshIterations);
 assert.equal(out.uvs.length,out.positions.length/3*2);
 assert.equal(out.faceColors.length,out.indices.length/3);
 assert.deepEqual(source.indices,[0,1,2,1,3,2]);
 assert.ok(out.positions.every(Number.isFinite));
});
test('uniform remesh enforces bounded settings and rejects malformed geometry',()=>{
 assert.throws(()=>remeshMesh({positions:[0,0,NaN,1,0,0,0,1,0],indices:[0,1,2]}),/invalid vertex/);
 const source={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]};
 const out=remeshMesh(source,{edgeLength:.001,maxIterations:7,maxTriangles:4});
 assert.ok(out.indices.length/3<=4);
});
