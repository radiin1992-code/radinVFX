import assert from 'node:assert/strict';
import {createRustEngineBridge,toPolygonMesh,fromPolygonMesh} from '../src/rust-engine-bridge.js';
const source={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1],faceColors:['#ff0000','#00ff00'],blockified:true};
const polygon=toPolygonMesh(source);assert.equal(polygon.mesh.vertices.length,4);assert.equal(polygon.mesh.faces.length,2);assert.equal(polygon.mesh.faces[1].material,1);assert.deepEqual(polygon.triangleToFace,[0,1]);
const coplanar=toPolygonMesh({...source,faceColors:['#ffffff','#ffffff']});assert.equal(coplanar.mesh.faces.length,1);assert.equal(coplanar.mesh.faces[0].vertices.length,4);assert.deepEqual(coplanar.triangleToFace,[0,0]);
const plainRoundtrip=fromPolygonMesh(polygon.mesh,[]);assert.equal(plainRoundtrip.vertexCount,4);assert.equal('faceColors' in plainRoundtrip,false,'uncolored meshes must keep indexed geometry without synthetic per-face white buffers');
const seamMesh={vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[{vertices:[0,1,2],uvs:[[0,0],[1,0],[1,1]],material:0},{vertices:[0,2,3],uvs:[[0.25,0],[1,1],[0,1]],material:0}]};
const seamOut=fromPolygonMesh(seamMesh,['#ffffff']);assert.equal(seamOut.vertexCount,5,'UV seam must duplicate only the affected corner');assert.equal(seamOut.indices.length,6);assert.deepEqual(seamOut.uvs.slice(0,2),[0,0]);assert.ok(seamOut.uvs.some((v,i)=>i%2===0&&v===0.25));
const roundtrip=fromPolygonMesh({vertices:polygon.mesh.vertices,faces:polygon.mesh.faces},polygon.palette,source);assert.equal(roundtrip.triangleCount,2);assert.deepEqual(roundtrip.faceColors,source.faceColors);assert.equal(roundtrip.blockified,true);
const memory={buffer:new ArrayBuffer(16*1024*1024)};let nextPtr=8,lastRequest=null;
const core={
 memory,
 radinvfx_alloc_bytes(length){const ptr=nextPtr;nextPtr+=length+8;if(nextPtr>memory.buffer.byteLength)throw new Error('test memory exhausted');return ptr},
 radinvfx_free_bytes(){},
 radinvfx_engine_execute(inputPtr,inputLength,outputPtr,outputCapacity){
  const req=JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer,inputPtr,inputLength)));lastRequest=req;
  let result;
  if(req.action==='create_primitive')result={ok:true,mesh:{name:req.kind,vertices:[[0,0,0],[1,0,0],[0,1,0]],faces:[{vertices:[0,1,2]}]}};
  else if(req.action==='validate_mesh')result={ok:true,report:{valid:true,faces:req.mesh.faces.length}};
  else if(['apply_modifier_stack','skin_mesh','boolean','uv_smart_project','uv_box_project','loop_cut','bridge_loops','subdivide','triangulate','delete_faces','extrude_faces','inset_face','extrude_individual','inset_individual','poke_faces','smooth_mesh','shrink_fatten','to_sphere','randomize','flip_normals','merge_vertices','transform_selected','uv_plane','uv_round','sculpt_dab','bisect_plane','recalculate_normals','connect_vertices','tris_to_quads','dissolve_flat'].includes(req.action))result={ok:true,mesh:req.mesh};
  else if(req.action==='fill_holes')result={ok:true,mesh:req.mesh,filled:1};
  else if(req.action==='auto_weights')result={ok:true,weights:{vertices:[]}};
  else if(req.action==='animation_sample')result={ok:true,poses:[{object_id:1}]};
  else if(req.action==='animation_validate')result={ok:true,fps:30,duration_frames:60,tracks:1};
  else if(req.action==='rig_action_clip')result={ok:true,clip:{name:req.kind+' · Generated',tracks:[{object_id:1,keys:[]}]},actions:['Walk','Run','Trot','Idle','Jump','Fly','Swim','Attack','Wave','Roar']};
  else if(req.action==='validate_scene')result={ok:true,issues:[]};
  else if(req.action==='scene_bounds')result={ok:true,bounds:null};
  else if(req.action==='vfx_preset')result={ok:true,effect:{name:req.name}};
  else if(req.action==='vfx_validate')result={ok:true,layers:1,length:1};
  else if(req.action==='vfx_sample')result={ok:true,particles:[{position:[0,0,0]}]};
  else if(req.action==='large_response')result={ok:true,payload:'x'.repeat(100000)};
  else result={ok:false,error:'unsupported test operation'};
  const bytes=new TextEncoder().encode(JSON.stringify(result));
  if(!outputPtr||outputCapacity<bytes.length)return bytes.length;
  new Uint8Array(memory.buffer,outputPtr,bytes.length).set(bytes);return bytes.length;
 }
};
const bridge=createRustEngineBridge(core);assert.equal(bridge.ready,true);const nativePrimitive=bridge.createPrimitive('icosphere',64);assert.equal(nativePrimitive.triangleCount,1);assert.equal(nativePrimitive.vertexCount,3);assert.equal(bridge.execute({action:'large_response'}).payload.length,100000,'Rust bridge must resize the output buffer when the first response-size probe exceeds the default capacity');assert.equal(bridge.validateMesh(source).valid,true);bridge.meshAction('delete_faces',{...source,faceColors:['#ffffff','#ffffff']},{faces:[1]});assert.deepEqual(lastRequest.faces,[0],'triangle selection must map to its merged Rust quad face');bridge.insetFace({...source,faceColors:['#ffffff','#ffffff']},1,.2);assert.equal(lastRequest.face,0,'single triangle selection must map to its merged Rust polygon face');
assert.equal(bridge.modifierStack(source,[{type:'mirrorX'}]).triangleCount,2);bridge.modifierStack(source,[{type:'trisToQuads',angle:15}]);assert.deepEqual(lastRequest.modifiers[0],{type:'tris_to_quads',angle:15});bridge.modifierStack(source,[{type:'dissolveFlat',angle:1}]);assert.deepEqual(lastRequest.modifiers[0],{type:'dissolve_flat',angle:1});assert.equal(bridge.connectVertices({...source,faceColors:['#ffffff','#ffffff']},[0,2]).triangleCount,2);assert.equal(bridge.trisToQuads(source,1).triangleCount,2);assert.equal(bridge.dissolveFlat(source,1).triangleCount,2);
bridge.modifierStack(source,[{type:'wave',amount:.3,frequency:4,axis:1}]);assert.deepEqual(lastRequest.modifiers[0],{type:'wave',amplitude:.3,frequency:4,axis:1,radial:false});
bridge.modifierStack(source,[{type:'radialWave',amount:.2,frequency:5,axis:2}]);assert.deepEqual(lastRequest.modifiers[0],{type:'wave',amplitude:.2,frequency:5,axis:2,radial:true});
bridge.modifierStack(source,[{type:'bulge',amount:.4,radius:2}]);assert.deepEqual(lastRequest.modifiers[0],{type:'bulge',strength:.4,radius:2});
bridge.modifierStack(source,[{type:'extrude',amount:.15}]);assert.deepEqual(lastRequest.modifiers[0],{type:'extrude',distance:.15});bridge.modifierStack(source,[{type:'displace',brush:'grab',amount:.5,radius:2,center:[1,2,3],offsetY:4}]);assert.deepEqual(lastRequest.modifiers[0],{type:'sculpt',brush:'grab',center:[1,2,3],radius:2,strength:.5,delta:[0,4,0]});
assert.equal(bridge.modifierStack(source,[{type:'twist'}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'bevel',amount:0.1}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'loopCut',edge:[0,1],cuts:1}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'fillHoles'}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'bridgeLoops',loop_a:[0,1,2],loop_b:[3,4,5]}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'boolean',operation:'difference',other_mesh:source}]).triangleCount,2);
assert.equal(bridge.modifierStack(source,[{type:'skin',bones:[{id:0,name:'Root',head:[0,0,0],tail:[0,1,0]}]}]).triangleCount,2);
for(const type of ['subsurf','merge','weld','mirror','array','simpleDeform','radialArray','flipNormals','center','normalize','spherize','relax','displace','wireframe','screw','cast','triangulate','skinSurface','trisToQuads','dissolveFlat','bend','taper','shearX','extrude','bulge','wave','ripple','radialWave','noise','shearY','squash'])assert.equal(bridge.modifierStack(source,[{type,amount:0.2}]).triangleCount,2,type+' must map to Rust');
assert.equal(bridge.modifierStack(source,[{type:'unsupported'}]),null);
assert.equal(bridge.extrudeFaces(source,[0],.2).triangleCount,2);assert.equal(bridge.insetFace(source,0,.2).triangleCount,2);assert.equal(bridge.extrudeIndividual(source,[0],.2).triangleCount,2);assert.equal(bridge.insetIndividual(source,[0],.2,0).triangleCount,2);assert.equal(bridge.pokeFaces(source,[0],.1).triangleCount,2);assert.equal(bridge.smoothMesh(source,.3,2).triangleCount,2);assert.equal(bridge.shrinkFatten(source,.1).triangleCount,2);assert.equal(bridge.toSphere(source,[0,1],.5).triangleCount,2);assert.equal(bridge.randomize(source,[0,1],.1).triangleCount,2);assert.equal(bridge.deleteFaces(source,[0]).triangleCount,2);assert.equal(bridge.flipNormals(source).triangleCount,2);assert.equal(bridge.mergeVertices(source,[0,1]).triangleCount,2);assert.equal(bridge.bisectPlane(source).triangleCount,2);assert.equal(bridge.recalculateNormals(source).triangleCount,2);assert.equal(bridge.uvPlane(source).triangleCount,2);assert.equal(bridge.uvRound(source).triangleCount,2);assert.equal(bridge.sculptDab(source,{brush:'inflate'}).mesh.triangleCount,2);assert.equal(bridge.uvProject(source).triangleCount,2);assert.equal(bridge.loopCut(source,[0,1]).triangleCount,2);bridge.transformVertices(source,[0,1],[1,0,0],[0,0,0],[2,1,1]);assert.equal(lastRequest.action,'transform_selected');assert.deepEqual(lastRequest.vertices,[0,1]);assert.deepEqual(lastRequest.translation,[1,0,0]);assert.deepEqual(lastRequest.pivot,[0,0,0]);assert.deepEqual(lastRequest.scale,[2,1,1]);assert.equal(bridge.fillHoles(source).filled,1);assert.equal(bridge.bridgeLoops(source,[0,1,2],[3,4,5]).triangleCount,2);assert.equal(bridge.booleanMesh(source,source,'union').triangleCount,2);
assert.deepEqual(bridge.autoWeights(source,[]),{vertices:[]});assert.equal(bridge.skinMesh(source,[],{vertices:[]}).triangleCount,2);assert.equal(bridge.sampleAnimation({},0)[0].object_id,1);assert.equal(bridge.validateAnimation({}).fps,30);assert.equal(bridge.createRigActionClip([{id:1,name:'Tail'}],'Walk').name,'Walk · Generated');assert.deepEqual(bridge.validateScene({}).issues,[]);assert.equal(bridge.sceneBounds({}),null);
assert.equal(bridge.vfxPreset('Fire').name,'Fire');assert.equal(bridge.validateVfx({}).layers,1);assert.equal(bridge.sampleVfx({},0).length,1);
assert.throws(()=>bridge.meshAction('unknown',source),/unsupported test operation/);
assert.equal(createRustEngineBridge(null).ready,false);assert.throws(()=>toPolygonMesh({...source,indices:[0,1,99]}),/out of range/);
console.log('Rust engine bridge tests passed.');
