import { json, auth } from './_shared/radin-auth.js';

const schemas = {
  obj: { type: 'object', properties: {} },
  clip: { type: 'object', properties: { name:{type:'string'}, duration:{type:'number'}, fps:{type:'number'}, loop:{type:'boolean'}, priority:{type:'number'}, id:{type:'string'} } },
  track: { type:'object', properties: { clip_id:{type:'string'}, target:{type:'string'}, property:{type:'string'}, interpolation:{type:'string',enum:['linear','step','in','out','in_out','smooth','sine','quad','cubic','back','bounce','expo','circ','quart','quint','quint_in_out','sine_in_out','elastic']}, id:{type:'string'} }, required:['clip_id','target','property'] },
  key: { type:'object', properties: { clip_id:{type:'string'}, track_id:{type:'string'}, time:{type:'number'}, value:{}, easing:{type:'string',enum:['linear','in','out','in_out','smooth','sine','quad','cubic','step','back','bounce','expo','circ','quart','quint','quint_in_out','sine_in_out','elastic']}, id:{type:'string'} }, required:['clip_id','track_id','time','value'] }
};
const tools = [
 {name:'scene_list',description:'List scene objects',inputSchema:schemas.obj},
 {name:'scene_add_object',description:'Add VFX object',inputSchema:{type:'object',properties:{className:{type:'string',enum:['Part','MeshPart','Attachment','ParticleEmitter','Beam','Trail','PointLight','SpotLight','SurfaceLight','SpecialMesh']},name:{type:'string'},position:{type:'array',items:{type:'number'}},rotation:{type:'array',items:{type:'number'}},size:{type:'array',items:{type:'number'}},color:{type:'string'},properties:{type:'object'}},required:['className']}},
 {name:'scene_update_object',description:'Update scene object',inputSchema:{type:'object',properties:{id:{type:'string'},name:{type:'string'},position:{type:'array',items:{type:'number'}},rotation:{type:'array',items:{type:'number'}},size:{type:'array',items:{type:'number'}},color:{type:'string'},transparency:{type:'number'},properties:{type:'object'}},required:['id']}},
 {name:'scene_transform',description:'Transform any selected scene object: set world position, rotation, scale, opacity/transparency and visibility. This works for meshes, Parts, emitters, lights, beams, trails and attachments.',inputSchema:{type:'object',properties:{id:{type:'string'},position:{type:'array',items:{type:'number'},minItems:3,maxItems:3},rotation:{type:'array',items:{type:'number'},minItems:3,maxItems:3},scale:{type:'array',items:{type:'number'},minItems:3,maxItems:3},opacity:{type:'number',minimum:0,maximum:1},transparency:{type:'number',minimum:0,maximum:1},visible:{type:'boolean'}},required:['id']}},
 {name:'modeling_mesh_stats',description:'Return exact vertex, unique edge, face and triangle counts for an editable mesh, including whether custom geometry is stored locally.',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
 {name:'engine_capabilities',description:'List the full editor and MCP capabilities available to this project-scoped connection, including modeling, mesh editing, VFX, animation, lighting, materials, transforms, validation and export.',inputSchema:schemas.obj},
 {name:'scene_remove_object',description:'Delete scene object',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
 {name:'scene_clear',description:'Clear scene',inputSchema:schemas.obj},
 {name:'scene_validate',description:'Validate scene',inputSchema:schemas.obj},
 {name:'animation_create',description:'Create a timeline clip with duration, FPS and loop settings.',inputSchema:{type:'object',properties:{name:{type:'string'},duration:{type:'number'},fps:{type:'number'},loop:{type:'boolean'},priority:{type:'number'}},required:['name','duration']}},
 {name:'animation_list',description:'List animation clips and their tracks/keyframes.',inputSchema:schemas.obj},
 {name:'animation_get',description:'Get one complete animation clip.',inputSchema:{type:'object',properties:{clip_id:{type:'string'}},required:['clip_id']}},
 {name:'animation_update',description:'Update clip name, duration, FPS or loop.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},name:{type:'string'},duration:{type:'number'},fps:{type:'number'},loop:{type:'boolean'},priority:{type:'number'}},required:['clip_id']}},
 {name:'animation_delete',description:'Delete an animation clip.',inputSchema:{type:'object',properties:{clip_id:{type:'string'}},required:['clip_id']}},
 {name:'animation_add_track',description:'Add a property track targeting a scene object by exact name or id. Supported properties: position, rotation, size, transparency, color, enabled, brightness, range, angle, rate, speed, drag, gravity, gravityVector, gravityX/Y/Z, acceleration, accelerationX/Y/Z, timeScale, velocityInheritance, emissionDirection, orientation, shape, shapeInOut, shapeStyle, emitterShape, shapeRadius, spreadAngle, particleShape, maxParticles, maxSpeed, flipbookRows/Columns/Framerate, sizeStart/End, transparencyStart/End, colorStart/End, lightEmission, lightInfluence, rotationMin/Max, rotSpeedMin/Max, zOffset, lockedToPart, burst, meshSourceId.',inputSchema:schemas.track},
 {name:'animation_add_keyframe',description:'Add a keyframe to a track. Values may be numbers, booleans, hex colors or numeric arrays.',inputSchema:schemas.key},
 {name:'animation_update_keyframe',description:'Update an existing keyframe time/value/easing.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},track_id:{type:'string'},keyframe_id:{type:'string'},time:{type:'number'},value:{},easing:{type:'string'}},required:['clip_id','track_id','keyframe_id']}},
 {name:'animation_remove_keyframe',description:'Remove a keyframe from a track.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},track_id:{type:'string'},keyframe_id:{type:'string'}},required:['clip_id','track_id','keyframe_id']}},
 {name:'animation_validate',description:'Validate clip timing, track targets and keyframes.',inputSchema:{type:'object',properties:{clip_id:{type:'string'}},required:['clip_id']}},
 {name:'animation_sample',description:'Evaluate an animation clip at a specific time and return interpolated property values for preview/runtime.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},time:{type:'number'}},required:['clip_id','time']}},
 {name:'animation_play',description:'Start playback state and return the clip plus generated Roblox Luau runtime. Execute the returned Luau in Roblox to play the animation.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},loop:{type:'boolean'},speed:{type:'number'}},required:['clip_id']}},
 {name:'animation_pause',description:'Pause the active animation clip state.',inputSchema:schemas.obj},
 {name:'animation_resume',description:'Resume the paused animation clip state.',inputSchema:schemas.obj},
 {name:'animation_seek',description:'Set the playhead time in seconds.',inputSchema:{type:'object',properties:{time:{type:'number'}},required:['time']}},
 {name:'animation_set_speed',description:'Set playback speed multiplier between 0.05 and 8.',inputSchema:{type:'object',properties:{speed:{type:'number'}},required:['speed']}},
 {name:'animation_stop',description:'Stop the active animation playback state.',inputSchema:schemas.obj},
 {name:'animation_bake_samples',description:'Bake all animation tracks to dense keyframes at a chosen FPS for export or deterministic playback.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},fps:{type:'integer',minimum:1,maximum:120}},required:['clip_id']}},
 {name:'animation_export_luau',description:'Generate a standalone Roblox Luau script for a clip using RunService interpolation.',inputSchema:{type:'object',properties:{clip_id:{type:'string'},model_path:{type:'string'}},required:['clip_id']}},



 {name:'hair_create_system',description:'Create a high-detail continuous hair/fur strand system. Each strand supports up to 1000 mesh segments with independent root/tip, control points, radius, taper and animation.',inputSchema:{type:'object',properties:{name:{type:'string'},strand_count:{type:'integer',minimum:1,maximum:256},segments_per_strand:{type:'integer',minimum:2,maximum:1000},root:{type:'array',items:{type:'number'}},tip:{type:'array',items:{type:'number'}},control_points:{type:'array',items:{type:'array',items:{type:'number'}}},radius:{type:'number'},tip_radius:{type:'number'},color:{type:'string'},roughness:{type:'number'},glow:{type:'number'},seed:{type:'integer'}},required:['name']}},
 {name:'hair_set_strand',description:'Edit an individual hair strand or selected strand range: root, tip, curve control points, radius, taper, stiffness, damping, gravity and wind response.',inputSchema:{type:'object',properties:{system_id:{type:'string'},strand_index:{type:'integer'},strand_indices:{type:'array',items:{type:'integer'}},root:{type:'array',items:{type:'number'}},tip:{type:'array',items:{type:'number'}},control_points:{type:'array',items:{type:'array',items:{type:'number'}}},radius:{type:'number'},tip_radius:{type:'number'},stiffness:{type:'number'},damping:{type:'number'},gravity:{type:'array',items:{type:'number'}},wind:{type:'array',items:{type:'number'}},color:{type:'string'}},required:['system_id']}},
 {name:'hair_add_keyframe',description:'Add an animation keyframe to one hair strand at a precise time.',inputSchema:{type:'object',properties:{system_id:{type:'string'},strand_index:{type:'integer'},time:{type:'number'},root:{type:'array',items:{type:'number'}},tip:{type:'array',items:{type:'number'}},control_points:{type:'array',items:{type:'array',items:{type:'number'}}},rotation:{type:'array',items:{type:'number'}},radius:{type:'number'},easing:{type:'string'}},required:['system_id','strand_index','time']}},
 {name:'hair_generate_motion',description:'Generate secondary motion keyframes for hair: sway, bounce, flutter, wind, follow-through or shake, with staggered phase and root-to-tip delay.',inputSchema:{type:'object',properties:{system_id:{type:'string'},motion:{type:'string',enum:['sway','bounce','flutter','wind','follow_through','shake','custom']},duration:{type:'number'},fps:{type:'integer'},amplitude:{type:'number'},frequency:{type:'number'},phase_spread:{type:'number'},tip_lag:{type:'number'},wind:{type:'array',items:{type:'number'}},seed:{type:'integer'}},required:['system_id','motion','duration']}},
 {name:'hair_validate',description:'Validate hair topology, segment budgets and animation keyframes.',inputSchema:{type:'object',properties:{system_id:{type:'string'}},required:['system_id']}},
 {name:'hair_export_data',description:'Export hair system geometry resolution, per-strand data and animation curves for a skinned-mesh pipeline.',inputSchema:{type:'object',properties:{system_id:{type:'string'},format:{type:'string',enum:['json']},model_name:{type:'string'}},required:['system_id']}},
 {name:'modeling_create_mesh',description:'Create an editable procedural MeshPart in the radinVFX editor using radinBLENDER mesh primitives.',inputSchema:{type:'object',properties:{name:{type:'string'},primitive:{type:'string',enum:['Cube','Box','Sphere','Icosphere','UVSphere','Torus','TorusKnot','Cylinder','Cone','Capsule','Plane','Grid','Circle','Ring','Helix','Gear','Star','Heart','Crystal','Wedge','Brick','Pyramid','Octahedron','Prism','Pipe','Dome','Bowl','Vase','Mobius','Terrain','Stairs','Arrow','Diamond']},detail:{type:'integer',minimum:6,maximum:64},position:{type:'array',items:{type:'number'}},rotation:{type:'array',items:{type:'number'}},scale:{type:'array',items:{type:'number'}},color:{type:'string'},material:{type:'string'},glow:{type:'number'}},required:['primitive']}},
 {name:'modeling_transform',description:'Set position, rotation and scale for a modeled mesh object.',inputSchema:{type:'object',properties:{id:{type:'string'},position:{type:'array',items:{type:'number'}},rotation:{type:'array',items:{type:'number'}},scale:{type:'array',items:{type:'number'}}},required:['id']}},
 {name:'modeling_add_modifier',description:'Add a non-destructive Blender-style modifier. Supports subdivision, weld, extrude, shell/solidify, mirror, linear/radial arrays, smoothing, relax, inflate, spherize, squash, pinch, flatten, axis-specific twist/bend/shear, bulge, ripple, radial wave, taper, noise/displacement, decimation and pivot operations.',inputSchema:{type:'object',properties:{id:{type:'string'},modifier:{type:'string'},amount:{type:'number'},seed:{type:'number'},count:{type:'integer',minimum:2,maximum:8},spacing:{type:'number'}},required:['id','modifier']}},
 {name:'modeling_remove_modifier',description:'Remove one modifier from a mesh stack by index.',inputSchema:{type:'object',properties:{id:{type:'string'},index:{type:'integer'}},required:['id','index']}},
 {name:'modeling_reorder_modifier',description:'Move a modifier within the non-destructive stack.',inputSchema:{type:'object',properties:{id:{type:'string'},from_index:{type:'integer'},to_index:{type:'integer'}},required:['id','from_index','to_index']}},
 {name:'modeling_set_mesh_options',description:'Set procedural mesh resolution, PBR preset, roughness, metalness, clearcoat, transmission, sheen and emissive properties.',inputSchema:{type:'object',properties:{id:{type:'string'},detail:{type:'integer',minimum:6,maximum:64},material_preset:{type:'string',enum:['Standard','Metal','Glass','Neon','Rubber','Ceramic','Hologram','Clay']},roughness:{type:'number'},metalness:{type:'number'},clearcoat:{type:'number'},clearcoat_roughness:{type:'number'},transmission:{type:'number'},ior:{type:'number'},sheen:{type:'number'},sheen_roughness:{type:'number'},emissive_color:{type:'string'},emissive_intensity:{type:'number'},wireframe:{type:'boolean'},flat_shading:{type:'boolean'},double_sided:{type:'boolean'},depth_write:{type:'boolean'},cast_shadow:{type:'boolean'},receive_shadow:{type:'boolean'}},required:['id']}},
 {name:'modeling_sculpt',description:'Sculpt a procedural mesh with a brush-like deformation. Modes: inflate, smooth, flatten, noise, grab, pinch, twist. Stores sculpt operations in the mesh modifier stack for editor preview.',inputSchema:{type:'object',properties:{id:{type:'string'},mode:{type:'string',enum:['inflate','smooth','flatten','noise','grab','pinch','twist']},strength:{type:'number'},radius:{type:'number'},seed:{type:'number'},center:{type:'array',items:{type:'number'}}},required:['id','mode']}},
 {name:'modeling_set_material',description:'Set mesh material and surface appearance.',inputSchema:{type:'object',properties:{id:{type:'string'},material:{type:'string'},color:{type:'string'},roughness:{type:'number'},metalness:{type:'number'},transparency:{type:'number'},emissive:{type:'string'},emissiveIntensity:{type:'number'}},required:['id']}},
 {name:'modeling_set_glow',description:'Set a subtle or strong emissive glow on a mesh, including low-intensity glow.',inputSchema:{type:'object',properties:{id:{type:'string'},color:{type:'string'},intensity:{type:'number'},enabled:{type:'boolean'}},required:['id','intensity']}},
 {name:'modeling_validate',description:'Validate modeled mesh objects, modifier settings and geometry limits.',inputSchema:schemas.obj},
 {name:'vfx_list',description:'List all VFX objects in the current scene.',inputSchema:schemas.obj},
 {name:'vfx_create_emitter',description:'Create a configurable Roblox ParticleEmitter with texture, emission, lifetime, speed, spread, drag, acceleration, size, transparency, color, rotation, light, flipbook and simulation settings.',inputSchema:{type:'object',properties:{name:{type:'string'},parent:{type:'string'},texture:{type:'string'},rate:{type:'number'},enabled:{type:'boolean'},lifetime:{type:'array',items:{type:'number'}},speed:{type:'array',items:{type:'number'}},spread:{type:'array',items:{type:'number'}},acceleration:{type:'array',items:{type:'number'}},gravityVector:{type:'array',items:{type:'number'}},gravity:{type:'number'},drag:{type:'number'},windAffectsDrag:{type:'boolean'},emissionDirection:{type:'string',enum:['Right','Top','Back','Left','Bottom','Front']},orientation:{type:'string',enum:['FacingCamera','FacingCameraWorldUp','VelocityParallel','VelocityPerpendicular']},shape:{type:'string',enum:['Box','Sphere','Cylinder','Disc']},shapeInOut:{type:'string',enum:['Outward','Inward','InAndOut']},shapeStyle:{type:'string',enum:['Volume','Surface']},shapePartial:{type:'number'},size:{type:'array'},transparency:{type:'array'},colorSequence:{type:'array'},rotation:{type:'array'},rotSpeed:{type:'array'},lightEmission:{type:'number'},lightInfluence:{type:'number'},brightness:{type:'number'},zOffset:{type:'number'},lockedToPart:{type:'boolean'},velocityInheritance:{type:'number'},squash:{type:'array'},timeScale:{type:'number'},maxParticles:{type:'integer'},particleShape:{type:'string',enum:['Circle','Soft','Square','Diamond','Star']},transparencyStart:{type:'number'},transparencyEnd:{type:'number'},sizeStart:{type:'number'},sizeEnd:{type:'number'},flipbookRows:{type:'integer'},flipbookColumns:{type:'integer'},flipbookFramerate:{type:'number'},flipbookMode:{type:'string',enum:['Loop','OneShot','PingPong','Random']},flipbookStartRandom:{type:'boolean'},flipbookBlendFrames:{type:'boolean'},colorStart:{type:'string'},colorEnd:{type:'string'},emitterShape:{type:'string',enum:['Point','Sphere','Box','Cylinder','Disc','Ring','Line','Mesh Surface']},shapeRadius:{type:'number'},spreadAngle:{type:'number'},properties:{type:'object'}}}},
 {name:'vfx_update',description:'Update emitter physics, direction, shape, lifetime curves, sprite, flipbook, beams, trails and lights. Pass extra supported engine options in properties.',inputSchema:{type:'object',properties:{id:{type:'string'},name:{type:'string'},enabled:{type:'boolean'},texture:{type:'string'},rate:{type:'number'},lifetime:{type:'array'},speed:{type:'array'},spread:{type:'array'},acceleration:{type:'array'},gravityVector:{type:'array'},gravity:{type:'number'},drag:{type:'number'},windAffectsDrag:{type:'boolean'},transparency:{type:'array',items:{oneOf:[{type:'number'},{type:'object',properties:{time:{type:'number'},value:{type:'number'},v:{type:'number'}}}]}},color:{type:'string'},rotation:{type:'array',items:{type:'number'}},rotSpeed:{type:'array',items:{type:'number'}},lightEmission:{type:'number'},lightInfluence:{type:'number'},brightness:{type:'number'},zOffset:{type:'number'},lockedToPart:{type:'boolean'},squash:{type:'array',items:{oneOf:[{type:'number'},{type:'object',properties:{time:{type:'number'},value:{type:'number'},v:{type:'number'}}}]}},emissionDirection:{type:'string',enum:['Right','Top','Back','Left','Bottom','Front']},orientation:{type:'string',enum:['FacingCamera','FacingCameraWorldUp','VelocityParallel','VelocityPerpendicular']},shape:{type:'string',enum:['Box','Sphere','Cylinder','Disc']},shapeInOut:{type:'string',enum:['Outward','Inward','InAndOut']},shapeStyle:{type:'string',enum:['Volume','Surface']},shapePartial:{type:'number'},emitterShape:{type:'string',enum:['Point','Sphere','Box','Cylinder','Disc','Ring','Line','Mesh Surface']},shapeRadius:{type:'number'},spreadAngle:{type:'number'},colorSequence:{type:'array',items:{oneOf:[{type:'string'},{type:'object',properties:{time:{type:'number'},color:{type:'string'},value:{type:'string'}}}]}},size:{type:'array',items:{oneOf:[{type:'number'},{type:'object',properties:{time:{type:'number'},value:{type:'number'},v:{type:'number'}}}]}},maxParticles:{type:'integer'},particleShape:{type:'string',enum:['Circle','Soft','Square','Diamond','Star']},transparencyStart:{type:'number'},transparencyEnd:{type:'number'},sizeStart:{type:'number'},sizeEnd:{type:'number'},flipbookRows:{type:'integer'},flipbookColumns:{type:'integer'},flipbookFramerate:{type:'number'},flipbookMode:{type:'string',enum:['Loop','OneShot','PingPong','Random']},flipbookStartRandom:{type:'boolean'},flipbookBlendFrames:{type:'boolean'},colorStart:{type:'string'},colorEnd:{type:'string'},timeScale:{type:'number'},velocityInheritance:{type:'number'},properties:{type:'object'}},required:['id']}},
 {name:'vfx_graph_add_node',description:'Add a live particle graph node. Choose CustomField to author an original effect from safe mathematical formulas instead of a preset: ax, ay, az control acceleration; sizeScale controls size; alpha controls opacity; rotation controls spin. Formula variables: x,y,z,vx,vy,vz,t,life,age,pi,e. Functions: sin,cos,tan,abs,sqrt,min,max,pow,exp,log,floor,ceil,fract,clamp,smoothstep. Operators: + - * / % ^. Example: ax=sin(t*3+x)*2, ay=cos(t*2)*1.5, sizeScale=0.2+age, alpha=1-age. Other available graph operators: Force, Gravity, Spring, PlaneCollision, SineForce, VelocityOverLife, RotationOverLife, Turbulence, VelocityScale, Drag, Attractor, Repulsor, RadialForce, Vortex, Tornado, Dampen, SpeedLimit, Noise, CurlNoise, Wind, Orbit, Collision, ColorOverLife, SizeOverLife, AlphaOverLife.',inputSchema:{type:'object',properties:{id:{type:'string'},type:{type:'string',enum:["CustomField","Force","Gravity","Spring","PlaneCollision","SineForce","VelocityOverLife","RotationOverLife","Turbulence","VelocityScale","Drag","Attractor","Repulsor","RadialForce","Vortex","Tornado","Dampen","SpeedLimit","Noise","CurlNoise","Wind","Orbit","Collision","ColorOverLife","SizeOverLife","AlphaOverLife"]},properties:{type:'object'}},required:['id','type']}},
 {name:'vfx_graph_connect',description:'Connect two particle graph nodes; cycles are rejected.',inputSchema:{type:'object',properties:{id:{type:'string'},from:{type:'string'},to:{type:'string'}},required:['id','from','to']}},
 {name:'vfx_graph_remove_node',description:'Remove a graph node and all connected links.',inputSchema:{type:'object',properties:{id:{type:'string'},node_id:{type:'string'}},required:['id','node_id']}},
 {name:'vfx_emit',description:'Configure or trigger a particle burst; stores burst count and timing for runtime export.',inputSchema:{type:'object',properties:{id:{type:'string'},count:{type:'integer'},delay:{type:'number'},repeat_count:{type:'integer'},repeat_delay:{type:'number'}},required:['id','count']}},
 {name:'vfx_create_attachment',description:'Create an Attachment node with local position and orientation.',inputSchema:{type:'object',properties:{name:{type:'string'},parent:{type:'string'},position:{type:'array',items:{type:'number'}},rotation:{type:'array',items:{type:'number'}}}}},
 {name:'vfx_create_beam',description:'Create a Beam between two attachment references with width, curve, segments, color, transparency, texture and light controls.',inputSchema:{type:'object',properties:{name:{type:'string'},attachment0:{type:'string'},attachment1:{type:'string'},width0:{type:'number'},width1:{type:'number'},curve0:{type:'number'},curve1:{type:'number'},segments:{type:'integer'},faceCamera:{type:'boolean'},texture:{type:'string'},textureSpeed:{type:'number'},textureLength:{type:'number'},colorSequence:{type:'array'},transparency:{type:'array'},lightEmission:{type:'number'},lightInfluence:{type:'number'},enabled:{type:'boolean'}},required:['attachment0','attachment1']}},
 {name:'vfx_create_trail',description:'Create a Trail between two attachments with lifetime, width, color, transparency, texture and light settings.',inputSchema:{type:'object',properties:{name:{type:'string'},attachment0:{type:'string'},attachment1:{type:'string'},lifetime:{type:'number'},minLength:{type:'number'},widthScale:{type:'array'},colorSequence:{type:'array'},transparency:{type:'array'},texture:{type:'string'},textureMode:{type:'string'},textureLength:{type:'number'},lightEmission:{type:'number'},lightInfluence:{type:'number'},enabled:{type:'boolean'}},required:['attachment0','attachment1']}},
 {name:'vfx_create_light',description:'Create PointLight, SpotLight or SurfaceLight with range, brightness, color, shadows and angle.',inputSchema:{type:'object',properties:{name:{type:'string'},className:{type:'string',enum:['PointLight','SpotLight','SurfaceLight']},parent:{type:'string'},color:{type:'string'},brightness:{type:'number'},range:{type:'number'},angle:{type:'number'},shadows:{type:'boolean'},enabled:{type:'boolean'}}}},
 {name:'vfx_set_enabled',description:'Enable or disable a VFX object by id.',inputSchema:{type:'object',properties:{id:{type:'string'},enabled:{type:'boolean'}},required:['id','enabled']}},
 {name:'vfx_delete',description:'Delete a VFX object by id.',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
 {name:'vfx_validate',description:'Validate VFX references, emitter ranges, attachment links and scene limits.',inputSchema:schemas.obj},
 {name:'vfx_export_luau',description:'Export scene VFX settings as Roblox Luau creation/runtime code. Review and run the generated script in Roblox Studio.',inputSchema:{type:'object',properties:{model_name:{type:'string'}},}},
];

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const ease = (t,e='linear') => e==='step'?0:e==='in'?t*t:e==='out'?1-(1-t)*(1-t):e==='in_out'?t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2:e==='smooth'?t*t*(3-2*t):e==='sine'?1-Math.cos(t*Math.PI/2):e==='quad'?t*t:e==='cubic'?t*t*t:e==='back'?1+2.70158*Math.pow(t-1,3)+1.70158*Math.pow(t-1,2):e==='bounce'?t<1/2.75?7.5625*t*t:t<2/2.75?7.5625*(t-=1.5/2.75)*t+.75:t<2.5/2.75?7.5625*(t-=2.25/2.75)*t+.9375:7.5625*(t-=2.625/2.75)*t+.984375:e==='expo'?t===0?0:1-Math.pow(2,-10*t):e==='circ'?1-Math.sqrt(1-t*t):e==='quart'?t*t*t*t:e==='quint'?t*t*t*t*t:e==='quint_in_out'?t<.5?16*t*t*t*t*t:1-Math.pow(-2*t+2,5)/2:e==='sine_in_out'?-(Math.cos(Math.PI*t)-1)/2:e==='elastic'?(t===0||t===1?t:Math.pow(2,-10*t)*Math.sin((t*10-.75)*(2*Math.PI/3))+1):t;
function interp(a,b,t){
 if(typeof a==='number'&&typeof b==='number') return a+(b-a)*t;
 if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length) return a.map((v,i)=>interp(v,b[i],t));
 if(typeof a==='string'&&typeof b==='string'&&/^#[0-9a-f]{6}$/i.test(a)&&/^#[0-9a-f]{6}$/i.test(b)){const x=a.slice(1),y=b.slice(1);return '#'+[0,2,4].map(i=>Math.round(parseInt(x.slice(i,i+2),16)+(parseInt(y.slice(i,i+2),16)-parseInt(x.slice(i,i+2),16))*t).toString(16).padStart(2,'0')).join('')}
 return t<1?a:b;
}
function sampleClip(clip,time){
 const t=clamp(time,0,clip.duration), values=[];
 for(const tr of clip.tracks||[]){
  const ks=[...(tr.keyframes||[])].sort((a,b)=>a.time-b.time); if(!ks.length)continue;
  let v=ks[0].value;
  if(t>=ks[ks.length-1].time)v=ks[ks.length-1].value;
  else for(let i=0;i<ks.length-1;i++){const a=ks[i],b=ks[i+1];if(t>=a.time&&t<=b.time){const span=Math.max(.000001,b.time-a.time);v=interp(a.value,b.value,ease(clamp((t-a.time)/span,0,1),b.easing||tr.interpolation||'linear'));break}}
  values.push({target:tr.target,property:tr.property,value:v,track_id:tr.id});
 }
 return {clip_id:clip.id,time:t,values};
}
function makeLuau(clip,modelPath='workspace',speed=1){
 const payload=JSON.stringify(clip).replace(/\\/g,'\\\\').replace(/"/g,'\\"');
 return `-- radinVFX animation: ${clip.name}
-- Generated runtime. Place in a Script under the target Model or adjust MODEL.
local RunService = game:GetService("RunService")
local MODEL = ${modelPath}
local CLIP = game:GetService("HttpService"):JSONDecode("${payload}")
local function findTarget(name)
 return MODEL:FindFirstChild(name, true)
end
local function mix(a,b,t,prop)
 if typeof(a)=="number" and typeof(b)=="number" then return a+(b-a)*t end
 if type(a)=="table" and type(b)=="table" and #a==3 and #b==3 then return Vector3.new(a[1],a[2],a[3]):Lerp(Vector3.new(b[1],b[2],b[3]),t) end
 if prop=="color" then local function c(v) if typeof(v)=="string" then return Color3.fromRGB(tonumber(v:sub(2,3),16),tonumber(v:sub(4,5),16),tonumber(v:sub(6,7),16)) end return v end; return c(a):Lerp(c(b),t) end
 if typeof(a)=="Vector3" and typeof(b)=="Vector3" then return a:Lerp(b,t) end
 if typeof(a)=="Color3" and typeof(b)=="Color3" then return a:Lerp(b,t) end
 return t<1 and a or b
end
local function ease(t,e)
 if e=="in" then return t*t elseif e=="out" then return 1-(1-t)*(1-t) elseif e=="in_out" then return t<.5 and 2*t*t or 1-((-2*t+2)^2)/2 elseif e=="step" then return 0 elseif e=="smooth" then return t*t*(3-2*t) elseif e=="sine" then return 1-math.cos(t*math.pi/2) elseif e=="quad" then return t*t elseif e=="cubic" then return t*t*t elseif e=="back" then return 1+2.70158*(t-1)^3+1.70158*(t-1)^2 elseif e=="bounce" then if t<1/2.75 then return 7.5625*t*t elseif t<2/2.75 then t=t-1.5/2.75;return 7.5625*t*t+.75 elseif t<2.5/2.75 then t=t-2.25/2.75;return 7.5625*t*t+.9375 else t=t-2.625/2.75;return 7.5625*t*t+.984375 end end
 return t
end
local function color(v) if typeof(v)=="string" and v:match("^#%x%x%x%x%x%x$") then return Color3.fromRGB(tonumber(v:sub(2,3),16),tonumber(v:sub(4,5),16),tonumber(v:sub(6,7),16)) end return v end
local function vec(v) if type(v)=="table" and #v==3 then return Vector3.new(v[1],v[2],v[3]) end return v end
local function sample(track,t)
 local k=track.keyframes; table.sort(k,function(a,b)return a.time<b.time end)
 if #k==0 then return nil end
 if t<=k[1].time then return k[1].value end
 for i=1,#k-1 do local a,b=k[i],k[i+1]; if t<=b.time then local f=ease(math.clamp((t-a.time)/math.max(.00001,b.time-a.time),0,1),b.easing or track.interpolation); return mix(a.value,b.value,f,track.property) end end
 return k[#k].value
end
local function apply(track,value)
 local obj=findTarget(track.target); if not obj then return end
 local p=track.property
 if p=="position" and obj:IsA("BasePart") then obj.Position=vec(value)
 elseif p=="size" and obj:IsA("BasePart") then obj.Size=vec(value)
 elseif p=="rotation" and obj:IsA("BasePart") then local v=vec(value); obj.Orientation=v
 elseif p=="transparency" and obj:IsA("BasePart") then obj.Transparency=value
 elseif p=="color" and obj:IsA("BasePart") then obj.Color=color(value)
 elseif p=="enabled" and obj:IsA("ParticleEmitter") then obj.Enabled=value
 elseif p=="rate" and obj:IsA("ParticleEmitter") then obj.Rate=value
 elseif p=="brightness" and (obj:IsA("PointLight") or obj:IsA("SpotLight") or obj:IsA("SurfaceLight")) then obj.Brightness=value
 elseif p=="range" and (obj:IsA("PointLight") or obj:IsA("SpotLight") or obj:IsA("SurfaceLight")) then obj.Range=value
 elseif p=="angle" and (obj:IsA("SpotLight") or obj:IsA("SurfaceLight")) then obj.Angle=value
 elseif p=="speed" and obj:IsA("ParticleEmitter") then obj.Speed=NumberRange.new(value[1],value[2])
 elseif p=="drag" and obj:IsA("ParticleEmitter") then obj.Drag=value
 elseif p=="gravity" and obj:IsA("ParticleEmitter") then obj.Acceleration=Vector3.new(0,value,0)
 elseif p=="timeScale" and obj:IsA("ParticleEmitter") then obj.TimeScale=value
 elseif p=="sizeStart" and obj:IsA("ParticleEmitter") then obj.Size=NumberSequence.new(value,0)
 elseif p=="sizeEnd" and obj:IsA("ParticleEmitter") then obj.Size=NumberSequence.new(0,value)
 elseif p=="transparencyEnd" and obj:IsA("ParticleEmitter") then obj.Transparency=NumberSequence.new(0,value)
 elseif p=="lightEmission" and obj:IsA("ParticleEmitter") then obj.LightEmission=value
 elseif p=="lightInfluence" and obj:IsA("ParticleEmitter") then obj.LightInfluence=value
 elseif p=="transparencyStart" and obj:IsA("ParticleEmitter") then obj.Transparency=NumberSequence.new(value)
 elseif p=="enabled" and (obj:IsA("PointLight") or obj:IsA("SpotLight") or obj:IsA("SurfaceLight")) then obj.Enabled=value end
end
local duration=CLIP.duration or 1; local elapsed=0; local speed=${speed}; local looped=${clip.loop?'true':'false'}
local connection; connection=RunService.Heartbeat:Connect(function(dt)
 elapsed+=dt*speed
 if elapsed>=duration then if looped then elapsed%=duration else elapsed=duration end end
 for _,track in ipairs(CLIP.tracks or {}) do local v=sample(track,elapsed); if v~=nil then apply(track,v) end end
 if elapsed>=duration and not looped then connection:Disconnect() end
end)
`;
}
async function loadAnimations(db,tid){
 await db.prepare("INSERT OR IGNORE INTO animations(token_id,clips_json,playback_json) VALUES(?, '[]', '{}')").bind(tid).run();
 const row=await db.prepare("SELECT clips_json,playback_json FROM animations WHERE token_id=?").bind(tid).first();
 let clips=[],playback={};try{clips=JSON.parse(row?.clips_json||'[]')}catch{}try{playback=JSON.parse(row?.playback_json||'{}')}catch{}
 return {clips,playback};
}
async function saveAnimations(db,tid,clips,playback){
 await db.prepare("INSERT INTO animations(token_id,clips_json,playback_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(token_id) DO UPDATE SET clips_json=excluded.clips_json,playback_json=excluded.playback_json,updated_at=excluded.updated_at").bind(tid,JSON.stringify(clips),JSON.stringify(playback||{}),now()).run();
}
function findClip(clips,id){const c=clips.find(x=>x.id===id);if(!c)throw Error('Animation clip not found: '+id);return c}
function validateClip(clip,scene){
 const errors=[],warnings=[];
 if(!(clip.duration>0&&clip.duration<=3600))errors.push('Duration must be between 0 and 3600 seconds');
 if(!(clip.fps>=1&&clip.fps<=240))errors.push('FPS must be between 1 and 240');
 const ids=new Set((scene||[]).map(x=>x.id)),names=new Set((scene||[]).map(x=>x.name));
 for(const tr of clip.tracks||[]){
  if(!ids.has(tr.target)&&!names.has(tr.target))errors.push('Missing target: '+tr.target);
  if(!['position','rotation','size','transparency','color','enabled','brightness','range','angle','rate','speed','drag','gravity','timeScale','lightEmission','lightInfluence','sizeStart','sizeEnd','transparencyStart','transparencyEnd'].includes(tr.property))errors.push('Unsupported property: '+tr.property);
  if(!tr.keyframes?.length)warnings.push('Track '+tr.id+' has no keyframes');
  const ks=[...(tr.keyframes||[])].sort((a,b)=>a.time-b.time);
  for(let i=0;i<ks.length;i++){if(ks[i].time<0||ks[i].time>clip.duration)errors.push('Keyframe outside clip duration in '+tr.id);if(i&&ks[i].time===ks[i-1].time)errors.push('Duplicate keyframe time in '+tr.id)}
 }
 return {valid:errors.length===0,errors,warnings,track_count:clip.tracks?.length||0,keyframe_count:(clip.tracks||[]).reduce((n,t)=>n+(t.keyframes?.length||0),0)};
}

export async function onRequest({request,env}){
 const supportedVersions=['2025-11-25','2025-06-18','2025-03-26'];
 const requestedHeader=request.headers.get('mcp-protocol-version');
 const headersFor=version=>({'mcp-protocol-version':version,'access-control-allow-origin':'*','cache-control':'no-store'});
 const corsHeaders={'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'Authorization,Content-Type,Accept,Mcp-Protocol-Version','access-control-max-age':'86400'};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders});
 if(request.method!=='POST')return json({error:'MCP requires POST'},405,corsHeaders);
 let q={};
 try{q=await request.json()}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400,corsHeaders)}
 const requestedBody=q?.method==='initialize'?q?.params?.protocolVersion:null;
 const protocolVersion=supportedVersions.includes(requestedBody)?requestedBody:(supportedVersions.includes(requestedHeader)?requestedHeader:supportedVersions[0]);
 const headers=headersFor(protocolVersion);
 const tid=await auth(request,env);if(!tid)return json({jsonrpc:'2.0',id:q.id??null,error:{code:-32001,message:'Unauthorized'}},401,{...headers,'www-authenticate':'Bearer resource_metadata="https://radinvfx-mcp-gateway.radiin1992.workers.dev/.well-known/oauth-protected-resource", scope="mcp:tools"'});
 try{
  const m=q.method,p=q.params||{};let result=null;
  if(m==='initialize')result={protocolVersion,capabilities:{tools:{listChanged:false}},serverInfo:{name:'radinVFX Cloudflare MCP',version:'1.2.0'}};
  else if(m==='ping')result={};
  else if(m==='tools/list')result={tools};
  else if(m==='notifications/initialized')return new Response(null,{status:202,headers});
  else if(m==='tools/call'){
   const a=p.arguments||{},db=env.RADINVFX_DB;let out;
   if(p.name.startsWith('animation_')){
    const state=await loadAnimations(db,tid);const clips=state.clips;let playback=state.playback;let changed=!['animation_list','animation_get','animation_validate','animation_sample','animation_export_luau'].includes(p.name);
    if(p.name==='animation_create'){
     if(!(a.duration>0&&a.duration<=3600))throw Error('duration must be 0..3600 seconds');
     out={id:uid(),name:a.name,duration:a.duration,fps:a.fps||60,loop:!!a.loop,priority:a.priority||1,tracks:[],created_at:now()};clips.push(out);
    }else if(p.name==='animation_list')out=clips;
    else if(p.name==='animation_get')out=findClip(clips,a.clip_id);
    else if(p.name==='animation_update'){out=findClip(clips,a.clip_id);for(const k of ['name','duration','fps','loop','priority'])if(a[k]!==undefined)out[k]=a[k];}
    else if(p.name==='animation_delete'){const n=clips.length;const next=clips.filter(c=>c.id!==a.clip_id);if(next.length===n)throw Error('Animation clip not found');clips.splice(0,clips.length,...next);if(playback.clip_id===a.clip_id)Object.keys(playback).forEach(k=>delete playback[k]);out={deleted:true,clip_id:a.clip_id};}
    else if(p.name==='animation_add_track'){const c=findClip(clips,a.clip_id);out={id:uid(),target:a.target,property:a.property,interpolation:a.interpolation||'linear',keyframes:[]};c.tracks.push(out);}
    else if(p.name==='animation_add_keyframe'){const c=findClip(clips,a.clip_id),tr=c.tracks.find(x=>x.id===a.track_id);if(!tr)throw Error('Track not found');if(a.time<0||a.time>c.duration)throw Error('Keyframe time outside clip duration');out={id:uid(),time:a.time,value:a.value,easing:a.easing||'linear'};const old=tr.keyframes.findIndex(k=>k.time===a.time);if(old>=0)tr.keyframes[old]=out;else tr.keyframes.push(out);tr.keyframes.sort((x,y)=>x.time-y.time);}
    else if(p.name==='animation_update_keyframe'){const c=findClip(clips,a.clip_id),tr=c.tracks.find(x=>x.id===a.track_id);if(!tr)throw Error('Track not found');out=tr.keyframes.find(k=>k.id===a.keyframe_id);if(!out)throw Error('Keyframe not found');for(const k of ['time','value','easing'])if(a[k]!==undefined)out[k]=a[k];if(out.time<0||out.time>c.duration)throw Error('Keyframe time outside clip duration');tr.keyframes.sort((x,y)=>x.time-y.time);}
    else if(p.name==='animation_remove_keyframe'){const c=findClip(clips,a.clip_id),tr=c.tracks.find(x=>x.id===a.track_id);if(!tr)throw Error('Track not found');const n=tr.keyframes.length;tr.keyframes=tr.keyframes.filter(k=>k.id!==a.keyframe_id);out={removed:tr.keyframes.length!==n};}
    else if(p.name==='animation_validate'){const c=findClip(clips,a.clip_id),row=await db.prepare('SELECT scene_json FROM scenes WHERE token_id=?').bind(tid).first();let scene=[];try{scene=JSON.parse(row?.scene_json||'[]')}catch{}out=validateClip(c,scene);changed=false;}
    else if(p.name==='animation_sample'){const c=findClip(clips,a.clip_id);out=sampleClip(c,a.time);changed=false;}
    else if(p.name==='animation_play'){const c=findClip(clips,a.clip_id);playback={clip_id:c.id,playing:true,started_at:now(),speed:clamp(a.speed||1,.05,8),loop:a.loop===undefined?c.loop:!!a.loop};out={playback,clip:c,luau:makeLuau({...c,loop:playback.loop},'workspace',playback.speed)};}
    else if(p.name==='animation_pause'){if(!playback.clip_id)throw Error('No active clip');playback.playing=false;playback.paused=true;playback.paused_at=now();out=playback;}
    else if(p.name==='animation_resume'){if(!playback.clip_id)throw Error('No active clip');playback.playing=true;playback.paused=false;playback.resumed_at=now();out=playback;}
    else if(p.name==='animation_seek'){if(!playback.clip_id)throw Error('No active clip');const c=findClip(clips,playback.clip_id);playback.time=clamp(a.time,0,c.duration);playback.seeked_at=now();out={playback,sample:sampleClip(c,playback.time)};}
    else if(p.name==='animation_set_speed'){if(!playback.clip_id)throw Error('No active clip');playback.speed=clamp(a.speed,.05,8);playback.speed_changed_at=now();out=playback;}
    else if(p.name==='animation_stop'){playback={playing:false,stopped_at:now()};out=playback;}
    else if(p.name==='animation_bake_samples'){const c=findClip(clips,a.clip_id),fps=clamp(Math.floor(a.fps||c.fps||30),1,120),steps=Math.min(10000,Math.ceil(c.duration*fps));for(const tr of c.tracks||[]){const baked=[];for(let frame=0;frame<=steps;frame++){const time=Math.min(c.duration,frame/fps),sample=sampleClip({...c,tracks:[tr]},time).values[0];if(sample)baked.push({id:uid(),time,value:sample.value,easing:'linear'})}tr.keyframes=baked;tr.interpolation='linear'}c.fps=fps;out={clip_id:c.id,fps,frames:steps+1,tracks:c.tracks.length,keyframes:c.tracks.reduce((n,t)=>n+t.keyframes.length,0)};}
    else if(p.name==='animation_export_luau'){const c=findClip(clips,a.clip_id);out={filename:(c.name||'animation').replace(/[^a-z0-9_-]/gi,'_')+'.server.lua',luau:makeLuau(c,a.model_path||'workspace',1)};changed=false;}
    else throw Error('Unknown animation tool');
    if(changed)await saveAnimations(db,tid,clips,playback);
   }else{
    const row=await db.prepare('SELECT scene_json FROM scenes WHERE token_id=?').bind(tid).first();let s=[];try{s=JSON.parse(row?.scene_json||'[]')}catch{}
    if(p.name==='scene_list')out=s;
    else if(p.name==='scene_add_object'){out={id:uid(),className:a.className,name:a.name||a.className+'_'+(s.length+1),position:a.position||[0,1,0],rotation:a.rotation||[0,0,0],size:a.size||[1,1,1],color:a.color||'#9b83e8',properties:a.properties||{}};s.push(out)}
    else if(p.name==='scene_update_object'){out=s.find(x=>x.id===a.id);if(!out)throw Error('Object not found');for(const k of ['name','position','rotation','size','color','transparency'])if(a[k]!==undefined)out[k]=a[k];if(a.properties)out.properties={...(out.properties||{}),...a.properties}}
    else if(p.name==='scene_transform'){out=s.find(x=>x.id===a.id);if(!out)throw Error('Object not found');for(const k of ['position','rotation'])if(a[k]!==undefined){if(!Array.isArray(a[k])||a[k].length!==3||a[k].some(v=>!Number.isFinite(v)))throw Error(k+' must be a finite 3D vector');out[k]=a[k]}if(a.scale!==undefined){if(!Array.isArray(a.scale)||a.scale.length!==3||a.scale.some(v=>!Number.isFinite(v)||Math.abs(v)>10000))throw Error('scale must be a finite 3D vector');out.size=a.scale}if(a.transparency!==undefined||a.opacity!==undefined){const t=a.transparency!==undefined?Number(a.transparency):1-Number(a.opacity);if(!Number.isFinite(t)||t<0||t>1)throw Error('opacity/transparency must be between 0 and 1');out.transparency=t}if(a.visible!==undefined)out.visible=!!a.visible;out={id:out.id,name:out.name,position:out.position,rotation:out.rotation,scale:out.size,opacity:1-(Number(out.transparency)||0),visible:out.visible!==false}}
    else if(p.name==='modeling_mesh_stats'){const o=s.find(x=>x.id===a.id);if(!o||!['MeshPart','SpecialMesh'].includes(o.className))throw Error('Editable mesh not found');const d=o.properties?.customMeshData||o.meshData||null;if(!d||!Array.isArray(d.positions)||!Array.isArray(d.indices)){out={id:o.id,name:o.name,geometryStoredLocally:false,proceduralType:o.properties?.proceduralType||null,detail:o.properties?.meshDetail||null,triangles:null,vertices:null,warning:'Mesh source data is not stored in the scene record'}}else{const edges=new Set();for(let i=0;i+2<d.indices.length;i+=3){const t=d.indices.slice(i,i+3);for(const [x,y] of [[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]])edges.add(x<y?x+':'+y:y+':'+x)}out={id:o.id,name:o.name,geometryStoredLocally:true,vertices:d.positions.length/3,edges:edges.size,faces:d.indices.length/3,triangles:d.indices.length/3,blockified:!!d.blockified,blockCount:d.blockCount||0,raisedStudCount:d.studCount||0}}}
    else if(p.name==='engine_capabilities')out={connectionScope:'current-project-only',permissionModel:'all registered radinVFX editor tools are callable with the mcp:tools scope',toolCount:tools.length,tools:tools.map(t=>t.name),capabilities:['scene read/write/delete','object transforms, scale, opacity and visibility','procedural mesh creation and editing','vertex/face editing and mesh modifiers','material and lighting controls','custom formula-driven VFX graph fields','particle systems, beams, trails and attachments','animation timeline and keyframes','hair/fur systems','validation and export']};
    else if(p.name==='scene_remove_object'){const n=s.length;s=s.filter(x=>x.id!==a.id);out={removed:s.length!==n}}
    else if(p.name==='scene_clear'){s=[];out={cleared:true}}
    else if(p.name==='scene_validate')out={valid:s.length<=2000,count:s.length};



    else if(p.name==='hair_create_system'){
     const count=Math.max(1,Math.min(256,Math.floor(a.strand_count||1))),segments=Math.max(2,Math.min(1000,Math.floor(a.segments_per_strand||128)));
     const strands=[];for(let i=0;i<count;i++){const angle=count===1?0:(i/count)*Math.PI*2,root=a.root||[0,0,0],tip=a.tip||[Math.cos(angle)*.35,1.8,Math.sin(angle)*.35];strands.push({index:i,root:[...root],tip:[...tip],control_points:a.control_points||[],radius:a.radius??.035,tip_radius:a.tip_radius??.002,stiffness:.7,damping:.18,gravity:[0,-.15,0],wind:[0,0,0],keyframes:[]});}
     out={id:uid(),className:'HairSystem',name:a.name,position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:a.color||'#302a35',transparency:0,properties:{segmentsPerStrand:segments,strands,roughness:a.roughness??.7,emissiveColor:a.color||'#000000',emissiveIntensity:Math.max(0,Math.min(5,a.glow||0)),seed:a.seed??17,continuousMesh:true,physicsParts:0}};s.push(out);
    }
    else if(p.name==='hair_set_strand'){
     out=s.find(x=>x.id===a.system_id&&x.className==='HairSystem');if(!out)throw Error('Hair system not found');const ps=out.properties.strands||[],indices=a.strand_indices||[a.strand_index??0],changed=[];for(const index of indices){const strand=ps[index];if(!strand)throw Error('Hair strand index out of range: '+index);for(const k of ['root','tip','control_points','radius','tip_radius','stiffness','damping','gravity','wind'])if(a[k]!==undefined)strand[k]=a[k];changed.push(index);}if(a.color!==undefined)out.color=a.color;out={system_id:a.system_id,updated_strands:changed};
    }
    else if(p.name==='hair_add_keyframe'){
     out=s.find(x=>x.id===a.system_id&&x.className==='HairSystem');if(!out)throw Error('Hair system not found');const strand=(out.properties.strands||[])[a.strand_index];if(!strand)throw Error('Hair strand index out of range');if(a.time<0||a.time>3600)throw Error('Invalid keyframe time');const key={id:uid(),time:a.time,easing:a.easing||'smooth'};for(const k of ['root','tip','control_points','rotation','radius'])if(a[k]!==undefined)key[k]=a[k];const old=strand.keyframes.findIndex(x=>x.time===a.time);if(old>=0)strand.keyframes[old]=key;else strand.keyframes.push(key);strand.keyframes.sort((x,y)=>x.time-y.time);out={system_id:a.system_id,strand_index:a.strand_index,keyframe:key};
    }
    else if(p.name==='hair_generate_motion'){
     out=s.find(x=>x.id===a.system_id&&x.className==='HairSystem');if(!out)throw Error('Hair system not found');const duration=Math.max(.1,Math.min(3600,a.duration)),fps=Math.max(1,Math.min(120,Math.floor(a.fps||30))),steps=Math.min(600,Math.ceil(duration*fps)),amp=a.amplitude??.25,freq=a.frequency??1.5,spread=a.phase_spread??1,lag=a.tip_lag??.2,wind=a.wind||[1,0,0];for(const strand of out.properties.strands||[]){const base=[...strand.tip],phase=strand.index*spread;strand.keyframes=[];for(let n=0;n<=steps;n++){const t=duration*n/steps,w=2*Math.PI*freq*t+phase,fade=Math.min(1,t/.12);let wave=Math.sin(w);if(a.motion==='bounce')wave=Math.abs(Math.sin(w));else if(a.motion==='flutter')wave=Math.sin(w*3)*.65+Math.sin(w*1.7)*.35;else if(a.motion==='shake')wave=Math.sin(w*4);else if(a.motion==='follow_through')wave=Math.sin(w-phase*.2)*Math.exp(-t/Math.max(.1,duration*1.8));else if(a.motion==='wind')wave=Math.sin(w+phase*.5);const delta=wave*amp*fade,lagFactor=Math.max(0,1-lag*(1-t/Math.max(.001,duration)));const tip=[base[0]+delta*wind[0]*lagFactor,base[1]+delta*wind[1]*lagFactor,base[2]+delta*wind[2]*lagFactor];strand.keyframes.push({id:uid(),time:t,tip,root:[...strand.root],easing:'linear',tip_lag:lag});}}out={system_id:a.system_id,motion:a.motion,strand_count:out.properties.strands.length,fps,frames_per_strand:steps+1,duration};
    }
    else if(p.name==='hair_validate'){
     out=s.find(x=>x.id===a.system_id&&x.className==='HairSystem');if(!out)throw Error('Hair system not found');const errors=[],warnings=[],strands=out.properties.strands||[],segments=out.properties.segmentsPerStrand||0;if(segments<2||segments>1000)errors.push('segmentsPerStrand must be 2..1000');if(strands.length>256)errors.push('strand count exceeds 256');let keyCount=0;for(const strand of strands){if(!Array.isArray(strand.root)||strand.root.length!==3||!Array.isArray(strand.tip)||strand.tip.length!==3)errors.push('Invalid root/tip on strand '+strand.index);keyCount+=(strand.keyframes||[]).length;if((strand.keyframes||[]).length>600)warnings.push('High keyframe count on strand '+strand.index);}out={valid:errors.length===0,errors,warnings,strand_count:strands.length,segments_per_strand:segments,total_mesh_segments:strands.length*segments,keyframe_count:keyCount,physics_parts:0,representation:'continuous mesh strands'};
    }
    else if(p.name==='hair_export_data'){
     const h=s.find(x=>x.id===a.system_id&&x.className==='HairSystem');if(!h)throw Error('Hair system not found');const payload={format:'radinVFX-hair',version:1,name:h.name,segments_per_strand:h.properties.segmentsPerStrand,strands:h.properties.strands,material:{color:h.color,roughness:h.properties.roughness,emissive:h.properties.emissiveColor,emissiveIntensity:h.properties.emissiveIntensity},notes:'Continuous mesh strand data; convert to a skinned mesh/Bone rig in the target DCC pipeline for production deformation.'};out={filename:(a.model_name||h.name||'hair').replace(/[^a-z0-9_-]/gi,'_')+'.hair.json',data:payload};
    }
    else if(p.name==='modeling_create_mesh'){
     const primitive=a.primitive||'Sphere';const allowed=['Cube','Box','Sphere','Icosphere','UVSphere','Torus','TorusKnot','Cylinder','Cone','Capsule','Plane','Grid','Circle','Ring','Helix','Gear','Star','Heart','Crystal','Wedge','Brick','Pyramid','Octahedron','Prism','Pipe','Dome','Bowl','Vase','Mobius','Terrain','Stairs','Arrow','Diamond'];if(!allowed.includes(primitive))throw Error('Unsupported primitive');
     out={id:uid(),className:'MeshPart',name:a.name||primitive+'_'+(s.length+1),position:a.position||[0,1,0],rotation:a.rotation||[0,0,0],size:a.scale||[2,2,2],color:a.color||'#9b83e8',transparency:0,properties:{proceduralType:primitive,meshDetail:Math.max(6,Math.min(64,a.detail||24)),meshModifiers:[],material:a.material||'standard',roughness:.65,metalness:0,emissiveColor:a.color||'#000000',emissiveIntensity:Math.max(0,Math.min(5,a.glow||0))}};s.push(out);
    }
    else if(p.name==='modeling_transform'){
     out=s.find(x=>x.id===a.id);if(!out||!['MeshPart','SpecialMesh','Part'].includes(out.className))throw Error('Model object not found');if(a.position)out.position=a.position;if(a.rotation)out.rotation=a.rotation;if(a.scale)out.size=a.scale;
    }
    else if(p.name==='modeling_add_modifier'||p.name==='modeling_sculpt'){
     out=s.find(x=>x.id===a.id);if(!out||!['MeshPart','SpecialMesh'].includes(out.className))throw Error('Editable mesh not found');const props=out.properties||(out.properties={}),stack=props.meshModifiers||(props.meshModifiers=[]);
     const map={grab:'displace',pinch:'pinch',twist:'twist'};const type=p.name==='modeling_sculpt'?(map[a.mode]||a.mode):a.modifier;
     const allowed=['subdivide','merge','extrude','shell','solidify','mirrorX','mirrorY','mirrorZ','arrayX','arrayY','arrayZ','radialArray','smooth','relax','inflate','spherize','squash','pinch','flatten','twist','twistX','twistZ','bend','bendX','bendZ','shearX','shearY','shearZ','bulge','ripple','radialWave','taper','wave','noise','displace','decimate','flipNormals','center','normalize'];if(!allowed.includes(type))throw Error('Unsupported mesh modifier: '+type);
     const amount=p.name==='modeling_sculpt'?(a.strength??.25):(a.amount??.2);stack.push({type,amount,seed:a.seed??17,radius:a.radius??.5,center:a.center||[0,0,0],count:clamp(a.count||3,2,8),spacing:Math.max(.05,Number(a.spacing)||1.25),brush:p.name==='modeling_sculpt'?a.mode:undefined});out.properties=props;out.mesh_revision=(out.mesh_revision||0)+1;out={id:out.id,modifier:stack[stack.length-1],modifier_count:stack.length,mesh_revision:out.mesh_revision};
    }
    else if(p.name==='modeling_remove_modifier'){out=s.find(x=>x.id===a.id);if(!out||!['MeshPart','SpecialMesh'].includes(out.className))throw Error('Editable mesh not found');const stack=out.properties?.meshModifiers||[];if(a.index<0||a.index>=stack.length)throw Error('Modifier index out of range');const removed=stack.splice(a.index,1)[0];out.mesh_revision=(out.mesh_revision||0)+1;out={id:out.id,removed,modifier_count:stack.length};}
    else if(p.name==='modeling_reorder_modifier'){out=s.find(x=>x.id===a.id);if(!out||!['MeshPart','SpecialMesh'].includes(out.className))throw Error('Editable mesh not found');const stack=out.properties?.meshModifiers||[];if(a.from_index<0||a.from_index>=stack.length||a.to_index<0||a.to_index>=stack.length)throw Error('Modifier index out of range');const [mod]=stack.splice(a.from_index,1);stack.splice(a.to_index,0,mod);out.mesh_revision=(out.mesh_revision||0)+1;out={id:out.id,modifier_count:stack.length,stack};}
    else if(p.name==='modeling_set_mesh_options'){out=s.find(x=>x.id===a.id);if(!out||!['MeshPart','SpecialMesh'].includes(out.className))throw Error('Editable mesh not found');const props=out.properties||(out.properties={});if(a.detail!==undefined)props.meshDetail=clamp(Math.round(a.detail),6,64);if(a.material_preset!==undefined)props.materialPreset=a.material_preset;for(const [from,to] of [['roughness','roughness'],['metalness','metalness'],['clearcoat','clearcoat'],['clearcoat_roughness','clearcoatRoughness'],['transmission','transmission'],['ior','ior'],['sheen','sheen'],['sheen_roughness','sheenRoughness'],['emissive_intensity','emissiveIntensity'],['emissive_color','emissiveColor'],['wireframe','wireframe'],['flat_shading','flatShading'],['double_sided','doubleSided'],['depth_write','depthWrite'],['cast_shadow','castShadow'],['receive_shadow','receiveShadow']])if(a[from]!==undefined)props[to]=a[from];out.mesh_revision=(out.mesh_revision||0)+1;out={id:out.id,mesh_options:props};}
    else if(p.name==='modeling_set_material'){
     out=s.find(x=>x.id===a.id);if(!out)throw Error('Model object not found');out.properties={...(out.properties||{})};for(const k of ['material','roughness','metalness','emissive','emissiveIntensity'])if(a[k]!==undefined)out.properties[k]=a[k];if(a.color!==undefined)out.color=a.color;if(a.transparency!==undefined)out.transparency=Math.max(0,Math.min(1,a.transparency));
    }
    else if(p.name==='modeling_set_glow'){
     out=s.find(x=>x.id===a.id);if(!out)throw Error('Model object not found');out.properties={...(out.properties||{}),emissiveColor:a.color||out.color||'#bbaaff',emissiveIntensity:Math.max(0,Math.min(5,a.intensity)),glowEnabled:a.enabled!==false};out={id:out.id,glow:out.properties.emissiveIntensity,color:out.properties.emissive,enabled:out.properties.glowEnabled};
    }
    else if(p.name==='modeling_validate'){
     const meshes=s.filter(x=>['MeshPart','SpecialMesh'].includes(x.className)),errors=[],warnings=[];for(const o of meshes){const p=o.properties||{};if(!p.proceduralType&&!p.meshType)warnings.push(o.name+': no procedural mesh type');if((p.meshModifiers||[]).length>64)errors.push(o.name+': modifier stack exceeds 64');if((p.meshDetail||24)<6||(p.meshDetail||24)>64)errors.push(o.name+': mesh detail must be 6..64');}out={valid:errors.length===0,errors,warnings,count:meshes.length};
    }
    else if(p.name==='vfx_list')out=s.filter(x=>['ParticleEmitter','Beam','Trail','PointLight','SpotLight','SurfaceLight','Attachment'].includes(x.className));
    else if(p.name==='vfx_create_emitter'){
     out={id:uid(),className:'ParticleEmitter',name:a.name||'VFX_Emitter',parent:a.parent||null,position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:'#ffffff',properties:{texture:a.texture||'',rate:a.rate??20,enabled:a.enabled??true,lifetime:a.lifetime||[1,2],speed:a.speed||[5,10],spread:a.spread||[0,0],acceleration:a.acceleration||[0,0,0],gravityVector:a.gravityVector||null,gravity:a.gravity??-1.5,drag:a.drag||0,windAffectsDrag:!!a.windAffectsDrag,emissionDirection:a.emissionDirection||'Top',orientation:a.orientation||'FacingCamera',shape:a.shape||'Box',shapeInOut:a.shapeInOut||'Outward',shapeStyle:a.shapeStyle||'Volume',shapePartial:a.shapePartial??1,size:a.size||[0.2,1],transparency:a.transparency||[0,0,1],colorSequence:a.colorSequence||['#ffffff','#ffffff'],rotation:a.rotation||[0,360],rotSpeed:a.rotSpeed||[0,0],lightEmission:a.lightEmission||0,lightInfluence:a.lightInfluence||0,brightness:a.brightness||1,zOffset:a.zOffset||0,lockedToPart:!!a.lockedToPart,velocityInheritance:a.velocityInheritance||0,squash:a.squash||[0,0],timeScale:a.timeScale||1,maxParticles:a.maxParticles??500,particleShape:a.particleShape||'Circle',emitterShape:a.emitterShape||a.shape||'Point',shapeRadius:a.shapeRadius??.5,spreadAngle:a.spreadAngle??35,colorStart:a.colorStart||'#ffffff',colorEnd:a.colorEnd||'#ff4d9d',transparencyStart:a.transparencyStart??0,transparencyEnd:a.transparencyEnd??1,sizeStart:a.sizeStart??(Array.isArray(a.size)?a.size[0]:.2),sizeEnd:a.sizeEnd??(Array.isArray(a.size)?a.size.at(-1):.01),flipbookRows:a.flipbookRows??1,flipbookColumns:a.flipbookColumns??1,flipbookFramerate:a.flipbookFramerate??12,flipbookMode:a.flipbookMode||'Loop',flipbookStartRandom:!!a.flipbookStartRandom,flipbookBlendFrames:!!a.flipbookBlendFrames,burst:null,...(a.properties||{})}};s.push(out);
    }
    else if(p.name==='vfx_graph_add_node'){out=s.find(x=>x.id===a.id&&x.className==='ParticleEmitter');if(!out)throw Error('ParticleEmitter not found');const allowed=["CustomField","Force","Gravity","Spring","PlaneCollision","SineForce","VelocityOverLife","RotationOverLife","Turbulence","VelocityScale","Drag","Attractor","Repulsor","RadialForce","Vortex","Tornado","Dampen","SpeedLimit","Noise","CurlNoise","Wind","Orbit","Collision","ColorOverLife","SizeOverLife","AlphaOverLife"];if(!allowed.includes(a.type))throw Error('Unsupported particle graph node');const graph=out.properties.graph||(out.properties.graph=[]);if(graph.length>=128)throw Error('Particle graph node limit reached');const defaults=a.type==='CustomField'?{ax:'0',ay:'0',az:'0',sizeScale:'1',alpha:'1',rotation:'0'}:a.type==='Force'||a.type==='Gravity'?{x:0,y:-1.5,z:0}:a.type==='SineForce'?{x:1,y:0,z:0,strength:2,frequency:1}:a.type==='VelocityOverLife'?{startScale:1,endScale:0}:a.type==='RotationOverLife'?{startDegrees:0,endDegrees:360}:a.type==='Turbulence'||a.type==='Noise'||a.type==='CurlNoise'?{strength:1,frequency:1}:a.type==='VelocityScale'?{scale:1.2}:a.type==='Drag'?{amount:1}:a.type==='Attractor'?{x:0,y:2,z:0,strength:5,radius:8}:a.type==='Vortex'||a.type==='Orbit'?{x:0,z:0,strength:1,radius:8}:a.type==='Wind'?{x:1,y:0,z:0}:a.type==='Collision'?{restitution:.55,floorY:0}:a.type==='Repulsor'||a.type==='RadialForce'?{x:0,y:2,z:0,strength:5,radius:8}:a.type==='Tornado'?{x:0,z:0,strength:2,radius:8,lift:1}:a.type==='Dampen'?{amount:1}:a.type==='SpeedLimit'?{maxSpeed:20}:a.type==='Spring'?{x:0,y:0,z:0,stiffness:8,damping:1.5}:a.type==='PlaneCollision'?{nx:0,ny:1,nz:0,offset:0,restitution:.55,friction:.15}:a.type==='ColorOverLife'?{startColor:'#fff2a6',endColor:'#ff4d9d'}:a.type==='AlphaOverLife'?{startAlpha:0,endAlpha:1}:{startSize:.18,endSize:.02};const node={id:uid(),type:a.type,enabled:true,...defaults,...(a.properties||{})};graph.push(node);out={emitter_id:a.id,node,graph_count:graph.length};}
    else if(p.name==='vfx_graph_connect'){out=s.find(x=>x.id===a.id&&x.className==='ParticleEmitter');if(!out)throw Error('ParticleEmitter not found');const graph=out.properties.graph||[],links=out.properties.links||(out.properties.links=[]),ids=new Set(graph.map(n=>n.id));if(!ids.has(a.from)||!ids.has(a.to)||a.from===a.to)throw Error('Invalid graph node references');const reaches=(start,target,seen=new Set())=>{if(start===target)return true;if(seen.has(start))return false;seen.add(start);return links.filter(l=>l.from===start).some(l=>reaches(l.to,target,seen))};if(reaches(a.to,a.from))throw Error('Graph connection would create a cycle');if(!links.some(l=>l.from===a.from&&l.to===a.to))links.push({from:a.from,to:a.to});out={emitter_id:a.id,links};}
    else if(p.name==='vfx_graph_remove_node'){out=s.find(x=>x.id===a.id&&x.className==='ParticleEmitter');if(!out)throw Error('ParticleEmitter not found');const graph=out.properties.graph||[],before=graph.length;out.properties.graph=graph.filter(n=>n.id!==a.node_id);out.properties.links=(out.properties.links||[]).filter(l=>l.from!==a.node_id&&l.to!==a.node_id);out={emitter_id:a.id,removed:before!==out.properties.graph.length,graph_count:out.properties.graph.length};}
    else if(p.name==='vfx_create_attachment'){out={id:uid(),className:'Attachment',name:a.name||'VFX_Attachment',parent:a.parent||null,position:a.position||[0,0,0],rotation:a.rotation||[0,0,0],size:[0,0,0],color:'#ffffff',properties:{}};s.push(out);}
    else if(p.name==='vfx_create_beam'||p.name==='vfx_create_trail'){
     const beam=p.name==='vfx_create_beam';out={id:uid(),className:beam?'Beam':'Trail',name:a.name||(beam?'VFX_Beam':'VFX_Trail'),parent:null,position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:'#ffffff',properties:{attachment0:a.attachment0||null,attachment1:a.attachment1||null,enabled:a.enabled??true,...(beam?{width0:a.width0??1,width1:a.width1??1,curve0:a.curve0||0,curve1:a.curve1||0,segments:a.segments||20,faceCamera:a.faceCamera??true,texture:a.texture||'',textureSpeed:a.textureSpeed||0,textureLength:a.textureLength||1}:{lifetime:a.lifetime??0.5,minLength:a.minLength||0,widthScale:a.widthScale||[1,0],texture:a.texture||'',textureMode:a.textureMode||'Wrap',textureLength:a.textureLength||1}),colorSequence:a.colorSequence||['#ffffff','#ffffff'],transparency:a.transparency||[0,0,1],lightEmission:a.lightEmission||0,lightInfluence:a.lightInfluence||0}};s.push(out);
    }
    else if(p.name==='vfx_create_light'){const cls=a.className||'PointLight';if(!['PointLight','SpotLight','SurfaceLight'].includes(cls))throw Error('Unsupported light class');out={id:uid(),className:cls,name:a.name||'VFX_Light',parent:a.parent||null,position:[0,0,0],rotation:[0,0,0],size:[1,1,1],color:a.color||'#ffffff',properties:{brightness:a.brightness??1,range:a.range??8,angle:a.angle??90,shadows:!!a.shadows,enabled:a.enabled??true}};s.push(out);}
    else if(p.name==='vfx_update'){out=s.find(x=>x.id===a.id);if(!out)throw Error('VFX object not found');if(a.name!==undefined)out.name=a.name;if(a.color!==undefined)out.color=a.color;if(a.transparency!==undefined)out.transparency=a.transparency;out.properties={...(out.properties||{}),...(a.properties||{})};for(const k of ['enabled','texture','rate','lifetime','speed','spread','acceleration','gravityVector','gravity','drag','windAffectsDrag','emissionDirection','orientation','shape','shapeInOut','shapeStyle','shapePartial','emitterShape','shapeRadius','spreadAngle','size','transparency','colorSequence','rotation','rotSpeed','lightEmission','lightInfluence','brightness','zOffset','lockedToPart','velocityInheritance','squash','timeScale','maxParticles','particleShape','emitterShape','shapeRadius','spreadAngle','colorStart','colorEnd','transparencyStart','transparencyEnd','sizeStart','sizeEnd','flipbookRows','flipbookColumns','flipbookFramerate','flipbookMode','flipbookStartRandom','flipbookBlendFrames'])if(a[k]!==undefined)out.properties[k]=a[k];}
    else if(p.name==='vfx_emit'){const o=s.find(x=>x.id===a.id);if(!o||o.className!=='ParticleEmitter')throw Error('ParticleEmitter not found');o.properties={...(o.properties||{}),burst:{id:uid(),count:Math.max(0,Math.min(10000,a.count)),delay:Math.max(0,a.delay||0),repeat_count:Math.max(1,a.repeat_count||1),repeat_delay:Math.max(0,a.repeat_delay||0)}};out={id:o.id,burst:o.properties.burst};}
    else if(p.name==='vfx_set_enabled'){out=s.find(x=>x.id===a.id);if(!out)throw Error('VFX object not found');out.properties={...(out.properties||{}),enabled:a.enabled};}
    else if(p.name==='vfx_delete'){const n=s.length;s=s.filter(x=>x.id!==a.id);out={deleted:s.length!==n,id:a.id};}
    else if(p.name==='vfx_validate'){const fx=s.filter(x=>['ParticleEmitter','Beam','Trail','PointLight','SpotLight','SurfaceLight','Attachment'].includes(x.className)),attachments=s.filter(x=>x.className==='Attachment'),allRefs=new Map(),errors=[],warnings=[];for(const o of s){if(o.id)allRefs.set(o.id,o);if(o.name){if([...allRefs.values()].some(x=>x.name===o.name&&x.id!==o.id))warnings.push('Duplicate object name: '+o.name);else allRefs.set(o.name,o)}}const resolveAttachment=ref=>attachments.find(x=>x.id===ref||x.name===ref);for(const o of fx){const p=o.properties||{};if(o.className==='ParticleEmitter'){
     const number=(v)=>Number.isFinite(Number(v)),range=(v)=>Array.isArray(v)&&v.length===2&&number(v[0])&&number(v[1])&&Number(v[0])<=Number(v[1]),vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(number),enumValue=(v,list)=>v===undefined||list.includes(v),bounded=(v,min,max)=>v===undefined||(number(v)&&Number(v)>=min&&Number(v)<=max),timedValue=v=>number(v)||(v&&typeof v==='object'&&number(v.value??v.v)&&(v.time===undefined||bounded(v.time,0,1))),validSequence=(v,min=2,max=20,check=timedValue)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every((item,i)=>check(item)&&(typeof item!=='object'||item.time===undefined||i===0||Number(item.time)>Number(v[i-1]?.time??(i-1)/(v.length-1))));
     if(!number(p.rate??0)||(p.rate??0)<0)errors.push(o.name+': rate must be a non-negative number');
     if(p.lifetime!==undefined&&(!range(p.lifetime)||Number(p.lifetime[0])<0))errors.push(o.name+': invalid lifetime range');
     if(p.speed!==undefined&&!range(p.speed))errors.push(o.name+': invalid speed range');
     if(p.spread!==undefined&&(!vector(p.spread,2)||p.spread.some(v=>Number(v)<0||Number(v)>180)))errors.push(o.name+': spread must contain two angles from 0 to 180');
     if(p.acceleration!==undefined&&!vector(p.acceleration,3))errors.push(o.name+': acceleration must be a finite Vector3');if(p.gravityVector!==undefined&&p.gravityVector!==null&&!vector(p.gravityVector,3))errors.push(o.name+': gravityVector must be a finite Vector3');
     for(const key of ['size','transparency','squash'])if(p[key]!==undefined&&!validSequence(p[key]))errors.push(o.name+': '+key+' must contain 2..20 finite values or timed keyframes');
     const validColors=v=>Array.isArray(v)&&v.length>=2&&v.length<=20&&v.every((item,i)=>(typeof item==='string'||(item&&typeof item==='object'&&typeof(item.color||item.value)==='string'&&(item.time===undefined||bounded(item.time,0,1))))&&(typeof item!=='object'||item.time===undefined||i===0||Number(item.time)>Number(v[i-1]?.time??(i-1)/(v.length-1))));
     if(p.colorSequence!==undefined&&!validColors(p.colorSequence))errors.push(o.name+': colorSequence must contain 2..20 ordered color keyframes');
     for(const node of Array.isArray(p.graph)?p.graph:[]){const n=node?.properties||node||{};if(node?.enabled===false)continue;if(node?.type==='CustomField'){const allowedVars=new Set(['x','y','z','vx','vy','vz','t','life','age','pi','e','sin','cos','tan','abs','sqrt','min','max','pow','exp','log','floor','ceil','fract','clamp','smoothstep']);for(const key of ['ax','ay','az','sizeScale','alpha','rotation']){const formula=String(node[key]??(key==='sizeScale'||key==='alpha'?'1':'0'));if(formula.length>220||!/^[0-9A-Za-z_+*/%^().,\s-]+$/.test(formula)||[...formula.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)].some(match=>!allowedVars.has(match[0].toLowerCase())))errors.push(o.name+': CustomField '+key+' formula contains invalid syntax or identifiers')}}if(node?.type==='ColorOverLife'&&n.colorSequence!==undefined&&!validColors(n.colorSequence))errors.push(o.name+': ColorOverLife colorSequence is invalid');if(node?.type==='SizeOverLife'&&n.sizeSequence!==undefined&&!validSequence(n.sizeSequence))errors.push(o.name+': SizeOverLife sizeSequence is invalid');if(node?.type==='AlphaOverLife'&&n.alphaSequence!==undefined&&!validSequence(n.alphaSequence))errors.push(o.name+': AlphaOverLife alphaSequence is invalid');if(node?.type==='RotationOverLife'&&n.rotationSequence!==undefined&&!validSequence(n.rotationSequence))errors.push(o.name+': RotationOverLife rotationSequence is invalid')}
     for(const [key,min,max] of [['lightEmission',0,1],['lightInfluence',0,1],['velocityInheritance',0,1],['timeScale',0,1],['shapePartial',0,1],['flipbookFramerate',0,30],['spreadAngle',0,180]])if(!bounded(p[key],min,max))errors.push(o.name+': '+key+' is outside its supported range');
     if(p.maxParticles!==undefined&&(!Number.isInteger(Number(p.maxParticles))||Number(p.maxParticles)<1||Number(p.maxParticles)>10000))errors.push(o.name+': maxParticles must be an integer from 1 to 10000');
     if(p.flipbookRows!==undefined&&(!Number.isInteger(Number(p.flipbookRows))||Number(p.flipbookRows)<1||Number(p.flipbookRows)>64))errors.push(o.name+': flipbookRows must be 1..64');
     if(p.flipbookColumns!==undefined&&(!Number.isInteger(Number(p.flipbookColumns))||Number(p.flipbookColumns)<1||Number(p.flipbookColumns)>64))errors.push(o.name+': flipbookColumns must be 1..64');
     if(!enumValue(p.emissionDirection,['Right','Top','Back','Left','Bottom','Front']))errors.push(o.name+': invalid emissionDirection');
     if(!enumValue(p.orientation,['FacingCamera','FacingCameraWorldUp','VelocityParallel','VelocityPerpendicular']))errors.push(o.name+': invalid particle orientation');
     if(!enumValue(p.shape,['Box','Sphere','Cylinder','Disc']))errors.push(o.name+': invalid emitter shape');
     if(!enumValue(p.shapeInOut,['Outward','Inward','InAndOut']))errors.push(o.name+': invalid shapeInOut');
     if(!enumValue(p.shapeStyle,['Volume','Surface']))errors.push(o.name+': invalid shapeStyle');
     if(!enumValue(p.flipbookMode,['Loop','OneShot','PingPong','Random']))errors.push(o.name+': invalid flipbookMode');
     if(p.enabled!==undefined&&typeof p.enabled!=='boolean')errors.push(o.name+': enabled must be boolean');
     if(p.lockedToPart!==undefined&&typeof p.lockedToPart!=='boolean')errors.push(o.name+': lockedToPart must be boolean');
     if(p.windAffectsDrag!==undefined&&typeof p.windAffectsDrag!=='boolean')errors.push(o.name+': windAffectsDrag must be boolean');
    }if(o.className==='Attachment'){const parentRef=o.parent||p.parent;if(parentRef&&!allRefs.has(parentRef))errors.push(o.name+': parent reference not found')}if(o.className==='Beam'||o.className==='Trail'){const a0=resolveAttachment(p.attachment0),a1=resolveAttachment(p.attachment1);if(!a0)errors.push(o.name+': attachment0 must reference an Attachment by id or name');if(!a1)errors.push(o.name+': attachment1 must reference an Attachment by id or name');if(a0&&a1&&a0.id===a1.id)errors.push(o.name+': attachment0 and attachment1 must be different');if(o.className==='Beam'){if(!Number.isFinite(Number(p.width0??1))||!Number.isFinite(Number(p.width1??1))||(p.width0??1)<0||(p.width1??1)<0)errors.push(o.name+': beam widths must be finite and non-negative');if(!Number.isInteger(Number(p.segments??20))||(p.segments??20)<1||(p.segments??20)>100)errors.push(o.name+': segments must be an integer between 1 and 100')}else{if(!Number.isFinite(Number(p.lifetime??.5))||(p.lifetime??.5)<=0||(p.lifetime??.5)>30)errors.push(o.name+': trail lifetime must be finite and between 0 and 30 seconds');if(!Number.isFinite(Number(p.minLength??0))||(p.minLength??0)<0)errors.push(o.name+': trail minLength must be finite and non-negative')}}}out={valid:errors.length===0,errors,warnings,count:fx.length,attachmentCount:attachments.length};}
    else if(p.name==='vfx_export_luau'){
     const fx=s.filter(x=>['ParticleEmitter','Beam','Trail','PointLight','SpotLight','SurfaceLight','Attachment'].includes(x.className));
     const safe=x=>String(x||'VFX_Model').replace(/[^A-Za-z0-9_]/g,'_');
     const data=JSON.stringify(fx).replace(/\\/g,'\\\\').replace(/"/g,'\\"');
     const refs=JSON.stringify(s.map(o=>({id:o.id,name:o.name}))).replace(/\\/g,'\\\\').replace(/"/g,'\\"');
     const luau=`-- radinVFX generated VFX setup
local HttpService=game:GetService("HttpService")
local DATA=HttpService:JSONDecode("${data}")
local REF_NAMES=HttpService:JSONDecode("${refs}")
local ROOT=workspace:FindFirstChild("${safe(a.model_name)}") or workspace
local CREATED={}
local REF_LOOKUP={}
for _,r in ipairs(REF_NAMES) do if r.id and r.name then REF_LOOKUP[r.id]=r.name end end
local function vec(v) return Vector3.new(v and v[1] or 0,v and v[2] or 0,v and v[3] or 0) end
local function find(n) if not n then return nil end return CREATED[n] or ROOT:FindFirstChild(REF_LOOKUP[n] or n,true) end
local function color(v)
 if typeof(v)=="Color3" then return v end
 if type(v)=="string" and v:match("^#%x%x%x%x%x%x$") then return Color3.fromRGB(tonumber(v:sub(2,3),16),tonumber(v:sub(4,5),16),tonumber(v:sub(6,7),16)) end
 return Color3.new(1,1,1)
end
local function seq(v,defaultA,defaultB)
 if type(v)=="table" and #v>1 then
  local points={}
  for i,item in ipairs(v) do
   local value=type(item)=="table" and tonumber(item.value or item.v) or tonumber(item)
   local time=type(item)=="table" and tonumber(item.time) or nil
   if not time then time=(i-1)/(#v-1) end
   table.insert(points,NumberSequenceKeypoint.new(math.clamp(time,0,1),value or defaultA,0))
  end
  table.sort(points,function(a,b) return a.Time<b.Time end)
  if points[1].Time>0 then table.insert(points,1,NumberSequenceKeypoint.new(0,points[1].Value,0)) end
  if points[#points].Time<1 then table.insert(points,NumberSequenceKeypoint.new(1,points[#points].Value,0)) end
  return NumberSequence.new(points)
 end
 return NumberSequence.new(tonumber(v) or defaultA,defaultB or defaultA)
end
local function colorSeq(v)
 if type(v)=="table" and #v>1 then
  local points={}
  for i,item in ipairs(v) do
   local value=type(item)=="table" and (item.color or item.value) or item
   local time=type(item)=="table" and tonumber(item.time) or nil
   if not time then time=(i-1)/(#v-1) end
   table.insert(points,ColorSequenceKeypoint.new(math.clamp(time,0,1),color(value)))
  end
  table.sort(points,function(a,b) return a.Time<b.Time end)
  if points[1].Time>0 then table.insert(points,1,ColorSequenceKeypoint.new(0,points[1].Value)) end
  if points[#points].Time<1 then table.insert(points,ColorSequenceKeypoint.new(1,points[#points].Value)) end
  return ColorSequence.new(points)
 end
 return ColorSequence.new(color(type(v)=="table" and v[1] or v))
end
local function range(v,a,b)
 if type(v)=="table" then return NumberRange.new(tonumber(v[1]) or a,tonumber(v[2]) or tonumber(v[1]) or b) end
 return NumberRange.new(tonumber(v) or a)
end
local ORDER={Attachment=1,ParticleEmitter=2,PointLight=2,SpotLight=2,SurfaceLight=2,Beam=3,Trail=3}
table.sort(DATA,function(a,b) return (ORDER[a.className] or 2)<(ORDER[b.className] or 2) end)
for _,d in ipairs(DATA) do
 local obj=Instance.new(d.className)
 obj.Name=d.name or d.className
 local p=d.properties or {}
 if d.className=="Attachment" then
  obj.Position=vec(d.position); obj.Orientation=vec(d.rotation)
 elseif d.className=="ParticleEmitter" then
  obj.Texture=p.texture or ""; obj.Rate=p.rate or 20; obj.Enabled=p.enabled~=false
  obj.Lifetime=range(p.lifetime,1,2); obj.Speed=range(p.speed,5,10); obj.SpreadAngle=Vector2.new((p.spread or {0,0})[1] or 0,(p.spread or {0,0})[2] or 0)
  local acceleration=p.gravityVector or p.acceleration or {0,0,0}; if not p.gravityVector then acceleration={acceleration[1] or 0,(acceleration[2] or 0)+(p.gravity or -1.5),acceleration[3] or 0} end; obj.Acceleration=vec(acceleration); obj.Drag=p.drag or 0; obj.EmissionDirection=Enum.NormalId[p.emissionDirection or "Top"] or Enum.NormalId.Top
  obj.Orientation=Enum.ParticleOrientation[p.orientation or "FacingCamera"] or Enum.ParticleOrientation.FacingCamera
  obj.Shape=Enum.ParticleEmitterShape[p.shape or "Box"] or Enum.ParticleEmitterShape.Box
  obj.ShapeInOut=Enum.ParticleEmitterShapeInOut[p.shapeInOut or "Outward"] or Enum.ParticleEmitterShapeInOut.Outward
  obj.ShapeStyle=Enum.ParticleEmitterShapeStyle[p.shapeStyle or "Volume"] or Enum.ParticleEmitterShapeStyle.Volume
  obj.ShapePartial=math.clamp(tonumber(p.shapePartial) or 1,0,1)
  obj.Size=seq(p.size or {p.sizeStart or .2,p.sizeEnd or .01},.2,.01); obj.Transparency=seq(p.transparency or {p.transparencyStart or 0,p.transparencyEnd or 1},0,1); obj.Color=colorSeq(p.colorSequence or {p.colorStart or '#ffffff',p.colorEnd or '#ffffff'})
  obj.Rotation=range(p.rotation,0,360); obj.RotSpeed=range(p.rotSpeed,0,0)
  obj.LightEmission=p.lightEmission or 0; obj.LightInfluence=p.lightInfluence or 0; obj.Brightness=p.brightness or 1
  obj.ZOffset=p.zOffset or 0; obj.LockedToPart=p.lockedToPart or false; obj.VelocityInheritance=p.velocityInheritance or 0
  obj.WindAffectsDrag=p.windAffectsDrag or false; obj.TimeScale=math.clamp(p.timeScale or 1,0,1); obj.Squash=seq(p.squash,0,0)
  local rows=math.max(1,math.floor(p.flipbookRows or 1)); local cols=math.max(1,math.floor(p.flipbookColumns or 1))
  local layout=rows==1 and cols==1 and "None" or rows==2 and cols==2 and "Grid2x2" or rows==4 and cols==4 and "Grid4x4" or rows==8 and cols==8 and "Grid8x8" or "Custom"
  obj.FlipbookLayout=Enum.ParticleFlipbookLayout[layout] or Enum.ParticleFlipbookLayout.None
  obj.FlipbookSizeX=cols; obj.FlipbookSizeY=rows; obj.FlipbookFramerate=range(p.flipbookFramerate,12,12)
  obj.FlipbookMode=Enum.ParticleFlipbookMode[p.flipbookMode or "Loop"] or Enum.ParticleFlipbookMode.Loop
  obj.FlipbookStartRandom=p.flipbookStartRandom or false; obj.FlipbookBlendFrames=p.flipbookBlendFrames or false
 elseif d.className=="Beam" then
  obj.Attachment0=find(p.attachment0); obj.Attachment1=find(p.attachment1); obj.Width0=p.width0 or 1; obj.Width1=p.width1 or 1
  obj.CurveSize0=p.curveSize0 or p.curve0 or 0; obj.CurveSize1=p.curveSize1 or p.curve1 or 0; obj.Segments=p.segments or 20
  obj.FaceCamera=p.faceCamera~=false; obj.Texture=p.texture or ""; obj.TextureSpeed=p.textureSpeed or 0; obj.TextureLength=p.textureLength or 1
  obj.TextureMode=Enum.TextureMode[p.textureMode or "Stretch"] or Enum.TextureMode.Stretch
  obj.Color=colorSeq(p.colorSequence or {p.colorStart or '#ffffff',p.colorEnd or '#ffffff'}); obj.Transparency=seq(p.transparency or {p.transparencyStart or 0,p.transparencyEnd or 0},0,0); obj.LightEmission=p.lightEmission or 0; obj.LightInfluence=p.lightInfluence or 0; obj.ZOffset=p.zOffset or 0; obj.Enabled=p.enabled~=false
 elseif d.className=="Trail" then
  obj.Attachment0=find(p.attachment0); obj.Attachment1=find(p.attachment1); obj.Lifetime=p.lifetime or .5; obj.MinLength=p.minLength or 0
  obj.WidthScale=seq(p.widthScale or {p.widthStart or 1,p.widthEnd or 0},1,0); obj.Texture=p.texture or ""; obj.TextureLength=p.textureLength or 1
  obj.TextureSpeed=p.textureSpeed or 0; obj.TextureMode=Enum.TextureMode[p.textureMode or "Stretch"] or Enum.TextureMode.Stretch
  obj.Color=colorSeq(p.colorSequence or {p.colorStart or '#ffffff',p.colorEnd or '#ffffff'}); obj.Transparency=seq(p.transparency,0,1); obj.LightEmission=p.lightEmission or 0; obj.LightInfluence=p.lightInfluence or 0; obj.Enabled=p.enabled~=false
 elseif d.className=="PointLight" or d.className=="SpotLight" or d.className=="SurfaceLight" then
  obj.Color=color(d.color); obj.Brightness=p.brightness or 1; obj.Range=p.range or 8; obj.Shadows=p.shadows or false; obj.Enabled=p.enabled~=false
  if obj:IsA("SpotLight") or obj:IsA("SurfaceLight") then obj.Angle=p.angle or 90 end
 end
 if d.id then CREATED[d.id]=obj end
 if d.name then CREATED[d.name]=obj end
end
local function hostFor(d)
 local host=Instance.new("Part"); host.Name=(d.name or "VFX").."_Host"; host.Size=Vector3.new(.2,.2,.2); host.Anchored=true; host.CanCollide=false; host.CanTouch=false; host.CanQuery=false; host.Transparency=1
 local r=vec(d.rotation); host.CFrame=CFrame.new(vec(d.position))*CFrame.Angles(math.rad(r.X),math.rad(r.Y),math.rad(r.Z)); host.Parent=ROOT; return host
end
for _,d in ipairs(DATA) do
 local obj=CREATED[d.id]
 if obj then
  local parent=find(d.parent)
  if d.className=="Attachment" then
   if parent and (parent:IsA("BasePart") or parent:IsA("Attachment")) then obj.Parent=parent
   else local host=hostFor(d); obj.Position=Vector3.zero; obj.Orientation=Vector3.zero; obj.Parent=host end
  elseif d.className=="ParticleEmitter" then
   if parent and (parent:IsA("BasePart") or parent:IsA("Attachment")) then obj.Parent=parent
   else local host=hostFor(d); local attachment=Instance.new("Attachment"); attachment.Name=(d.name or "Emitter").."_Attachment"; attachment.Parent=host; obj.Parent=attachment end
  elseif d.className=="Beam" or d.className=="Trail" then
   if not obj.Attachment0 or not obj.Attachment1 then error((d.name or d.className)..": both Attachment references must resolve") end
   local effectParent=parent and parent:IsA("BasePart") and parent or (obj.Attachment0.Parent and obj.Attachment0.Parent:IsA("BasePart") and obj.Attachment0.Parent) or hostFor(d)
   obj.Parent=effectParent
  elseif d.className=="PointLight" or d.className=="SpotLight" or d.className=="SurfaceLight" then
   if parent and (parent:IsA("BasePart") or parent:IsA("Attachment")) then obj.Parent=parent
   else obj.Parent=hostFor(d) end
  else
   obj.Parent=parent or ROOT
  end
 end
end
`;
     const customFieldCount=fx.filter(o=>o.className==='ParticleEmitter').reduce((n,o)=>n+(o.properties?.graph||[]).filter(node=>node?.type==='CustomField'&&node.enabled!==false).length,0);out={filename:'radinVFX_'+safe(a.model_name)+'.server.lua',luau,warnings:customFieldCount?['There are '+customFieldCount+' custom formula VFX field node(s). The native Roblox ParticleEmitter API cannot directly expose per-particle velocity/position for these custom forces; these formulas run in the radinVFX preview and are not silently represented as native Roblox particle physics.']:[]};
    }

    else throw Error('Unknown tool');
    if(!['scene_list','scene_validate','vfx_export_luau'].includes(p.name))await db.prepare("UPDATE scenes SET scene_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token_id=?").bind(JSON.stringify(s),tid).run();
   }
   result={content:[{type:'text',text:JSON.stringify(out,null,2)}]};
  }else throw Error('Method not found');
  return json({jsonrpc:'2.0',id:q.id??null,result},200,headers);
 }catch(e){return json({jsonrpc:'2.0',id:q.id??null,error:{code:-32603,message:String(e.message||e)}},200,headers)}
}
