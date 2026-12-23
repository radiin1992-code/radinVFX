import assert from 'node:assert/strict';
import { onRequest } from '../functions/mcp.js';

let clipsJson = '[]';
let playbackJson = '{}';
const scene = [{id:'obj-1',name:'VOID_CORE',className:'Part'}];
let sceneJson=JSON.stringify(scene);
const db = {
  prepare(sql) {
    return { bind(...values) {
      return {
        first: async () => {
          if (sql.includes('FROM project_tokens')) return {token_id:'ci-animation-token'};
          if (sql.includes('SELECT clips_json,playback_json')) return {clips_json:clipsJson,playback_json:playbackJson};
          if (sql.includes('SELECT scene_json')) return {scene_json:sceneJson};
          return null;
        },
        run: async () => {
          if (sql.includes('INSERT INTO animations')) { clipsJson=values[1]; playbackJson=values[2]; }
          if (sql.includes('UPDATE scenes SET scene_json')) sceneJson=values[0];
          return {success:true};
        }
      };
    }};
  }
};
const env={RADINVFX_DB:db};
const endpoint='https://fx.test/mcp';
async function call(method,params={}) {
  const response=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+'x'.repeat(48),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});
  const body=await response.json();
  assert.equal(response.status,200);
  assert.ok(!body.error,body.error?.message);
  return body.result;
}
const list=await call('tools/list');
const names=list.tools.map(t=>t.name);
for(const name of ['animation_create','animation_list','animation_get','animation_update','animation_delete','animation_add_track','animation_add_keyframe','animation_update_keyframe','animation_remove_keyframe','animation_validate','animation_sample','animation_play','animation_pause','animation_resume','animation_seek','animation_set_speed','animation_stop','animation_export_luau']) assert.ok(names.includes(name),'missing MCP tool '+name);
const created=await call('tools/call',{name:'animation_create',arguments:{name:'VOID Intro',duration:3,fps:60,loop:false}});
const clip=JSON.parse(created.content[0].text);
assert.equal(clip.duration,3);
const trackResult=await call('tools/call',{name:'animation_add_track',arguments:{clip_id:clip.id,target:'VOID_CORE',property:'size'}});
const track=JSON.parse(trackResult.content[0].text);
await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:track.id,time:0,value:[0.2,0.2,0.2]}});
await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:track.id,time:3,value:[3,3,3],easing:'out'}});
const sample=JSON.parse((await call('tools/call',{name:'animation_sample',arguments:{clip_id:clip.id,time:1.5}})).content[0].text);
assert.deepEqual(sample.values[0].value,[2.3,2.3,2.3]);
const validation=JSON.parse((await call('tools/call',{name:'animation_validate',arguments:{clip_id:clip.id}})).content[0].text);
assert.equal(validation.valid,true);
const exported=JSON.parse((await call('tools/call',{name:'animation_export_luau',arguments:{clip_id:clip.id}})).content[0].text);
assert.ok(exported.luau.includes('RunService.Heartbeat'));
const playing=JSON.parse((await call('tools/call',{name:'animation_play',arguments:{clip_id:clip.id,speed:1.5}})).content[0].text);
assert.equal(playing.playback.playing,true);
assert.ok(playing.luau.includes('Heartbeat'));
await call('tools/call',{name:'animation_pause',arguments:{}});
await call('tools/call',{name:'animation_resume',arguments:{}});
await call('tools/call',{name:'animation_seek',arguments:{time:1}});
await call('tools/call',{name:'animation_set_speed',arguments:{speed:2}});
await call('tools/call',{name:'animation_stop',arguments:{}});

const vfxNames=['vfx_list','vfx_create_emitter','vfx_update','vfx_emit','vfx_create_attachment','vfx_create_beam','vfx_create_trail','vfx_create_light','vfx_set_enabled','vfx_delete','vfx_validate','vfx_export_luau'];
for(const name of vfxNames) assert.ok(names.includes(name),'missing MCP tool '+name);
const emitter=JSON.parse((await call('tools/call',{name:'vfx_create_emitter',arguments:{name:'VOID_Sparks',rate:80,lifetime:[0.2,0.8],speed:[4,12],lightEmission:0.8}})).content[0].text);
assert.equal(emitter.className,'ParticleEmitter');
await call('tools/call',{name:'vfx_emit',arguments:{id:emitter.id,count:120,delay:0.1}});
await call('tools/call',{name:'vfx_update',arguments:{id:emitter.id,properties:{drag:2,timeScale:0.8}}});
const at0=JSON.parse((await call('tools/call',{name:'vfx_create_attachment',arguments:{name:'VOID_A0',parent:'VOID_CORE'}})).content[0].text);
const at1=JSON.parse((await call('tools/call',{name:'vfx_create_attachment',arguments:{name:'VOID_A1',parent:'VOID_CORE',position:[0,2,0]}})).content[0].text);
await call('tools/call',{name:'vfx_create_beam',arguments:{name:'VOID_Beam',attachment0:at0.id,attachment1:at1.id,width0:2,width1:0.1}});
await call('tools/call',{name:'vfx_create_trail',arguments:{name:'VOID_Trail',attachment0:at0.id,attachment1:at1.id,lifetime:0.7}});
await call('tools/call',{name:'vfx_create_light',arguments:{name:'VOID_Glow',brightness:3,range:18}});
const vfxValidation=JSON.parse((await call('tools/call',{name:'vfx_validate',arguments:{}})).content[0].text);
assert.equal(vfxValidation.valid,true);
const vfxExport=JSON.parse((await call('tools/call',{name:'vfx_export_luau',arguments:{model_name:'VOID'}})).content[0].text);
assert.ok(vfxExport.luau.includes('ParticleEmitter'));
assert.ok(vfxExport.luau.includes('HttpService'));
await call('tools/call',{name:'vfx_set_enabled',arguments:{id:emitter.id,enabled:false}});
await call('tools/call',{name:'vfx_delete',arguments:{id:emitter.id}});

console.log('radinVFX animation MCP tests passed');
