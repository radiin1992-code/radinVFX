import assert from 'node:assert/strict';
import { onRequest } from '../functions/mcp.js';

let clipsJson = '[]';
let playbackJson = '{}';
const scene = [{id:'obj-1',name:'VOID_CORE',className:'Part',position:[0,1,0],rotation:[0,0,0]},{id:'left-leg',name:'Left Leg',className:'MeshPart',position:[-.3,.5,0],rotation:[0,0,0]},{id:'right-leg',name:'Right Leg',className:'MeshPart',position:[.3,.5,0],rotation:[0,0,0]},{id:'torso',name:'Torso',className:'MeshPart',position:[0,1,0],rotation:[0,0,0]},{id:'head',name:'Head',className:'MeshPart',position:[0,2,0],rotation:[0,0,0]},{id:'tail',name:'Tail',className:'MeshPart',position:[0,1,1],rotation:[0,0,0]}];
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
const initializeResponse=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+'x'.repeat(48),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'CI MCP test',version:'1.0'}}})}),env});
assert.equal(initializeResponse.status,200);
assert.equal(initializeResponse.headers.get('mcp-protocol-version'),'2025-11-25','MCP response header negotiates the requested protocol version');
assert.equal((await initializeResponse.json()).result.protocolVersion,'2025-11-25','MCP initialize result matches the negotiated protocol version');
async function call(method,params={}) {
  const response=await onRequest({request:new Request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+'x'.repeat(48),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env});
  const body=await response.json();
  assert.equal(response.status,200);
  assert.ok(!body.error,body.error?.message);
  return body.result;
}
const list=await call('tools/list');
const names=list.tools.map(t=>t.name);
assert.ok(names.includes('animation_create_walk_cycle'),'one-call procedural walk cycle tool is exposed over MCP');
assert.ok(names.includes('animation_create_float_cycle'),'one-call float and hover animation tool is exposed over MCP');
for(const name of ['sfx_create','sfx_generate','sfx_list','sfx_get','sfx_update','sfx_add_layer','sfx_update_layer','sfx_remove_layer','sfx_duplicate_layer','sfx_reorder_layers','sfx_batch_edit','sfx_validate','sfx_export_data','animation_create','animation_add_event','animation_update_event','animation_remove_event','animation_list_events','animation_list','animation_get','animation_update','animation_delete','animation_add_track','animation_add_keyframe','animation_add_triangle_keyframe','animation_update_keyframe','animation_remove_keyframe','animation_remove_track','animation_duplicate_track','animation_batch_keyframes','animation_retime_clip','animation_validate','animation_sample','animation_play','animation_pause','animation_resume','animation_seek','animation_set_speed','animation_stop','animation_bake_samples','animation_export_luau']) assert.ok(names.includes(name),'missing MCP tool '+name);
const floatResult=await call('tools/call',{name:'animation_create_float_cycle',arguments:{name:'Hover',targets:['obj-1'],duration:2,height:.6,sway:.2,drift:0}});
const floatClip=JSON.parse(floatResult.content[0].text);
assert.equal(floatClip.track_count,2);
assert.equal(floatClip.keyframe_count,34);
assert.ok(floatClip.tracks.some(track=>track.target==='obj-1'&&track.property==='position'));
assert.ok(floatClip.tracks.some(track=>track.target==='obj-1'&&track.property==='rotation'));
assert.equal(floatClip.loop_mode,'loop');
const walkResult=await call('tools/call',{name:'animation_create_walk_cycle',arguments:{name:'Kitsune Walk',duration:1.2,fps:30,left_leg:'left-leg',right_leg:'right-leg',torso:'torso',head:'head',tail:'tail',stride:.5,lift:.2,bob:.06,tail_sway:.3}});
const walkClip=JSON.parse(walkResult.content[0].text);
assert.equal(walkClip.name,'Kitsune Walk');
assert.equal(walkClip.track_count,6);
assert.equal(walkClip.keyframe_count,102);
assert.ok(walkClip.tracks.some(track=>track.target==='left-leg'&&track.property==='rotation'));
assert.ok(walkClip.tracks.some(track=>track.target==='torso'&&track.property==='position'));
assert.ok(walkClip.tracks.some(track=>track.target==='tail'&&track.property==='rotation'));
assert.equal(walkClip.loop_mode,'loop');
const created=await call('tools/call',{name:'animation_create',arguments:{name:'VOID Intro',duration:3,fps:60,loop:false}});
const clip=JSON.parse(created.content[0].text);
assert.equal(clip.duration,3);
const pingPongClip=JSON.parse((await call('tools/call',{name:'animation_update',arguments:{clip_id:clip.id,loop_mode:'pingpong'}})).content[0].text);
assert.equal(pingPongClip.loop_mode,'pingpong');
assert.equal(pingPongClip.loop,true,'ping-pong clips are looping clips with a distinct direction mode');

