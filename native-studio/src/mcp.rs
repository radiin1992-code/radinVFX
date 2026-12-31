//! In-process AI command surface. UI and AI mutate the same live scene model.
use serde_json::{json,Value};
use crate::{blood::{self,Shape},mesh,scene::Scene};
pub const TOOL_NAMES:&[&str]=&["scene.create","scene.duplicate","scene.delete","scene.rename","scene.transform","scene.set_material","scene.mesh_stats","modeling.sdf_create","modeling.subdivide","modeling.extrude_face","modeling.flip_winding","modeling.recalculate_normals","modeling.sdf_sample","scene.inspect"];
pub fn dispatch(scene:&mut Scene,method:&str,args:&Value)->Result<Value,String>{match method{
 "scene.create"=>{let kind=args["kind"].as_str().unwrap_or("Mesh");let name=args["name"].as_str().unwrap_or("Object");let id=if let Some(primitive)=args["primitive"].as_str(){scene.create_primitive(primitive,name,args["detail"].as_u64().unwrap_or(24) as usize)}else{scene.create(kind,name)};Ok(json!({"id":id,"kind":kind,"name":name}))},
 "scene.duplicate"=>{let id=args["id"].as_u64().ok_or("id is required")?;let source=scene.items.iter().find(|x|x.id==id).cloned().ok_or("object not found")?;let new_id=scene.create(&source.kind,format!("{} Copy",source.name));let copy=scene.get_mut(new_id).ok_or("duplicate creation failed")?;copy.position=[source.position[0]+1.0,source.position[1],source.position[2]];copy.rotation=source.rotation;copy.scale=source.scale;copy.properties=source.properties;copy.geometry=source.geometry;Ok(json!({"id":new_id,"source":id}))},
 "scene.delete"=>{let id=args["id"].as_u64().ok_or("id must be an unsigned integer")?;if !scene.remove(id){return Err(format!("object {id} not found"))}Ok(json!({"deleted":id}))},
 "scene.rename"=>{let id=args["id"].as_u64().ok_or("id is required")?;let name=args["name"].as_str().ok_or("name is required")?;let x=scene.get_mut(id).ok_or("object not found")?;x.name=name.into();Ok(json!({"id":id,"name":name}))},
 "scene.transform"=>{
  let id=args["id"].as_u64().ok_or("id is required")?;
  let current=scene.items.iter().find(|x|x.id==id).ok_or("object not found")?;
  let mut position=current.position;
  let mut scale=current.scale;
  let mut rotation=current.rotation;
  if let Some(values)=args["position"].as_array(){
   if values.len()!=3{return Err("position requires 3 numbers".into())}
   for(i,value)in values.iter().enumerate(){
    let number=value.as_f64().ok_or("position values must be numbers")?;
    if !number.is_finite()||number.abs()>1_000_000.0{return Err("position values must be finite and within ±1000000".into())}
    position[i]=number as f32;
   }
  }
  if let Some(values)=args["scale"].as_array(){
   if values.len()!=3{return Err("scale requires 3 numbers".into())}
   for(i,value)in values.iter().enumerate(){
    let number=value.as_f64().ok_or("scale values must be numbers")?;
    if !number.is_finite()||number.abs()>100_000.0||number.abs()<1.0e-6{return Err("scale values must be finite, non-zero and within ±100000".into())}
    scale[i]=number as f32;
   }
  }
  if let Some(values)=args["rotation"].as_array(){
   if values.len()!=4{return Err("rotation requires quaternion [x,y,z,w]".into())}
   let mut length_squared=0.0_f64;
   for(i,value)in values.iter().enumerate(){
    let number=value.as_f64().ok_or("rotation values must be numbers")?;
    if !number.is_finite()||number.abs()>1_000_000.0{return Err("rotation values must be finite and within ±1000000".into())}
    rotation[i]=number as f32;
    length_squared+=number*number;
   }
   if length_squared<=1.0e-16{return Err("rotation quaternion cannot be zero".into())}
   let inverse=length_squared.sqrt().recip() as f32;
   for value in &mut rotation{*value*=inverse;}
  }
  let item=scene.get_mut(id).ok_or("object not found")?;
  item.position=position;item.scale=scale;item.rotation=rotation;
  Ok(json!({"id":id,"position":position,"scale":scale,"rotation":rotation}))
 },
 "scene.set_material"=>{let id=args["id"].as_u64().ok_or("id is required")?;let color=args["color"].as_array().ok_or("color must be [r,g,b,a]")?;if color.len()!=4{return Err("color must contain four channels".into())}let mut rgba=[0u8;4];for(i,v)in color.iter().enumerate(){let n=v.as_u64().ok_or("color channels must be integers")?;if n>255{return Err("color channels must be in 0..255".into())}rgba[i]=n as u8;}let item=scene.get_mut(id).ok_or("object not found")?;item.properties["materialColor"]=json!(rgba);Ok(json!({"id":id,"color":rgba}))},
 "modeling.sdf_create"=>{let shape=match args["shape"].as_str().unwrap_or("ellipsoid"){"capsule"=>Shape::Capsule{a:[0.0,-0.65,0.0],b:[0.0,0.65,0.0],radius:0.28},"rounded_box"=>Shape::RoundedBox{half:[0.58,0.42,0.24],radius:0.18},"torus"=>Shape::Torus{major:0.58,minor:0.19},"creature"=>blood::creature_shape(),_=>Shape::Ellipsoid{radius:[0.72,0.9,0.62]}};let geometry=blood::mesh_from_shape(&shape,args["resolution"].as_u64().unwrap_or(28) as usize)?;let name=args["name"].as_str().unwrap_or("Blood SDF Mesh");let id=scene.create_mesh("BloodSdfMesh",name,geometry);let g=scene.get_mut(id).and_then(|x|x.geometry.as_ref()).ok_or("generated geometry missing")?;let stats=mesh::topology_stats(g);Ok(json!({"id":id,"vertices":stats.vertices,"triangles":stats.triangles,"boundaryEdges":stats.boundary_edges,"nonManifoldEdges":stats.non_manifold_edges}))},
 "modeling.extrude_face"=>{let id=args["id"].as_u64().ok_or("id is required")?;let face=args["face"].as_u64().ok_or("face index is required")? as usize;let distance=args["distance"].as_f64().unwrap_or(0.35) as f32;let item=scene.get_mut(id).ok_or("object not found")?;let g=item.geometry.as_mut().ok_or("object has no editable indexed mesh")?;mesh::extrude_face(g,face,distance)?;let stats=mesh::topology_stats(g);Ok(json!({"id":id,"face":face,"vertices":stats.vertices,"triangles":stats.triangles,"boundaryEdges":stats.boundary_edges,"nonManifoldEdges":stats.non_manifold_edges}))},
 "modeling.subdivide"|"modeling.flip_winding"|"modeling.recalculate_normals"=>{let id=args["id"].as_u64().ok_or("id is required")?;let item=scene.get_mut(id).ok_or("object not found")?;let g=item.geometry.as_mut().ok_or("object has no editable indexed mesh")?;match method{"modeling.subdivide"=>mesh::subdivide(g,args["levels"].as_u64().unwrap_or(1) as usize)?,"modeling.flip_winding"=>mesh::flip_winding(g),"modeling.recalculate_normals"=>mesh::recalculate_normals(g),_=>{}}let stats=mesh::topology_stats(g);Ok(json!({"id":id,"vertices":stats.vertices,"triangles":stats.triangles,"boundaryEdges":stats.boundary_edges,"nonManifoldEdges":stats.non_manifold_edges}))},
 "modeling.sdf_sample"=>{let shape=match args["shape"].as_str().unwrap_or("ellipsoid"){"capsule"=>Shape::Capsule{a:[-0.5,0.0,0.0],b:[0.5,0.0,0.0],radius:0.35},"rounded_box"=>Shape::RoundedBox{half:[0.5;3],radius:0.12},"torus"=>Shape::Torus{major:0.6,minor:0.2},"creature"=>blood::creature_shape(),_=>Shape::Ellipsoid{radius:[0.5;3]}};let p=args["point"].as_array().ok_or("point must be [x,y,z]")?;if p.len()!=3{return Err("point must contain 3 numbers".into())}let point=[p[0].as_f64().ok_or("invalid x")? as f32,p[1].as_f64().ok_or("invalid y")? as f32,p[2].as_f64().ok_or("invalid z")? as f32];Ok(json!({"distance":blood::distance(&shape,point),"kernelEmbedded":blood::BLOOD_KERNEL_SOURCE.contains("namespace radinvfx.blood")}))},
 "scene.mesh_stats"=>{let id=args["id"].as_u64().ok_or("id is required")?;let x=scene.items.iter().find(|x|x.id==id).ok_or("object not found")?;let g=x.geometry.as_ref().ok_or("object has no indexed mesh geometry")?;Ok(json!({"id":id,"vertices":g.vertices.len(),"triangles":g.indices.len()/3,"indexed":true}))},
 "scene.inspect"=>serde_json::to_value(&scene.items).map_err(|e|e.to_string()),
 _=>Err(format!("unknown radinVFX method: {method}"))
}}

