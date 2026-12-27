import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
test('mesh workspace exposes rig creation, per-vertex weights, pose and IK controls',()=>{
 assert.match(app,/SKELETAL RIG · WEIGHT PAINT · IK/);
 assert.match(app,/Create Humanoid Rig/);
 assert.match(app,/Recalculate Auto Weights/);
 assert.match(app,/Per-vertex Weight Paint/);\n assert.match(app,/3D Radial Weight Brush/);\n assert.match(app,/Apply 3D Weight Brush/);\n assert.match(app,/paintWeights\\(d\\.positions,rig,settings\\)/);
 assert.match(app,/Paint Weight on Vertex/);
 assert.match(app,/Apply Bone Pose/);
 assert.match(app,/Reset Rig Pose/);
 assert.match(app,/Solve IK Target/);
 assert.match(app,/Brush center · XYZ/);
 assert.match(app,/Grab displacement · XYZ/);
 assert.match(app,/RadinMesh\.deform\(source,\[modifier\]\)/);
 assert.match(app,/props\.customMeshData=result/);
 assert.match(app,/skinPositions\(rest,rig,pose\)/);
});
