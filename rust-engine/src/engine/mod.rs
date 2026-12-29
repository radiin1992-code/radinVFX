pub mod animation;
pub mod csg;
pub mod mesh;
pub mod modeling;
pub mod modifiers;
pub mod primitives;
pub mod rig;
pub mod scene;
pub mod vfx;
pub mod sculpt;

use serde_json::{json,Value};
const MAX_ENGINE_VERTICES:usize=80_000;
const MAX_ENGINE_FACES:usize=120_000;
use mesh::{Mesh,Vec3};
use modifiers::Modifier;
use scene::Scene;
use std::panic::{catch_unwind,AssertUnwindSafe};

pub fn execute(input:&str)->String{
 let result=catch_unwind(AssertUnwindSafe(||execute_value(input)));
 match result{Ok(Ok(v))=>v.to_string(),Ok(Err(e))=>json!({"ok":false,"error":e}).to_string(),Err(_)=>json!({"ok":false,"error":"Engine operation failed safely; the scene was not changed."}).to_string()}
}
fn execute_value(input:&str)->Result<Value,String>{
 let req:Value=serde_json::from_str(input).map_err(|e|format!("Invalid engine request: {e}"))?;
 let action=req.get("action").and_then(Value::as_str).ok_or("Engine request requires an action")?;
 if action=="create_primitive"{let kind=req.get("kind").and_then(Value::as_str).unwrap_or("cube");let detail=req.get("detail").and_then(Value::as_u64).unwrap_or(24)as usize;let mesh=primitives::create(kind,detail)?;return Ok(mesh_result(mesh))}
 if action=="validate_scene"||action=="scene_bounds"||action=="evaluate_scene_object"{let scene:Scene=serde_json::from_value(req.get("scene").cloned().ok_or("Scene payload is missing")?).map_err(|e|format!("Invalid scene: {e}"))?;if action=="validate_scene"{let issues=scene.validate();return Ok(json!({"ok":issues.is_empty(),"issues":issues,"object_count":scene.objects.len()}))}if action=="scene_bounds"{let bounds=scene.bounds(true);return Ok(json!({"ok":true,"bounds":bounds}))}let id=req.get("object_id").and_then(Value::as_u64).ok_or("object_id is required")?;let mesh=scene.evaluated_world_mesh(id)?;return Ok(mesh_result(mesh))}
 if action=="rig_action_clip"{let bones:Vec<rig::Bone>=serde_json::from_value(req.get("bones").cloned().ok_or("Rig bones are missing")?).map_err(|e|format!("Invalid rig bones: {e}"))?;let kind=req.get("kind").and_then(Value::as_str).unwrap_or("Walk");let fps=number(&req,"fps",30.0)as u32;let duration=number(&req,"duration_frames",60.0)as u32;let amount=number(&req,"amount",1.0);let clip=rig::action_clip(&bones,kind,fps,duration,amount)?;return Ok(json!({"ok":true,"clip":clip,"actions":rig::ACTS}))}
 if action=="animation_validate"||action=="animation_sample"{let clip:animation::AnimationClip=serde_json::from_value(req.get("clip").cloned().ok_or("Animation clip is missing")?).map_err(|e|format!("Invalid animation clip: {e}"))?;let issues=clip.validate();if !issues.is_empty(){return Ok(json!({"ok":false,"issues":issues}))}if action=="animation_validate"{return Ok(json!({"ok":true,"fps":clip.fps,"duration_frames":clip.duration_frames,"tracks":clip.tracks.len()}))}let frame=number(&req,"frame",0.0);return Ok(json!({"ok":true,"poses":clip.sample(frame)}))}
 if action=="vfx_preset"{let name=req.get("name").and_then(Value::as_str).unwrap_or("Fire");let effect=vfx::Effect::preset(name).ok_or(format!("Unknown VFX preset: {name}"))?;return Ok(json!({"ok":true,"effect":effect,"presets":vfx::Effect::PRESETS}))}
 if action=="vfx_validate"||action=="vfx_sample"{let mut effect:vfx::Effect=serde_json::from_value(req.get("effect").cloned().ok_or("VFX effect payload is missing")?).map_err(|e|format!("Invalid VFX effect: {e}"))?;effect.limit();let issues=effect.validate();if !issues.is_empty(){return Ok(json!({"ok":false,"issues":issues}))}if action=="vfx_validate"{return Ok(json!({"ok":true,"layers":effect.layers.len(),"length":effect.length}))}let time=number(&req,"time",0.0);let origin=read_vec3(&req,"origin",Vec3::ZERO);let seed=req.get("seed").and_then(Value::as_u64).unwrap_or(1)as u32;let particles=effect.sample(time,origin,seed);return Ok(json!({"ok":true,"particles":particles,"count":particles.len()}))}
 if action=="auto_weights"{let mesh:Mesh=serde_json::from_value(req.get("mesh").cloned().ok_or("Mesh payload is missing")?).map_err(|e|format!("Invalid mesh: {e}"))?;if mesh.vertices.len()>MAX_ENGINE_VERTICES||mesh.faces.len()>MAX_ENGINE_FACES{return Err("Mesh exceeds the Rust engine geometry safety limits".into())}let bones:Vec<rig::Bone>=serde_json::from_value(req.get("bones").cloned().ok_or("Bones are missing")?).map_err(|e|format!("Invalid bones: {e}"))?;let weights=rig::auto_weights(&mesh,&bones)?;return Ok(json!({"ok":true,"weights":weights}))}
 if action=="skin_mesh"{let mesh:Mesh=serde_json::from_value(req.get("mesh").cloned().ok_or("Mesh payload is missing")?).map_err(|e|format!("Invalid mesh: {e}"))?;if mesh.vertices.len()>MAX_ENGINE_VERTICES||mesh.faces.len()>MAX_ENGINE_FACES{return Err("Mesh exceeds the Rust engine geometry safety limits".into())}let bones:Vec<rig::Bone>=serde_json::from_value(req.get("bones").cloned().ok_or("Bones are missing")?).map_err(|e|format!("Invalid bones: {e}"))?;let weights:rig::SkinWeights=serde_json::from_value(req.get("weights").cloned().ok_or("Skin weights are missing")?).map_err(|e|format!("Invalid skin weights: {e}"))?;let poses:Vec<rig::BonePose>=serde_json::from_value(req.get("poses").cloned().unwrap_or(json!([]))).map_err(|e|format!("Invalid bone poses: {e}"))?;let mesh=rig::skin(&mesh,&bones,&weights,&poses)?;return Ok(mesh_result(mesh))}
 let mut mesh:Mesh=serde_json::from_value(req.get("mesh").cloned().ok_or("Mesh payload is missing")?).map_err(|e|format!("Invalid mesh: {e}"))?;
 let initial=mesh.report();if !initial.valid{return Err(format!("Input mesh is invalid: {} bad indices, {} bad faces, {} non-finite vertices",initial.invalid_indices,initial.invalid_faces,initial.non_finite_vertices))}
 match action{
  "validate_mesh"|"mesh_stats"=>Ok(json!({"ok":true,"report":initial})),
  "extrude_faces"=>{let ids=read_usize_list(&req,"faces")?;let d=number(&req,"distance",0.25);mesh=modeling::extrude_faces(&mesh,&ids,d)?;Ok(mesh_result(mesh))},
  "inset_face"=>{let id=number(&req,"face",0.0).max(0.0)as usize;let amount=number(&req,"amount",0.2);mesh=modeling::inset_face(&mesh,id,amount)?;Ok(mesh_result(mesh))},
  "extrude_individual"=>{let ids=read_usize_list(&req,"faces")?;mesh=modeling::extrude_individual(&mesh,&ids,number(&req,"distance",0.25))?;Ok(mesh_result(mesh))},
  "inset_individual"=>{let ids=read_usize_list(&req,"faces")?;mesh=modeling::inset_individual(&mesh,&ids,number(&req,"amount",0.2),number(&req,"depth",0.0))?;Ok(mesh_result(mesh))},
  "poke_faces"=>{let ids=read_usize_list(&req,"faces")?;mesh=modeling::poke_faces(&mesh,&ids,number(&req,"offset",0.0))?;Ok(mesh_result(mesh))},
  "connect_vertices"=>{let ids=read_u32_list(&req,"vertices")?;mesh=modeling::connect_vertices(&mesh,&ids)?;Ok(mesh_result(mesh))},
  "triangulate"=>{mesh=modeling::triangulate(&mesh);Ok(mesh_result(mesh))},
  "tris_to_quads"=>{mesh=modeling::tris_to_quads(&mesh,number(&req,"angle",30.0));Ok(mesh_result(mesh))},
  "dissolve_flat"=>{mesh=modeling::dissolve_flat(&mesh,number(&req,"angle",1.0));Ok(mesh_result(mesh))},
  "smooth_mesh"=>{mesh=modeling::smooth_mesh(&mesh,number(&req,"factor",0.5),number(&req,"iterations",1.0)as usize);Ok(mesh_result(mesh))},
  "shrink_fatten"=>{mesh=modeling::shrink_fatten(&mesh,number(&req,"distance",0.1));Ok(mesh_result(mesh))},
  "to_sphere"=>{let ids=read_u32_list(&req,"vertices")?;mesh=modeling::to_sphere(&mesh,&ids,number(&req,"factor",1.0),number(&req,"radius",0.0))?;Ok(mesh_result(mesh))},
  "randomize"=>{let ids=read_u32_list(&req,"vertices")?;mesh=modeling::randomize(&mesh,&ids,number(&req,"amount",0.1),req.get("seed").and_then(Value::as_u64).unwrap_or(1)as u32)?;Ok(mesh_result(mesh))},
  "uv_plane"=>{mesh=modeling::uv_plane(&mesh,read_vec3(&req,"right",Vec3::new(1.0,0.0,0.0)),read_vec3(&req,"up",Vec3::new(0.0,1.0,0.0)));Ok(mesh_result(mesh))},
  "uv_round"=>{mesh=modeling::uv_round(&mesh,req.get("sphere").and_then(Value::as_bool).unwrap_or(false));Ok(mesh_result(mesh))},
  "subdivide"=>{let levels=number(&req,"levels",1.0).clamp(1.0,3.0)as usize;for _ in 0..levels{mesh=modeling::subdivide(&mesh)?}Ok(mesh_result(mesh))},
  "delete_faces"=>{let ids=read_usize_list(&req,"faces")?;mesh=modeling::delete_faces(&mesh,&ids);Ok(mesh_result(mesh))},
  "flip_normals"=>{let ids=req.get("faces").and_then(Value::as_array).map(|a|a.iter().filter_map(Value::as_u64).map(|v|v as usize).collect::<Vec<_>>());mesh=modeling::flip_normals(&mesh,ids.as_deref());Ok(mesh_result(mesh))},
  "merge_vertices"=>{let ids=read_u32_list(&req,"vertices")?;mesh=modeling::merge_vertices(&mesh,&ids)?;Ok(mesh_result(mesh))},
  "transform_selected"=>{let ids=read_u32_list(&req,"vertices")?;mesh=modeling::transform_selected(&mesh,&ids,read_vec3(&req,"translation",Vec3::ZERO),read_vec3(&req,"pivot",Vec3::ZERO),read_vec3(&req,"scale",Vec3::new(1.0,1.0,1.0)))?;Ok(mesh_result(mesh))},
  "bisect_plane"=>{mesh=modeling::bisect_plane(&mesh,read_vec3(&req,"point",Vec3::ZERO),read_vec3(&req,"normal",Vec3::new(0.0,0.0,1.0)),req.get("keep_positive").and_then(Value::as_bool).unwrap_or(true),req.get("fill").and_then(Value::as_bool).unwrap_or(false))?;Ok(mesh_result(mesh))},
  "recalculate_normals"=>{mesh=modeling::recalculate_normals(&mesh,req.get("inside").and_then(Value::as_bool).unwrap_or(false))?;Ok(mesh_result(mesh))},
  "loop_cut"=>{let e=read_u32_list(&req,"edge")?;if e.len()!=2{return Err("edge must contain exactly two vertex indices".into())}mesh=modeling::loop_cut(&mesh,[e[0],e[1]],number(&req,"cuts",1.0)as usize,number(&req,"slide",0.0))?;Ok(mesh_result(mesh))},
  "fill_holes"=>{let(mesh,count)=modeling::fill_holes(&mesh)?;let mut result=mesh_result(mesh);result["filled"]=json!(count);Ok(result)},
  "bridge_loops"=>{let a=read_u32_list(&req,"loop_a")?;let b=read_u32_list(&req,"loop_b")?;mesh=modeling::bridge_loops(&mesh,&a,&b,number(&req,"twist",0.0)as usize)?;Ok(mesh_result(mesh))},
  "uv_box_project"=>{mesh=modeling::uv_box_project(&mesh);Ok(mesh_result(mesh))},
  "uv_smart_project"=>{mesh=modeling::uv_smart_project(&mesh,number(&req,"margin",0.02));Ok(mesh_result(mesh))},
  "boolean"=>{let other:Mesh=serde_json::from_value(req.get("other_mesh").cloned().ok_or("other_mesh payload is missing")?).map_err(|e|format!("Invalid second mesh: {e}"))?;let operation=req.get("operation").and_then(Value::as_str).unwrap_or("union");let op=match operation{"union"=>csg::BooleanOp::Union,"difference"=>csg::BooleanOp::Difference,"intersection"=>csg::BooleanOp::Intersection,_=>return Err("Boolean operation must be union, difference or intersection".into())};mesh=csg::boolean(&mesh,&other,op)?;Ok(mesh_result(mesh))},
  "apply_modifier"=>{let m:Modifier=serde_json::from_value(req.get("modifier").cloned().ok_or("Modifier payload is missing")?).map_err(|e|format!("Invalid modifier: {e}"))?;mesh=modifiers::apply(&mesh,&m)?;Ok(mesh_result(mesh))},
  "apply_modifier_stack"=>{let stack:Vec<Modifier>=serde_json::from_value(req.get("modifiers").cloned().ok_or("Modifier stack is missing")?).map_err(|e|format!("Invalid modifier stack: {e}"))?;mesh=modifiers::apply_stack(&mesh,&stack)?;Ok(mesh_result(mesh))},
  "sculpt_dab"=>{let center=read_vec3(&req,"center",Vec3::ZERO);let radius=number(&req,"radius",1.0);let strength=number(&req,"strength",0.2);let delta=read_vec3(&req,"delta",Vec3::ZERO);let brush=req.get("brush").and_then(Value::as_str).unwrap_or("draw");let brush=match brush{"draw"=>sculpt::Brush::Draw,"clay"=>sculpt::Brush::Clay,"inflate"=>sculpt::Brush::Inflate,"crease"=>sculpt::Brush::Crease,"smooth"=>sculpt::Brush::Smooth,"flatten"=>sculpt::Brush::Flatten,"pinch"=>sculpt::Brush::Pinch,"grab"=>sculpt::Brush::Grab,"displace"=>sculpt::Brush::Displace,"twist"=>sculpt::Brush::Twist,"mask"=>sculpt::Brush::Mask,_=>return Err("Unknown sculpt brush".into())};let mut mask=req.get("mask").and_then(Value::as_array).map(|a|a.iter().map(|x|x.as_f64().unwrap_or(0.0)as f32).collect()).unwrap_or_default();sculpt::dab(&mut mesh,&mut mask,brush,center,radius,strength,delta);let mut out=mesh_result(mesh);out["mask"]=json!(mask);Ok(out)},
  _=>Err(format!("Unknown engine action: {action}"))
 }
}
fn mesh_result(mesh:Mesh)->Value{if mesh.vertices.len()>MAX_ENGINE_VERTICES||mesh.faces.len()>MAX_ENGINE_FACES{return json!({"ok":false,"error":"Modeling operation exceeds the 80,000-vertex / 120,000-face engine safety limit"})}let report=mesh.report();json!({"ok":report.valid,"mesh":mesh,"report":report})}
fn number(v:&Value,key:&str,default:f32)->f32{v.get(key).and_then(Value::as_f64).map(|n|n as f32).filter(|n|n.is_finite()).unwrap_or(default)}
fn read_vec3(v:&Value,key:&str,default:Vec3)->Vec3{v.get(key).and_then(Value::as_array).filter(|a|a.len()==3).map(|a|Vec3::new(a[0].as_f64().unwrap_or(default.x()as f64)as f32,a[1].as_f64().unwrap_or(default.y()as f64)as f32,a[2].as_f64().unwrap_or(default.z()as f64)as f32)).unwrap_or(default)}
fn read_usize_list(v:&Value,key:&str)->Result<Vec<usize>,String>{v.get(key).and_then(Value::as_array).ok_or(format!("{key} must be an array"))?.iter().map(|x|x.as_u64().map(|n|n as usize).ok_or(format!("{key} contains an invalid index"))).collect()}
fn read_u32_list(v:&Value,key:&str)->Result<Vec<u32>,String>{v.get(key).and_then(Value::as_array).ok_or(format!("{key} must be an array"))?.iter().map(|x|x.as_u64().and_then(|n|u32::try_from(n).ok()).ok_or(format!("{key} contains an invalid index"))).collect()}

