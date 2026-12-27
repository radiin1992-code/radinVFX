import assert from 'node:assert/strict';
import { onRequest } from '../functions/mcp.js';
let sceneJson=JSON.stringify([{id:'part-1',className:'Part',name:'Anchor'}]);
const db={prepare(sql){return{bind(...values){return{first:async()=>sql.includes('FROM project_tokens')?{token_id:'ci-sfx-token'}:sql.includes('SELECT scene_json')?{scene_json:sceneJson}:null,run:async()=>{if(sql.includes('UPDATE scenes SET scene_json'))sceneJson=values[0];return{success:true}}}}}}};
const env={RADINVFX_DB:db},endpoint='https://sfx.test/mcp';
const init=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+'s'.repeat(48),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'SFX test',version:'1'}}})}),env});
assert.equal(init.status,200);
async function call(method,params={}){const r=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+'s'.repeat(48),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});const b=await r.json();assert.ok(!b.error,b.error?.message);return b.result}
const names=(await call('tools/list')).tools.map(x=>x.name);
for(const name of ['sfx_create','sfx_generate','sfx_list','sfx_delete','sfx_get','sfx_update','sfx_add_layer','sfx_update_layer','sfx_remove_layer','sfx_duplicate_layer','sfx_reorder_layers','sfx_batch_edit','sfx_validate','sfx_export_data','sfx_render_wav','sfx_preview','sfx_stop','sfx_add_keyframe','sfx_remove_keyframe','sfx_export_roblox_luau','sfx_attach_to_object','sfx_detach_from_object','sfx_list_attachments','sfx_play_attached','sfx_stop_attached','sfx_export_blender_setup'])assert.ok(names.includes(name),'Missing SFX MCP tool '+name);
const created=JSON.parse((await call('tools/call',{name:'sfx_generate',arguments:{name:'Void Gate',description:'An original layered portal impact with a descending metallic sweep and low sub hit.',duration:2.4,sample_rate:44100,master_gain:.82,effects:{reverb:.28,reverb_decay:2.2,delay:.12,delay_time:.18,delay_feedback:.3,distortion:.08,compressor:.4},spatial:{enabled:false,min_distance:4,max_distance:180,rolloff:'linear'},position:[5,2,-3],layers:[{name:'Sub impact',type:'sub',waveform:'sine',frequency:92,end_frequency:34,duration:.65,attack:.002,decay:.18,sustain:.04,release:.3,gain:.9},{name:'Metal sweep',type:'sweep',waveform:'sawtooth',frequency:1600,end_frequency:180,duration:1.6,offset:.08,attack:.01,decay:.5,sustain:.2,release:.5,gain:.35,pan:-.18,reverb_send:.5,chorus:.45,chorus_rate:1.4,chorus_depth:.7},{name:'Air burst',type:'noise',waveform:'noise-pink',frequency:0,duration:.55,offset:.02,attack:.01,decay:.2,sustain:.08,release:.2,gain:.3,highpass:900,pan:.2,delay_send:.2}]}})).content[0].text);
assert.equal(created.layer_count,3);
assert.equal(created.design.master_pan??0,0);assert.equal(created.design.normalize,true);assert.equal(created.design.limiter,true);
assert.equal(created.design.spatial.enabled,false);assert.equal(created.design.spatial.min_distance,4);assert.equal(created.design.spatial.max_distance,180);assert.equal(created.design.spatial.rolloff,'linear');assert.deepEqual(JSON.parse(sceneJson).find(o=>o.id===created.id).position,[5,2,-3]);
const id=created.id;
const target=JSON.parse((await call('tools/call',{name:'scene_add_object',arguments:{className:'MeshPart',name:'Portal Core',position:[4,2,-3]}})).content[0].text);
const attachedPart=JSON.parse((await call('tools/call',{name:'sfx_attach_to_object',arguments:{id,target_id:target.id,volume:.7,spatial:true,loop:true,min_distance:3,max_distance:120,rolloff:1.4}})).content[0].text);
assert.equal(attachedPart.attached,true);assert.equal(attachedPart.emitter.spatial,true);assert.equal(attachedPart.emitter.loop,true);assert.equal(attachedPart.emitter.max_distance,120);
const attachmentList=JSON.parse((await call('tools/call',{name:'sfx_list_attachments',arguments:{target_id:target.id}})).content[0].text);
assert.equal(attachmentList.length,1);assert.equal(attachmentList[0].sfx_id,id);
const playQueued=JSON.parse((await call('tools/call',{name:'sfx_play_attached',arguments:{id,target_id:target.id}})).content[0].text);assert.equal(playQueued.queued,true);
const stopQueued=JSON.parse((await call('tools/call',{name:'sfx_stop_attached',arguments:{id,target_id:target.id}})).content[0].text);assert.equal(stopQueued.stopped,true);
const detached=JSON.parse((await call('tools/call',{name:'sfx_detach_from_object',arguments:{id,target_id:target.id}})).content[0].text);assert.equal(detached.detached,true);
assert.equal(JSON.parse((await call('tools/call',{name:'sfx_list_attachments',arguments:{target_id:target.id}})).content[0].text).length,0);
const vfxTarget=JSON.parse((await call('tools/call',{name:'scene_add_object',arguments:{className:'ParticleEmitter',name:'Portal Particles',position:[4,3,-3],properties:{rate:35,enabled:true}}})).content[0].text);
const vfxAttached=JSON.parse((await call('tools/call',{name:'sfx_attach_to_object',arguments:{id,target_id:vfxTarget.id,spatial:true,autoplay:true,loop:true,volume:.55}})).content[0].text);
assert.equal(vfxAttached.attached,true);
assert.equal(vfxAttached.target_id,vfxTarget.id);
assert.equal(vfxAttached.emitter.autoplay,true);
assert.equal(vfxAttached.emitter.loop,true);
assert.equal(JSON.parse((await call('tools/call',{name:'sfx_list_attachments',arguments:{}})).content[0].text).length,1,'sound attaches to VFX emitters as well as Blender meshes');
assert.equal(JSON.parse((await call('tools/call',{name:'sfx_detach_from_object',arguments:{id,target_id:vfxTarget.id}})).content[0].text).detached,true);

