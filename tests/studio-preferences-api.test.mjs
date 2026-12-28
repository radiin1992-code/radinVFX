import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/studio/preferences.js';
let row=null;
const db={prepare(sql){return{run:async()=>({success:true}),bind(...values){return{
 first:async()=>sql.includes('FROM project_tokens')?{token_id:'api-studio-token'}:sql.includes('FROM radinvfx_project_preferences')?row:null,
 run:async()=>{if(sql.includes('INSERT INTO radinvfx_project_preferences'))row={preferences_json:values[1],updated_at:'2026-12-28T10:01:00Z'};return{success:true}}
}}}}};
const env={RADINVFX_DB:db},headers={Authorization:'Bearer '+'y'.repeat(48),'content-type':'application/json'},url='https://fx.test/api/studio/preferences';
const get=await onRequest({request:new Request(url,{headers}),env});
assert.equal(get.status,200);assert.equal((await get.json()).preferences.quality,'auto');
const set=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{quality:'low',background:'#123456'}})}),env});
assert.equal(set.status,200);const saved=await set.json();assert.equal(saved.preferences.quality,'low');assert.equal(saved.preferences.background,'#123456');
assert.equal(saved.preferences.theme,'atelier');
const appearance=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{theme:'midnight',density:'compact',grid:false,triangles:true,snap:true}})}),env});
assert.equal(appearance.status,200);const appearanceSaved=await appearance.json();assert.equal(appearanceSaved.preferences.theme,'midnight');assert.equal(appearanceSaved.preferences.density,'compact');assert.equal(appearanceSaved.preferences.grid,false);assert.equal(appearanceSaved.preferences.triangles,true);assert.equal(appearanceSaved.preferences.snap,true);
const invalidTheme=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{theme:'neon'}})}),env});assert.equal(invalidTheme.status,400);
const invalid=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{pixelRatio:9}})}),env});
assert.equal(invalid.status,400);
console.log('radinVFX authenticated studio preference sync API tests passed.');

const workflow=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{autosaveInterval:5,cloudCheckpointInterval:30,undoHistoryLimit:150,confirmDelete:false,leftPanelWidth:320,rightPanelWidth:380}})}),env});assert.equal(workflow.status,200);const workflowSaved=await workflow.json();assert.equal(workflowSaved.preferences.autosaveInterval,5);assert.equal(workflowSaved.preferences.cloudCheckpointInterval,30);assert.equal(workflowSaved.preferences.undoHistoryLimit,150);assert.equal(workflowSaved.preferences.confirmDelete,false);assert.equal(workflowSaved.preferences.leftPanelWidth,320);assert.equal(workflowSaved.preferences.rightPanelWidth,380);
const invalidWorkflow=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{autosaveInterval:3}})}),env});assert.equal(invalidWorkflow.status,400);

const navPrefs=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{cameraRotateSpeed:1.5,cameraZoomSpeed:0.75,cameraPanSpeed:2,viewportFps:45,showPerformanceHud:true,reducedMotion:true}})}),env});assert.equal(navPrefs.status,200);const navSaved=await navPrefs.json();assert.equal(navSaved.preferences.cameraRotateSpeed,1.5);assert.equal(navSaved.preferences.cameraZoomSpeed,0.75);assert.equal(navSaved.preferences.cameraPanSpeed,2);assert.equal(navSaved.preferences.viewportFps,45);assert.equal(navSaved.preferences.showPerformanceHud,true);assert.equal(navSaved.preferences.reducedMotion,true);
const invalidCheckpoint=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{cloudCheckpointInterval:7}})}),env});assert.equal(invalidCheckpoint.status,400);
const invalidFps=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{viewportFps:24}})}),env});assert.equal(invalidFps.status,400);
const invalidNav=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{cameraRotateSpeed:9}})}),env});assert.equal(invalidNav.status,400);

const panelPrefs=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({preferences:{leftPanelCollapsed:true,rightPanelCollapsed:false}})}),env});assert.equal(panelPrefs.status,200);const panelSaved=await panelPrefs.json();assert.equal(panelSaved.preferences.leftPanelCollapsed,true);assert.equal(panelSaved.preferences.rightPanelCollapsed,false);
