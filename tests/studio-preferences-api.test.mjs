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