const visibilityEvent=JSON.parse((await call('tools/call',{name:'animation_add_event',arguments:{clip_id:clip.id,time:1,action:'set_visibility',target:'VOID_CORE',value:false}})).content[0].text);
assert.equal(visibilityEvent.action,'set_visibility');
const listedEvents=JSON.parse((await call('tools/call',{name:'animation_list_events',arguments:{clip_id:clip.id}})).content[0].text);
assert.equal(listedEvents.length,1);
const updatedEvent=JSON.parse((await call('tools/call',{name:'animation_update_event',arguments:{clip_id:clip.id,event_id:visibilityEvent.id,patch:{time:1.5,value:true}}})).content[0].text);
assert.equal(updatedEvent.time,1.5);
const removedEvent=JSON.parse((await call('tools/call',{name:'animation_remove_event',arguments:{clip_id:clip.id,event_id:visibilityEvent.id}})).content[0].text);
assert.equal(removedEvent.removed,true);

const trackResult=await call('tools/call',{name:'animation_add_track',arguments:{clip_id:clip.id,target:'VOID_CORE',property:'size'}});
const track=JSON.parse(trackResult.content[0].text);
await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:track.id,time:0,value:[0.2,0.2,0.2]}});
await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:track.id,time:3,value:[3,3,3],easing:'out'}});
const sample=JSON.parse((await call('tools/call',{name:'animation_sample',arguments:{clip_id:clip.id,time:1.5}})).content[0].text);
for(const easing of ["in","out","in_out","smooth","sine","quad","cubic","back","bounce","expo","circ","quart","quint","quint_in_out","sine_in_out","elastic"]){
 const easingTrack=JSON.parse((await call('tools/call',{name:'animation_add_track',arguments:{clip_id:clip.id,target:'VOID_CORE',property:'transparency'}})).content[0].text);
 await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:easingTrack.id,time:0,value:0}});
 await call('tools/call',{name:'animation_add_keyframe',arguments:{clip_id:clip.id,track_id:easingTrack.id,time:3,value:1,easing}});
 const easingSample=JSON.parse((await call('tools/call',{name:'animation_sample',arguments:{clip_id:clip.id,time:1.2}})).content[0].text);
 assert.ok(Number.isFinite(easingSample.values.find(v=>v.track_id===easingTrack.id).value),'animation easing '+easing+' evaluates through MCP');
}
assert.deepEqual(sample.values[0].value,[2.3,2.3,2.3]);
const validation=JSON.parse((await call('tools/call',{name:'animation_validate',arguments:{clip_id:clip.id}})).content[0].text);
assert.equal(validation.valid,true);