let design=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id}})).content[0].text);
assert.equal(design.properties.sfx.layers.length,3);
const layer=JSON.parse((await call('tools/call',{name:'sfx_add_layer',arguments:{id,layer:{name:'LFO shimmer',type:'oscillator',frequency:440,lfo_rate:6,lfo_depth:25,gain:.12,duration:.8}}})).content[0].text);
assert.equal(layer.layer.type,'oscillator');
assert.equal(design.properties.sfx.layers[1].chorus,.45);assert.equal(design.properties.sfx.layers[1].chorus_rate,1.4);assert.equal(design.properties.sfx.layers[1].chorus_depth,.7);
const updated=JSON.parse((await call('tools/call',{name:'sfx_update_layer',arguments:{id,layer_id:layer.layer.id,patch:{frequency:660,pan:.6,delay_send:.25}}})).content[0].text);
assert.equal(updated.layer.frequency,660);
const chorusUpdated=JSON.parse((await call('tools/call',{name:'sfx_update_layer',arguments:{id,layer_id:layer.layer.id,patch:{chorus:.8,chorus_rate:2.2,chorus_depth:.6}}})).content[0].text);assert.equal(chorusUpdated.layer.chorus,.8);
const key=JSON.parse((await call('tools/call',{name:'sfx_add_keyframe',arguments:{id,layer_id:layer.layer.id,time:.4,values:{frequency:880,gain:.3,pan:-.5,delay_time:.4,delay_feedback:.65,drive:.7,bitcrush:5,tremolo:.6,chorus:.8,chorus_rate:4,chorus_depth:.75,playback_rate:1.2}}})).content[0].text);assert.equal(key.keyframe_count,1);assert.equal(key.keyframe.values.delayTime,.4);assert.equal(key.keyframe.values.delayFeedback,.65);assert.equal(key.keyframe.values.drive,.7);assert.equal(key.keyframe.values.chorusRate,4);assert.equal(key.keyframe.values.playbackRate,1.2);
const keyRemoved=JSON.parse((await call('tools/call',{name:'sfx_remove_keyframe',arguments:{id,layer_id:layer.layer.id,keyframe_id:key.keyframe.id}})).content[0].text);assert.equal(keyRemoved.removed,true);

