import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const ui=await readFile(new URL('../src/rigging-ui.js',import.meta.url),'utf8');
test('mesh editor mounts the skeletal rig workspace',()=>{
 assert.match(app,/renderRiggingControls\(\{o,section,canvas,camera,visuals,T,editData/);
 assert.match(app,/from '\.\/rigging-ui\.js'/);
});
test('rig workspace exposes creation, auto weights, pose, reset and IK',()=>{
 for(const label of ['Create Humanoid Rig','Recalculate Auto Weights','Apply Bone Pose','Reset Rig Pose','Key Bone Pose at Current Time','Add Child Bone','Solve IK Target']) assert.ok(ui.includes(label),label);
});
test('viewport weight painting uses raycast hits and persists weight data',()=>{
 assert.match(ui,/ray\.intersectObject\(mesh,false\)/);
 assert.match(ui,/paintWeights\(current\.restPositions\|\|d\.positions,current,settings\)/);
 assert.match(ui,/pointerdown/);
 assert.match(ui,/pointermove/);
 assert.match(ui,/persistLocalProject\(\)/);
});
test('rig UI preserves rest positions and validates four-influence skinning',()=>{
 assert.match(ui,/restPositions:d\.positions\.slice\(\)/);
 assert.match(ui,/validateRig\((?:current|updated|next|props\.rigData)/);
 assert.match(ui,/skinPositions\(rest,current,pose\)/);
});

test('timeline captures bone-pose snapshots and applies quaternion-interpolated skinning',()=>{
 assert.match(app,/rigPose:JSON\.parse\(JSON\.stringify\(o\.properties\.rigPose/);
 assert.match(app,/interpolateRigPose\(a\.rigPose\|\|\{\},b\.rigPose\|\|\{\},poseT\)/);
 assert.match(app,/skinPositions\(rig\.restPositions,rig,pose\)/);
 assert.match(app,/key\.rigPose=interpolateRigPose/);
});

test('rig pose key button uses the selected object timeline and current playhead',()=>{
 assert.match(app,/addKeyframe,currentTime:\(\)=>currentTime/);
 assert.match(ui,/addKeyframe\(\)/);
 assert.match(ui,/Bone pose key saved/);
});

test('custom child bones rebuild normalized weights without mutating the previous rig snapshot',()=>{
 assert.match(ui,/const updated=\{bones:\[\.\.\.current\.bones,bone\],weights:autoWeights\(rest,\[\.\.\.current\.bones,bone\]\)/);
 assert.match(ui,/captureHistory\(\);props\.rigData=updated/);
});

test('skeletal hierarchy is rendered in the viewport and follows timeline poses',()=>{
 assert.match(ui,/new T\.Bone\(\)/);
 assert.match(ui,/new T\.Line\(/);
 assert.match(ui,/refreshRiggingViewportPose\(o\.id\)/);
 assert.match(app,/refreshRiggingViewportPose\(o\.id\)/);
});

test('timeline skinning does not replace geometry after topology changes',()=>{
 assert.match(app,/meshData\.positions\.length===rig\.restPositions\.length/);
});