const duplicated=JSON.parse((await call('tools/call',{name:'animation_duplicate_track',arguments:{clip_id:clip.id,track_id:track.id,target:'VOID_CORE'}})).content[0].text);assert.notEqual(duplicated.id,track.id);assert.equal(duplicated.keyframes.length,2);
const batchTrack=JSON.parse((await call('tools/call',{name:'animation_add_track',arguments:{clip_id:clip.id,target:'VOID_CORE',property:'brightness'}})).content[0].text);
const batch=JSON.parse((await call('tools/call',{name:'animation_batch_keyframes',arguments:{clip_id:clip.id,operations:[{action:'add',track_id:batchTrack.id,time:.5,value:1},{action:'add',track_id:batchTrack.id,time:1,value:2}]}})).content[0].text);assert.equal(batch.operations,2);
await call('tools/call',{name:'animation_remove_track',arguments:{clip_id:clip.id,track_id:batchTrack.id}});
const baked=JSON.parse((await call('tools/call',{name:'animation_bake_samples',arguments:{clip_id:clip.id,fps:10}})).content[0].text);assert.equal(baked.frames,31);assert.equal(baked.fps,10);
const retimed=JSON.parse((await call('tools/call',{name:'animation_retime_clip',arguments:{clip_id:clip.id,factor:2,new_duration:6}})).content[0].text);assert.equal(retimed.duration,6);
const runtimeEvent=JSON.parse((await call('tools/call',{name:'animation_add_event',arguments:{clip_id:clip.id,time:2,action:'set_visibility',target:'VOID_CORE',value:false}})).content[0].text);assert.equal(runtimeEvent.action,'set_visibility');
const exported=JSON.parse((await call('tools/call',{name:'animation_export_luau',arguments:{clip_id:clip.id}})).content[0].text);
assert.ok(exported.luau.includes('fireEvent(event,reverse)')&&exported.luau.includes('runEvents(elapsed,nextTime,direction<0)'),'generated Roblox Luau executes timeline event markers in both directions');
assert.ok(exported.luau.includes('loopMode=="pingpong"')&&exported.luau.includes('segments<128'),'generated runtime supports bounded ping-pong and multi-boundary playback');
assert.ok(exported.luau.includes('loopMode=="loop"'),'generated runtime supports repeated loop boundaries');
assert.ok(exported.luau.includes('RunService.Heartbeat'));
const playing=JSON.parse((await call('tools/call',{name:'animation_play',arguments:{clip_id:clip.id,speed:1.5}})).content[0].text);
assert.equal(playing.playback.loop_mode,'pingpong');
assert.ok(playing.luau.includes('loopMode=="pingpong"'));
const legacyLoopPlaying=JSON.parse((await call('tools/call',{name:'animation_play',arguments:{clip_id:clip.id,loop:true}})).content[0].text);
assert.equal(legacyLoopPlaying.playback.loop_mode,'loop','explicit legacy loop=true overrides the clip default mode');
assert.equal(playing.playback.playing,true);
assert.ok(playing.luau.includes('Heartbeat'));
await call('tools/call',{name:'animation_pause',arguments:{}});
await call('tools/call',{name:'animation_resume',arguments:{}});
await call('tools/call',{name:'animation_seek',arguments:{time:1}});
await call('tools/call',{name:'animation_set_speed',arguments:{speed:2}});
await call('tools/call',{name:'animation_stop',arguments:{}});


const hairNames=['hair_create_system','hair_set_strand','hair_add_keyframe','hair_generate_motion','hair_validate','hair_export_data'];
for(const name of hairNames) assert.ok(names.includes(name),'missing MCP tool '+name);
const hair=JSON.parse((await call('tools/call',{name:'hair_create_system',arguments:{name:'HeroHair',strand_count:2,segments_per_strand:1000,root:[0,0,0],tip:[0,2,0],radius:.04}})).content[0].text);
assert.equal(hair.className,'HairSystem');
assert.equal(hair.properties.segmentsPerStrand,1000);
assert.equal(hair.properties.strands.length,2);
await call('tools/call',{name:'hair_set_strand',arguments:{system_id:hair.id,strand_index:0,tip:[.2,2.1,0],stiffness:.9,wind:[1,0,0]}});
await call('tools/call',{name:'hair_add_keyframe',arguments:{system_id:hair.id,strand_index:0,time:0,tip:[.2,2.1,0]}});
const hairMotion=JSON.parse((await call('tools/call',{name:'hair_generate_motion',arguments:{system_id:hair.id,motion:'sway',duration:1,fps:12,amplitude:.2}})).content[0].text);
assert.equal(hairMotion.strand_count,2);
const hairValidation=JSON.parse((await call('tools/call',{name:'hair_validate',arguments:{system_id:hair.id}})).content[0].text);
assert.equal(hairValidation.valid,true);
assert.equal(hairValidation.total_mesh_segments,2000);
assert.equal(hairValidation.physics_parts,0);
const hairExport=JSON.parse((await call('tools/call',{name:'hair_export_data',arguments:{system_id:hair.id}})).content[0].text);
assert.equal(hairExport.data.segments_per_strand,1000);

