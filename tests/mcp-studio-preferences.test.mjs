import assert from 'node:assert/strict';
import {onRequest} from '../functions/mcp.js';
let preferencesRow=null;
const db={prepare(sql){return{run:async()=>({success:true}),bind(...values){return{
 first:async()=>sql.includes('FROM project_tokens')?{token_id:'ci-studio-token'}:sql.includes('FROM radinvfx_project_preferences')?preferencesRow:null,
 run:async()=>{if(sql.includes('INSERT INTO radinvfx_project_preferences'))preferencesRow={preferences_json:values[1],updated_at:'2026-12-28T10:00:00Z'};return{success:true}}
}}}}};
const env={RADINVFX_DB:db},url='https://fx.test/mcp',headers={Authorization:'Bearer '+'x'.repeat(48),'content-type':'application/json'};
async function call(method,params={}){const r=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});const b=await r.json();assert.equal(r.status,200);assert.ok(!b.error,b.error?.message);return b.result}
async function tool(name,args={}){const r=await call('tools/call',{name,arguments:args});return JSON.parse(r.content[0].text)}
const listed=await call('tools/list');
assert.ok(listed.tools.some(t=>t.name==='studio_preferences_get'));
assert.ok(listed.tools.some(t=>t.name==='studio_preferences_set'));
const setSchema=listed.tools.find(t=>t.name==='studio_preferences_set').inputSchema.properties;
for(const key of ['theme','density','grid','triangles','snap','autosave_interval','cloud_checkpoint_interval','undo_history_limit','confirm_delete','left_panel_width','right_panel_width','camera_rotate_speed','camera_zoom_speed','camera_pan_speed','viewport_fps','show_performance_hud','reduced_motion','left_panel_collapsed','right_panel_collapsed'])assert.ok(setSchema[key],key+' MCP option is exposed');
let result=await tool('studio_preferences_get');
assert.equal(result.preferences.quality,'auto');
result=await tool('studio_preferences_set',{quality:'high',pixel_ratio:2,shadows:true,tone_mapping:'linear',exposure:1.4,background:'#223344'});
assert.equal(result.ok,true);assert.equal(result.preferences.quality,'high');assert.equal(result.preferences.pixelRatio,2);assert.equal(result.preferences.shadows,true);assert.equal(result.preferences.toneMapping,'linear');assert.equal(result.preferences.background,'#223344');
result=await tool('studio_preferences_set',{theme:'midnight',density:'compact',grid:false,triangles:true,snap:true});
assert.equal(result.preferences.theme,'midnight');assert.equal(result.preferences.density,'compact');assert.equal(result.preferences.grid,false);assert.equal(result.preferences.triangles,true);assert.equal(result.preferences.snap,true);
result=await tool('studio_preferences_get');
assert.equal(result.preferences.exposure,1.4);assert.equal(result.preferences.theme,'midnight');
const invalid=await onRequest({request:new Request(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'studio_preferences_set',arguments:{exposure:8}}})}),env});
assert.match((await invalid.json()).error.message,/Exposure/);
console.log('radinVFX MCP studio preferences tests passed.');

result=await tool('studio_preferences_set',{autosave_interval:5,cloud_checkpoint_interval:30,undo_history_limit:150,confirm_delete:false,left_panel_width:320,right_panel_width:380});assert.equal(result.preferences.autosaveInterval,5);assert.equal(result.preferences.cloudCheckpointInterval,30);assert.equal(result.preferences.undoHistoryLimit,150);assert.equal(result.preferences.confirmDelete,false);assert.equal(result.preferences.leftPanelWidth,320);assert.equal(result.preferences.rightPanelWidth,380);

result=await tool('studio_preferences_set',{camera_rotate_speed:1.5,camera_zoom_speed:0.75,camera_pan_speed:2,viewport_fps:45,show_performance_hud:true,reduced_motion:true});assert.equal(result.preferences.cameraRotateSpeed,1.5);assert.equal(result.preferences.cameraZoomSpeed,0.75);assert.equal(result.preferences.cameraPanSpeed,2);assert.equal(result.preferences.viewportFps,45);assert.equal(result.preferences.showPerformanceHud,true);assert.equal(result.preferences.reducedMotion,true);

result=await tool('studio_preferences_set',{left_panel_collapsed:true,right_panel_collapsed:false});assert.equal(result.preferences.leftPanelCollapsed,true);assert.equal(result.preferences.rightPanelCollapsed,false);