const duplicate=JSON.parse((await call('tools/call',{name:'sfx_duplicate_layer',arguments:{id,layer_id:layer.layer.id}})).content[0].text);
assert.notEqual(duplicate.layer.id,layer.layer.id);
const validation=JSON.parse((await call('tools/call',{name:'sfx_validate',arguments:{id}})).content[0].text);
assert.equal(validation.valid,true);
assert.equal(validation.layer_count,5);
const exported=JSON.parse((await call('tools/call',{name:'sfx_export_data',arguments:{id}})).content[0].text);
assert.equal(exported.data.format,'radinVFX-sfx');
assert.equal(exported.data.layers.length,5);
const rendered=JSON.parse((await call('tools/call',{name:'sfx_render_wav',arguments:{id,max_seconds:1.25}})).content[0].text);
assert.equal(rendered.rendered,true);
assert.equal(rendered.mime_type,'audio/wav');
assert.equal(rendered.channels,2);
assert.equal(rendered.bits_per_sample,16);
assert.ok(rendered.byte_length>44);
assert.equal(Buffer.from(rendered.base64,'base64').subarray(0,4).toString(),'RIFF');
assert.equal(Buffer.from(rendered.base64,'base64').subarray(8,12).toString(),'WAVE');
assert.ok(rendered.duration<=1.25 && rendered.frames>0);
const renderedSecond=JSON.parse((await call('tools/call',{name:'sfx_render_wav',arguments:{id,start_seconds:1.25,max_seconds:1.25}})).content[0].text);assert.equal(renderedSecond.rendered,true);assert.ok(renderedSecond.duration>1.1&&renderedSecond.duration<=1.15,'MCP can render the remaining portion of a long SFX design');
assert.ok(rendered.byte_length>44);

const preview=JSON.parse((await call('tools/call',{name:'sfx_preview',arguments:{id}})).content[0].text);assert.equal(preview.previewQueued,true);
const stopped=JSON.parse((await call('tools/call',{name:'sfx_stop',arguments:{id}})).content[0].text);assert.equal(stopped.stopQueued,true);
const luau=JSON.parse((await call('tools/call',{name:'sfx_export_roblox_luau',arguments:{id}})).content[0].text);assert.ok(luau.luau.includes('rbxassetid://<UPLOAD_LAYER_'),'Roblox script marks audio uploads as explicit asset placeholders');