/// MCP JSON-RPC 2.0 message handler. A stdio/WebSocket transport can call
/// this function without duplicating editor operations.
pub fn handle_rpc(scene:&mut Scene,request:&Value)->Option<Value>{
 let id=request.get("id").cloned().unwrap_or(Value::Null);
 let method=request["method"].as_str().unwrap_or("");
 let reply=|result:Value|json!({"jsonrpc":"2.0","id":id,"result":result});
 match method{
  "notifications/initialized"=>None,
  "ping"=>Some(reply(json!({}))),
  "initialize"=>Some(reply(json!({"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"radinvfx-native","version":"0.1.0"}}))),
  "tools/list"=>{
   let tools=json!([
    {"name":"scene.create","description":"Create a scene object or indexed primitive mesh.","inputSchema":{"type":"object","properties":{"kind":{"type":"string"},"name":{"type":"string"},"primitive":{"type":"string","enum":["Cube","UV Sphere","Cylinder","Cone","Torus","Plane","Wedge","Ring","Capsule"]},"detail":{"type":"integer","minimum":8,"maximum":64}}}},
    {"name":"scene.duplicate","description":"Duplicate a scene object and its mesh geometry.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"scene.delete","description":"Delete a scene object by id.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"scene.rename","description":"Rename a scene object.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"name":{"type":"string"}},"required":["id","name"]}},
    {"name":"scene.transform","description":"Set object position and scale.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"position":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}},"scale":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}},"rotation":{"type":"array","minItems":4,"maxItems":4,"items":{"type":"number"}}},"required":["id"]}},
    {"name":"scene.set_material","description":"Set an object's RGBA base material color.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"color":{"type":"array","minItems":4,"maxItems":4,"items":{"type":"integer","minimum":0,"maximum":255}}},"required":["id","color"]}},
    {"name":"modeling.sdf_create","description":"Generate a closed indexed mesh from the Blood signed-distance field.","inputSchema":{"type":"object","properties":{"shape":{"type":"string","enum":["ellipsoid","capsule","rounded_box","torus","creature"]},"name":{"type":"string"},"resolution":{"type":"integer","minimum":12,"maximum":64}}}},
    {"name":"modeling.subdivide","description":"Subdivide indexed triangle mesh topology.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"levels":{"type":"integer","minimum":1,"maximum":2}},"required":["id"]}},
    {"name":"modeling.extrude_face","description":"Extrude a selected triangle face along its normal and build manifold side walls.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"face":{"type":"integer","minimum":0},"distance":{"type":"number"}},"required":["id","face"]}},
    {"name":"modeling.flip_winding","description":"Flip triangle winding and recalculate vertex normals.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"modeling.recalculate_normals","description":"Recalculate smooth vertex normals.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"scene.mesh_stats","description":"Return indexed mesh vertex and triangle counts.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"modeling.sdf_sample","description":"Sample a Blood SDF kernel at a point.","inputSchema":{"type":"object","properties":{"shape":{"type":"string","enum":["ellipsoid","capsule","rounded_box","torus","creature"]},"point":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}}},"required":["point"]}},
    {"name":"scene.inspect","description":"Inspect all scene objects and transforms.","inputSchema":{"type":"object","properties":{}}}
   ]);
   Some(reply(json!({"tools":tools})))
  },
  "tools/call"=>{
   let name=request["params"]["name"].as_str().unwrap_or("");
   let args=&request["params"]["arguments"];
   match dispatch(scene,name,args){
    Ok(value)=>Some(reply(json!({"content":[{"type":"text","text":value.to_string()}],"isError":false}))),
    Err(error)=>Some(reply(json!({"content":[{"type":"text","text":error}],"isError":true})))
   }
  },
  _=>Some(json!({"jsonrpc":"2.0","id":id,"error":{"code":-32601,"message":format!("Method not found: {method}")}}))
 }
}

#[cfg(test)]mod tests{use super::*;#[test]fn transform_rejects_non_finite_or_extreme_values_without_partial_mutation(){let mut s=Scene::default();let id=s.create("Mesh","Guard Test");let before=s.items[0].clone();assert!(dispatch(&mut s,"scene.transform",&json!({"id":id,"position":[1,2,3],"scale":[1,0,1]})).is_err());assert_eq!(s.items[0],before);assert!(dispatch(&mut s,"scene.transform",&json!({"id":id,"rotation":[0,0,0,0]})).is_err());assert_eq!(s.items[0],before);assert!(dispatch(&mut s,"scene.transform",&json!({"id":id,"position":[1e100,0,0]})).is_err());assert_eq!(s.items[0],before);}
#[test]fn transform_normalizes_quaternion_and_accepts_valid_scale(){let mut s=Scene::default();let id=s.create("Mesh","Quaternion Test");let result=dispatch(&mut s,"scene.transform",&json!({"id":id,"rotation":[0,2,0,2],"scale":[2,1,0.5]})).unwrap();assert!((result["rotation"][1].as_f64().unwrap()-std::f64::consts::FRAC_1_SQRT_2).abs()<1e-6);assert_eq!(s.items[0].scale,[2.0,1.0,0.5]);}
#[test]fn ai_can_extrude_a_selected_face(){let mut s=Scene::default();let id=s.create_primitive("Cube","Extrude Test",16);let result=dispatch(&mut s,"modeling.extrude_face",&json!({"id":id,"face":0,"distance":0.4})).unwrap();assert_eq!(result["triangles"],18);assert_eq!(result["boundaryEdges"],0);assert_eq!(result["nonManifoldEdges"],0);}
#[test]fn ai_can_set_material_color(){let mut s=Scene::default();let id=s.create_primitive("Cube","Color Test",16);dispatch(&mut s,"scene.set_material",&json!({"id":id,"color":[200,120,40,255]})).unwrap();assert_eq!(s.get_mut(id).unwrap().properties["materialColor"],json!([200,120,40,255]));}
#[test]fn ai_mutates_live_scene(){let mut s=Scene::default();let r=dispatch(&mut s,"scene.create",&json!({"kind":"Mesh","primitive":"Cube","name":"AI Creature"})).unwrap();let id=r["id"].as_u64().unwrap();dispatch(&mut s,"scene.transform",&json!({"id":id,"position":[1,2,3]})).unwrap();assert_eq!(s.items[0].position,[1.0,2.0,3.0]);assert_eq!(s.items[0].geometry.as_ref().unwrap().indices.len()/3,12);let rpc=json!({"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"modeling.subdivide","arguments":{"id":id,"levels":1}}});let response=handle_rpc(&mut s,&rpc).unwrap();assert_eq!(response["id"],9);assert_eq!(s.items[0].geometry.as_ref().unwrap().indices.len()/3,48);let sdf=dispatch(&mut s,"modeling.sdf_create",&json!({"shape":"ellipsoid","resolution":16})).unwrap();let sdf_id=sdf["id"].as_u64().unwrap();assert_eq!(sdf["boundaryEdges"],0);assert!(s.items.iter().find(|x|x.id==sdf_id).unwrap().geometry.is_some());}}