const modelingNames=['modeling_create_mesh','modeling_add_modifier','modeling_remove_modifier','modeling_reorder_modifier','modeling_set_mesh_options','modeling_mesh_set_geometry','modeling_mesh_get_topology','modeling_mesh_edit_triangle','modeling_mesh_edit_vertex','modeling_mesh_stats'];for(const name of modelingNames)assert.ok(names.includes(name),'missing MCP tool '+name);
const vfxNames=['vfx_list','vfx_create_emitter','vfx_update','vfx_emit','vfx_create_attachment','vfx_create_beam','vfx_create_trail','vfx_create_light','vfx_set_enabled','vfx_delete','vfx_validate','vfx_graph_add_node','vfx_graph_connect','vfx_graph_remove_node','vfx_export_luau'];
for(const name of vfxNames) assert.ok(names.includes(name),'missing MCP tool '+name);
const emitter=JSON.parse((await call('tools/call',{name:'vfx_create_emitter',arguments:{name:'VOID_Sparks',rate:80,lifetime:[0.2,0.8],speed:[4,12],lightEmission:0.8,shape:'Sphere',emitterShape:'Sphere',particleShape:'Star',maxParticles:250,flipbookRows:4,flipbookColumns:4}})).content[0].text);
assert.equal(emitter.className,'ParticleEmitter');assert.equal(emitter.properties.emitterShape,'Sphere');assert.equal(emitter.properties.particleShape,'Star');assert.equal(emitter.properties.maxParticles,250);
await call('tools/call',{name:'vfx_emit',arguments:{id:emitter.id,count:120,delay:0.1}});
await call('tools/call',{name:'vfx_update',arguments:{id:emitter.id,properties:{drag:2,timeScale:0.8}}});
const graphGravity=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type:'Gravity',properties:{x:0,y:-9.8,z:0}}})).content[0].text);assert.equal(graphGravity.node.type,'Gravity');const graphVelocity=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type:'VelocityOverLife',properties:{startScale:1,endScale:.1}}})).content[0].text);assert.equal(graphVelocity.node.type,'VelocityOverLife');const graphRotation=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type:'RotationOverLife',properties:{startDegrees:0,endDegrees:720}}})).content[0].text);assert.equal(graphRotation.node.type,'RotationOverLife');const graphA=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type:'CurlNoise',properties:{strength:2,frequency:1.5}}})).content[0].text);const graphB=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type:'AlphaOverLife',properties:{startAlpha:0,endAlpha:1}}})).content[0].text);
const extendedGraphTypes=["Spring","PlaneCollision","Repulsor","RadialForce","Tornado","Dampen","SpeedLimit"];
for(const type of extendedGraphTypes){const added=JSON.parse((await call('tools/call',{name:'vfx_graph_add_node',arguments:{id:emitter.id,type}})).content[0].text);assert.equal(added.node.type,type,'Cloudflare MCP accepts '+type);}await call('tools/call',{name:'vfx_graph_connect',arguments:{id:emitter.id,from:graphA.node.id,to:graphB.node.id}});const at0=JSON.parse((await call('tools/call',{name:'vfx_create_attachment',arguments:{name:'VOID_A0',parent:'VOID_CORE'}})).content[0].text);
const at1=JSON.parse((await call('tools/call',{name:'vfx_create_attachment',arguments:{name:'VOID_A1',parent:'VOID_CORE',position:[0,2,0]}})).content[0].text);
await call('tools/call',{name:'vfx_create_beam',arguments:{name:'VOID_Beam',attachment0:at0.id,attachment1:at1.id,width0:2,width1:0.1}});
await call('tools/call',{name:'vfx_create_trail',arguments:{name:'VOID_Trail',attachment0:at0.id,attachment1:at1.id,lifetime:0.7}});
await call('tools/call',{name:'vfx_create_light',arguments:{name:'VOID_Glow',brightness:3,range:18}});
const vfxValidation=JSON.parse((await call('tools/call',{name:'vfx_validate',arguments:{}})).content[0].text);
assert.equal(vfxValidation.valid,true,'VFX fixture validation failed: '+JSON.stringify(vfxValidation.errors));
const vfxExport=JSON.parse((await call('tools/call',{name:'vfx_export_luau',arguments:{model_name:'VOID'}})).content[0].text);
assert.ok(vfxExport.luau.includes('ParticleEmitter'));
assert.ok(vfxExport.luau.includes('HttpService'));
for(const feature of ['obj.Acceleration','obj.EmissionDirection','obj.ShapeInOut','obj.FlipbookLayout','obj.Width0','obj.WidthScale','obj.LightEmission'])assert.ok(vfxExport.luau.includes(feature),'VFX Luau export includes '+feature);
assert.ok(vfxExport.luau.includes("p.colorSequence or {p.colorStart or '#ffffff',p.colorEnd or '#ffffff'}"), 'VFX export uses editable color gradient endpoints');
await call('tools/call',{name:'vfx_graph_remove_node',arguments:{id:emitter.id,node_id:graphB.node.id}});await call('tools/call',{name:'vfx_set_enabled',arguments:{id:emitter.id,enabled:false}});
await call('tools/call',{name:'vfx_delete',arguments:{id:emitter.id}});
const mesh=JSON.parse((await call('tools/call',{name:'modeling_create_mesh',arguments:{name:'ArrayMesh',primitive:'Cube',detail:16}})).content[0].text);assert.equal(mesh.className,'MeshPart');
await call('tools/call',{name:'modeling_mesh_set_geometry',arguments:{id:mesh.id,positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1],face_colors:['#ff0000','#00ff00']}});
const topology=JSON.parse((await call('tools/call',{name:'modeling_mesh_get_topology',arguments:{id:mesh.id,offset:0,limit:1}})).content[0].text);assert.equal(topology.total_triangles,2);assert.equal(topology.faces.length,1);assert.deepEqual(topology.faces[0].vertex_indices,[0,1,2]);
const movedTriangle=JSON.parse((await call('tools/call',{name:'modeling_mesh_edit_triangle',arguments:{id:mesh.id,triangle_index:0,operation:'move',translation:[0,0,2]}})).content[0].text);assert.equal(movedTriangle.triangles,2);
const movedTriangleAgain=JSON.parse((await call('tools/call',{name:'modeling_mesh_edit_triangle',arguments:{id:mesh.id,triangle_index:0,operation:'move',translation:[0,0,1]}})).content[0].text);assert.equal(movedTriangleAgain.vertices,movedTriangle.vertices,'repeated triangle edits reuse isolated vertices');
const coloredTriangle=JSON.parse((await call('tools/call',{name:'modeling_mesh_edit_triangle',arguments:{id:mesh.id,triangle_index:1,operation:'set_color',color:'#abcdef'}})).content[0].text);assert.equal(coloredTriangle.triangles,2);
const triangleStats=JSON.parse((await call('tools/call',{name:'modeling_mesh_stats',arguments:{id:mesh.id}})).content[0].text);assert.equal(triangleStats.geometryStoredLocally,true);assert.equal(triangleStats.coloredFaces,2);
const triangleTrack=JSON.parse((await call('tools/call',{name:'animation_add_triangle_keyframe',arguments:{clip_id:clip.id,target:mesh.id,triangle_index:0,time:0,points:[[0,0,2],[1,0,2],[1,1,2]],color:'#ff0000'}})).content[0].text);
await call('tools/call',{name:'animation_add_triangle_keyframe',arguments:{clip_id:clip.id,target:mesh.id,triangle_index:0,time:3,points:[[0,0,4],[2,0,4],[2,2,4]],color:'#0000ff',easing:'linear'}});
const triangleSample=JSON.parse((await call('tools/call',{name:'animation_sample',arguments:{clip_id:clip.id,time:1.5}})).content[0].text);const sampledFace=triangleSample.values.find(v=>v.track_id===triangleTrack.track_id);assert.deepEqual(sampledFace.value.points[0],[0,0,3]);assert.equal(sampledFace.value.color,'#800080');
const triangleValidation=JSON.parse((await call('tools/call',{name:'animation_validate',arguments:{clip_id:clip.id}})).content[0].text);assert.equal(triangleValidation.valid,true);assert.ok(triangleValidation.warnings.some(w=>w.includes('meshTriangle')),'mesh triangle tracks clearly warn that Roblox has no direct native mapping');
const modifier=JSON.parse((await call('tools/call',{name:'modeling_add_modifier',arguments:{id:mesh.id,modifier:'radialArray',count:5,spacing:1.4}})).content[0].text);assert.equal(modifier.modifier.type,'radialArray');const solidify=JSON.parse((await call('tools/call',{name:'modeling_add_modifier',arguments:{id:mesh.id,modifier:'solidify',amount:.15}})).content[0].text);assert.equal(solidify.modifier.type,'solidify');const radialWave=JSON.parse((await call('tools/call',{name:'modeling_add_modifier',arguments:{id:mesh.id,modifier:'radialWave',amount:.12}})).content[0].text);assert.equal(radialWave.modifier.type,'radialWave');const shear=JSON.parse((await call('tools/call',{name:'modeling_add_modifier',arguments:{id:mesh.id,modifier:'shearX',amount:.2}})).content[0].text);assert.equal(shear.modifier.type,'shearX');await call('tools/call',{name:'modeling_set_mesh_options',arguments:{id:mesh.id,detail:48,material_preset:'Glass',transmission:.9,ior:1.5}});const stack=JSON.parse((await call('tools/call',{name:'modeling_reorder_modifier',arguments:{id:mesh.id,from_index:0,to_index:1}})).content[0].text);assert.equal(stack.modifier_count,4);const removedTop=JSON.parse((await call('tools/call',{name:'modeling_remove_modifier',arguments:{id:mesh.id,index:1}})).content[0].text);assert.equal(removedTop.modifier_count,3);const removed=JSON.parse((await call('tools/call',{name:'modeling_remove_modifier',arguments:{id:mesh.id,index:0}})).content[0].text);assert.equal(removed.modifier_count,2);


