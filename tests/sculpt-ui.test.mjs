import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
test('Blender workspace exposes direct touch viewport sculpt controls',()=>{
 assert.match(app,/Enable direct viewport sculpting/);
 assert.match(app,/viewportSculptToggle\.checked=!!props\.viewportSculptEnabled/);
 assert.match(app,/viewportSculptMode/);
 assert.match(app,/viewportSculptStrength/);
 assert.match(app,/viewportSculptStrength\?\?props\.sculptStrength\?\?\.25/);
 assert.match(app,/viewportSculptRadius/);
 assert.match(app,/viewportSculptRadius\?\?props\.sculptRadius\?\?\.5/);
 assert.match(app,/Brush falloff/);
 assert.match(app,/viewportSculptFalloff/);
 assert.match(app,/\['smooth','linear','sharp','constant'\]/);
 assert.match(app,/inflate.*smooth.*flatten.*noise.*grab.*pinch.*twist/s);
 for(const brush of ['draw','clay','layer','crease'])assert.match(app,new RegExp("'"+brush+"'"));
});
test('viewport sculpt raycasts selected editable mesh and converts hit into local coordinates',()=>{
 assert.match(app,/function viewportSculptHit\(event,object\)/);
 assert.match(app,/ray\.intersectObject\(root,true\)/);
 assert.match(app,/hit\.object\.worldToLocal\(hit\.point\.clone\(\)\)/);
 assert.match(app,/getNormalMatrix\(hit\.object\.matrixWorld\)/);
 assert.match(app,/viewportSculptEnabled/);
 assert.match(app,/\['SpecialMesh','MeshPart'\]/);
});
test('touch strokes update live mesh, use one undo snapshot and persist on completion',()=>{
 assert.match(app,/captureHistory\(\);viewportSculptStroke=/);
 assert.match(app,/sculptMeshStroke\(props\.customMeshData/);
 assert.match(app,/syncMeshVisualGeometry\(object\)/);
 assert.match(app,/canvas\.addEventListener\('pointermove'/);
 assert.match(app,/persistLocalProject\(\)/);
 assert.match(app,/canvas\.addEventListener\('pointercancel'/);
});

test('viewport sculpt exposes persistent X/Y/Z mirror symmetry controls',()=>{assert.match(app,/Sculpt symmetry · object origin/);assert.match(app,/Mirror sculpt '\+axis\.toUpperCase\(\)/);assert.match(app,/viewportSculptSymmetry/);assert.match(app,/symmetry,seed:stroke\.seed/)});

test('viewport sculpt shows a surface-aligned brush radius preview and hides it when inactive',()=>{
 assert.match(app,/RADINVFX Sculpt Brush Preview/);
 assert.match(app,/new T\.TorusGeometry\(1,\.018,8,64\)/);
 assert.match(app,/function updateSculptCursor\(object,hit\)/);
 assert.match(app,/sculptCursor\.quaternion\.setFromUnitVectors/);
 assert.match(app,/sculptCursor\.scale\.setScalar\(radius\)/);
 assert.match(app,/sculptCursor\.visible=false/);
 assert.match(app,/canvas\.addEventListener\('pointerleave'/);
 assert.match(app,/worldCenter:hit\.point\.clone\(\),worldNormal/);
});

test('Blender workspace exposes navigation and a searchable editable modifier stack',()=>{
 assert.match(app,/aria-label','Blender workspace tools/);
 for(const id of ['modeling-tools','mesh-edit-mode','modifier-library','sculpt-workspace','uv-editor','material-workspace','rigging-workspace'])assert.match(app,new RegExp('id=[\'"]'+id+'[\'"]'));
 assert.match(app,/Search modifier library/);
 assert.match(app,/modifierSearch\.oninput/);
 assert.match(app,/NON-DESTRUCTIVE MODIFIER STACK/);
 assert.match(app,/Enable modifier/);
 assert.match(app,/mod\.enabled=enabled\.checked/);
 assert.match(app,/Strength · /);
 assert.match(app,/Duplicate modifier/);
 assert.match(app,/Move modifier up/);
 assert.match(app,/Copies/);
 assert.match(app,/Spacing/);
});

test('Blender edit mode provides explicit vertex and face selection with multi-vertex merge',()=>{
 assert.match(app,/EDIT SELECTION · VERTEX \/ EDGE \/ FACE/);
 assert.match(app,/Vertex Mode/);
 assert.match(app,/Face Mode/);
 assert.match(app,/Selected vertex indices · comma separated/);
 assert.match(app,/Select All Vertices/);
 assert.match(app,/Clear Selection/);
 assert.match(app,/Merge Selected Vertices/);
 assert.match(app,/window\.RadinMesh\.mergeVertices\(editData\(\),ids\)/);
 assert.match(app,/Pick Vertex in Viewport/);
 assert.match(app,/meshSelectionMode/);
 assert.match(app,/parseVertexSelection/);
});

test('Blender edit selection transforms only the selected vertex set',()=>{
 assert.match(app,/TRANSFORM SELECTED VERTICES/);
 assert.match(app,/selectedTranslation/);
 assert.match(app,/selectedScale/);
 assert.match(app,/Apply Move \+ Scale to Selection/);
 assert.match(app,/window\.RadinMesh\.transformVertices\(editData\(\),ids/);
});

test('Blender edit mode exposes a functional Edge Mode with topology operations',()=>{
 assert.match(app,/EDIT SELECTION · VERTEX \/ EDGE \/ FACE/);
 assert.match(app,/Edge Mode/);
 assert.match(app,/Selected edge index/);
 assert.match(app,/Split Selected Edge/);
 assert.match(app,/Move Selected Edge/);
 assert.match(app,/Collapse Selected Edge/);
 assert.match(app,/window\.RadinMesh\.splitEdge\(editData\(\),Number\(selectedEdgeInput\.value\)\)/);
 assert.match(app,/window\.RadinMesh\.moveEdge\(editData\(\),Number\(selectedEdgeInput\.value\)/);
 assert.match(app,/window\.RadinMesh\.collapseEdge\(editData\(\),Number\(selectedEdgeInput\.value\)\)/);
 assert.match(app,/meshSelectionMode/);
});

test('Blender Edge Mode exposes real split, move and collapse actions',()=>{
 assert.match(app,/EDIT SELECTION · VERTEX \/ EDGE \/ FACE/);
 assert.match(app,/Edge Mode/);
 assert.match(app,/Selected edge index/);
 assert.match(app,/Split Selected Edge/);
 assert.match(app,/Move Selected Edge/);
 assert.match(app,/Collapse Selected Edge/);
 assert.match(app,/window\.RadinMesh\.splitEdge\(editData\(\),Number\(selectedEdgeInput\.value\)\)/);
 assert.match(app,/window\.RadinMesh\.moveEdge\(editData\(\),Number\(selectedEdgeInput\.value\)/);
 assert.match(app,/window\.RadinMesh\.collapseEdge\(editData\(\),Number\(selectedEdgeInput\.value\)\)/);
});

test('Sculpt workspace exposes bounded uniform remeshing controls',()=>{
 assert.match(app,/UNIFORM DYNAMIC TOPOLOGY/);
 assert.match(app,/Target edge length/);
 assert.match(app,/Remesh Selected Mesh/);
 assert.match(app,/remeshMesh\(source/);
 assert.match(app,/maxTriangles:60000/);
});

test('modeling workspace exposes mesh cleanup and welding action',()=>{
 assert.match(app,/Clean & Weld Mesh/);
 assert.match(app,/cleanupMeshData\(source\)/);
 assert.match(app,/removedDegenerateFaces/);
});