#[cfg(test)]mod tests{
 use super::*;
 #[test]fn mesh_result_rejects_geometry_above_mobile_budget(){let mut mesh=Mesh::default();mesh.vertices=vec![Vec3::ZERO;MAX_ENGINE_VERTICES+1];let result=mesh_result(mesh);assert_eq!(result["ok"],false);assert!(result["error"].as_str().unwrap().contains("80,000-vertex"))}
 #[test]fn json_api_builds_primitives_and_reports_topology(){let out:Value=serde_json::from_str(&execute(r#"{"action":"create_primitive","kind":"cube","detail":24}"#)).unwrap();assert_eq!(out["ok"],true);assert_eq!(out["report"]["vertices"],8);assert_eq!(out["report"]["faces"],6)}
 #[test]fn json_api_applies_modeling_and_modifier_stack(){let mesh=primitives::create("cube",12).unwrap();let input=json!({"action":"apply_modifier_stack","mesh":mesh,"modifiers":[{"type":"subdivide","levels":1},{"type":"smooth","factor":0.1,"iterations":1}]});let out:Value=serde_json::from_str(&execute(&input.to_string())).unwrap();assert_eq!(out["ok"],true);assert_eq!(out["report"]["faces"],24)}
 #[test]fn malformed_requests_return_errors_not_panics(){let out:Value=serde_json::from_str(&execute(r#"{"action":"inset_face","mesh":{"vertices":[],"faces":[]}}"#)).unwrap();assert_eq!(out["ok"],false)}
 #[test]fn animation_api_samples_keyframed_object_poses(){let req=json!({"action":"animation_sample","frame":5.0,"clip":{"name":"Move","fps":30,"duration_frames":20,"looped":false,"tracks":[{"object_id":7,"keys":[{"frame":0.0,"position":[0.0,0.0,0.0],"rotation":[0.0,0.0,0.0],"scale":[1.0,1.0,1.0],"easing":"linear"},{"frame":10.0,"position":[10.0,0.0,0.0],"rotation":[0.0,0.0,0.0],"scale":[2.0,2.0,2.0],"easing":"linear"}]}]}});let out:Value=serde_json::from_str(&execute(&req.to_string())).unwrap();assert_eq!(out["ok"],true);assert!((out["poses"][0][1]["position"][0].as_f64().unwrap()-5.0).abs()<1e-5)}
 #[test]fn boolean_modifier_runs_inside_non_destructive_stack(){let a=primitives::create("cube",12).unwrap();let mut b=primitives::create("cube",12).unwrap();for p in &mut b.vertices{p.0[0]+=0.5}let req=json!({"action":"apply_modifier_stack","mesh":a,"modifiers":[{"type":"boolean","operation":"union","other_mesh":b}]});let out:Value=serde_json::from_str(&execute(&req.to_string())).unwrap();assert_eq!(out["ok"],true);assert!(out["report"]["faces"].as_u64().unwrap()>6)}
 #[test]fn vfx_api_loads_presets_and_samples_particles(){let req=json!({"action":"vfx_preset","name":"Explosion"});let preset:Value=serde_json::from_str(&execute(&req.to_string())).unwrap();assert_eq!(preset["ok"],true);let effect=preset["effect"].clone();let sample=json!({"action":"vfx_sample","effect":effect,"time":0.5,"origin":[1.0,2.0,3.0],"seed":7});let out:Value=serde_json::from_str(&execute(&sample.to_string())).unwrap();assert_eq!(out["ok"],true);assert!(out["count"].as_u64().unwrap()>0)}
 #[test]fn rig_api_builds_normalized_skin_weights(){let mesh=primitives::create("plane",8).unwrap();let req=json!({"action":"auto_weights","mesh":mesh,"bones":[{"id":0,"name":"Root","head":[0.0,0.0,0.0],"tail":[0.0,1.0,0.0],"radius":1.0}]});let out:Value=serde_json::from_str(&execute(&req.to_string())).unwrap();assert_eq!(out["ok"],true);for weights in out["weights"]["vertices"].as_array().unwrap(){let total:f64=weights.as_array().unwrap().iter().map(|w|w["weight"].as_f64().unwrap()).sum();assert!((total-1.0).abs()<1e-5)}}
}