const generatedSfx=JSON.parse((await call('tools/call',{name:'sfx_generate',arguments:{name:'Storm Gate',description:'Layered thunder impact with low sub hit, noisy crack and long airy tail.',duration:3,sample_rate:44100,master_gain:.85,effects:{reverb:.35,reverb_decay:2.4,delay:.1,delay_time:.18,delay_feedback:.2,distortion:.08,compressor:.6},layers:[{name:'Sub impact',type:'sub',waveform:'sine',frequency:52,end_frequency:24,offset:0,duration:.8,attack:.002,decay:.25,sustain:.12,release:.5,gain:.9},{name:'Crack',type:'impact',waveform:'noise-white',frequency:700,end_frequency:120,offset:.03,duration:.45,attack:.001,decay:.2,sustain:.04,release:.2,gain:.7,highpass:180,lowpass:9000,pan:-.2},{name:'Air tail',type:'ambience',waveform:'noise-pink',frequency:900,end_frequency:260,offset:.08,duration:2.8,attack:.08,decay:.5,sustain:.35,release:.8,gain:.28,reverb_send:.7,pan:.15}]}})).content[0].text);
assert.equal(generatedSfx.layer_count,3,'AI-authored SFX can create multiple original layers');
const sfxId=generatedSfx.id;
const sfxList=JSON.parse((await call('tools/call',{name:'sfx_list',arguments:{}})).content[0].text);assert.ok(sfxList.some(x=>x.id===sfxId),'SFX designs are visible through MCP scene storage');
const sfxRead=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id:sfxId}})).content[0].text);assert.equal(sfxRead.properties.sfx.layers.length,3);
const sfxLayer=sfxRead.properties.sfx.layers[0];
await call('tools/call',{name:'sfx_update',arguments:{id:sfxId,name:'Storm Gate Final',duration:3.5,master_gain:.7,effects:{reverb:.45}}});
await call('tools/call',{name:'sfx_update_layer',arguments:{id:sfxId,layer_id:sfxLayer.id,patch:{frequency:68,end_frequency:18,pan:.4,gain:.8}}});
const duplicateSfx=JSON.parse((await call('tools/call',{name:'sfx_duplicate_layer',arguments:{id:sfxId,layer_id:sfxLayer.id,name:'Sub layer double'}})).content[0].text);assert.equal(duplicateSfx.layer.name,'Sub layer double');
const afterDuplicate=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id:sfxId}})).content[0].text);
const reordered=afterDuplicate.properties.sfx.layers.map(l=>l.id).reverse();
await call('tools/call',{name:'sfx_reorder_layers',arguments:{id:sfxId,layer_ids:reordered}});
await call('tools/call',{name:'sfx_batch_edit',arguments:{id:sfxId,operations:[{action:'add',layer:{name:'Sparkle texture',type:'texture',waveform:'noise-pink',frequency:2400,end_frequency:800,duration:.6,gain:.18}},{action:'update',layer_id:duplicateSfx.layer.id,patch:{reverb_send:.8}}]}});
const sfxValidation=JSON.parse((await call('tools/call',{name:'sfx_validate',arguments:{id:sfxId}})).content[0].text);assert.equal(sfxValidation.valid,true);assert.equal(sfxValidation.layer_count,5);
const sfxExport=JSON.parse((await call('tools/call',{name:'sfx_export_data',arguments:{id:sfxId}})).content[0].text);assert.equal(sfxExport.portable,true);assert.equal(sfxExport.data.layers.length,5);
const sfxFinal=JSON.parse((await call('tools/call',{name:'sfx_get',arguments:{id:sfxId}})).content[0].text);assert.equal(sfxFinal.name,'Storm Gate Final');assert.equal(sfxFinal.properties.sfx.duration,3.5);

console.log('radinVFX animation MCP tests passed');