await call('tools/call',{name:'sfx_reorder_layers',arguments:{id,layer_ids:design.properties.sfx.layers.map(l=>l.id).reverse().concat([layer.layer.id,duplicate.layer.id])}});
await call('tools/call',{name:'sfx_remove_layer',arguments:{id,layer_id:duplicate.layer.id}});
await call('tools/call',{name:'sfx_update',arguments:{id,name:'Void Gate v2',duration:3,master_gain:.7,effects:{reverb:.4},spatial:{min_distance:6,max_distance:220,rolloff:'exponential'},position:[9,3,1]}});
const list=JSON.parse((await call('tools/call',{name:'sfx_list'})).content[0].text);
assert.equal(list.length,1);assert.equal(list[0].name,'Void Gate v2');
const spatialFinal=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id}})).content[0].text);assert.equal(spatialFinal.properties.sfx.spatial.min_distance,6);assert.equal(spatialFinal.properties.sfx.spatial.max_distance,220);assert.equal(spatialFinal.properties.sfx.spatial.rolloff,'exponential');assert.deepEqual(spatialFinal.position,[9,3,1]);
const batch=JSON.parse((await call('tools/call',{name:'sfx_batch_edit',arguments:{id,operations:[{action:'add',layer:{name:'Extra texture',type:'texture',waveform:'noise-white',duration:.2}},{action:'update',layer_id:layer.layer.id,patch:{gain:.2}}]}})).content[0].text);
assert.equal(batch.operations,2);
const sample=JSON.parse((await call('tools/call',{name:'sfx_add_layer',arguments:{id,layer:{name:'Embedded sample',type:'sample',waveform:'sample',sample_pcm16:'AQIDBA==',sample_name:'tiny.wav',sample_rate:22050,duration:.1}}})).content[0].text);
assert.equal(sample.layer.sample_pcm16,'AQIDBA==');
const sampleRoundTrip=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id}})).content[0].text);
assert.ok(sampleRoundTrip.properties.sfx.layers.some(l=>l.sample_pcm16==='AQIDBA=='&&l.sample_name==='tiny.wav'),'MCP preserves imported sample bytes and source name');
const attachedExisting=JSON.parse((await call('tools/call',{name:'sfx_attach_to_object',arguments:{id,target_id:'part-1',volume:.7,spatial:true,loop:true,min_distance:3,max_distance:90,rolloff:1.4}})).content[0].text);assert.equal(attachedExisting.attached,true);assert.equal(attachedExisting.emitter.spatial,true);assert.equal(attachedExisting.emitter.loop,true);
const attachments=JSON.parse((await call('tools/call',{name:'sfx_list_attachments',arguments:{target_id:'part-1'}})).content[0].text);assert.equal(attachments.length,1);assert.equal(attachments[0].sfx_id,id);
const blenderSetup=JSON.parse((await call('tools/call',{name:'sfx_export_blender_setup',arguments:{wav_directory:'//audio/'}})).content[0].text);
assert.equal(blenderSetup.attachment_count,1);
assert.ok(blenderSetup.script.includes('bpy.data.speakers.new'));
assert.ok(blenderSetup.script.includes('speaker_data.distance_reference')&&blenderSetup.script.includes('speaker_data.attenuation')&&blenderSetup.script.includes('speaker_data.cone_angle_outer'));
assert.ok(blenderSetup.script.includes('speaker_data.distance_max'));
assert.ok(blenderSetup.script.includes('SFX_FILES'));
assert.equal(blenderSetup.creates_blend_file,false);

const played=JSON.parse((await call('tools/call',{name:'sfx_play_attached',arguments:{id,target_id:'part-1'}})).content[0].text);assert.equal(played.queued,true);
const stoppedAttached=JSON.parse((await call('tools/call',{name:'sfx_stop_attached',arguments:{id,target_id:'part-1'}})).content[0].text);assert.equal(stoppedAttached.stopped,true);
const detachedLegacy=JSON.parse((await call('tools/call',{name:'sfx_detach_from_object',arguments:{id,target_id:'part-1'}})).content[0].text);assert.equal(detachedLegacy.detached,true);


assert.ok(JSON.parse(sceneJson).some(o=>o.id===id&&o.className==='SoundEffect'),'SFX data persists in the shared project scene for app/MCP sync');
const deleted=JSON.parse((await call('tools/call',{name:'sfx_delete',arguments:{id}})).content[0].text);assert.equal(deleted.deleted,true);assert.ok(!JSON.parse(sceneJson).some(o=>o.id===id),'SFX delete removes the shared project object');
console.log('MCP SFX suite passed: procedural design, layer editing, batch, validation, portable recipe export, real WAV render and project persistence.');
