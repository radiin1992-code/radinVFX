//! In-process AI command surface. UI and AI mutate the same live scene model.
use serde_json::{json,Value};
use crate::{blood::{self,Shape},scene::Scene};
pub const TOOL_NAMES:&[&str]=&["scene.create","scene.delete","scene.rename","scene.transform","scene.mesh_stats","modeling.sdf_sample","scene.inspect"];
pub fn dispatch(scene:&mut Scene,method:&str,args:&Value)->Result<Value,String>{match method{
 "scene.create"=>{let kind=args["kind"].as_str().unwrap_or("Mesh");let name=args["name"].as_str().unwrap_or("Object");let id=if let Some(primitive)=args["primitive"].as_str(){scene.create_primitive(primitive,name,args["detail"].as_u64().unwrap_or(24) as usize)}else{scene.create(kind,name)};Ok(json!({"id":id,"kind":kind,"name":name}))},
 "scene.delete"=>{let id=args["id"].as_u64().ok_or("id must be an unsigned integer")?;if !scene.remove(id){return Err(format!("object {id} not found"))}Ok(json!({"deleted":id}))},
 "scene.rename"=>{let id=args["id"].as_u64().ok_or("id is required")?;let name=args["name"].as_str().ok_or("name is required")?;let x=scene.get_mut(id).ok_or("object not found")?;x.name=name.into();Ok(json!({"id":id,"name":name}))},
 "scene.transform"=>{let id=args["id"].as_u64().ok_or("id is required")?;let x=scene.get_mut(id).ok_or("object not found")?;if let Some(v)=args["position"].as_array(){if v.len()!=3{return Err("position requires 3 numbers".into())}for(i,n)in v.iter().enumerate(){x.position[i]=n.as_f64().ok_or("invalid position")? as f32;}}if let Some(v)=args["scale"].as_array(){if v.len()!=3{return Err("scale requires 3 numbers".into())}for(i,n)in v.iter().enumerate(){x.scale[i]=n.as_f64().ok_or("invalid scale")? as f32;}}Ok(json!({"id":id,"position":x.position,"scale":x.scale}))},
 "modeling.sdf_sample"=>{let shape=match args["shape"].as_str().unwrap_or("ellipsoid"){"capsule"=>Shape::Capsule{a:[-0.5,0.0,0.0],b:[0.5,0.0,0.0],radius:0.35},"rounded_box"=>Shape::RoundedBox{half:[0.5;3],radius:0.12},"torus"=>Shape::Torus{major:0.6,minor:0.2},_=>Shape::Ellipsoid{radius:[0.5;3]}};let p=args["point"].as_array().ok_or("point must be [x,y,z]")?;if p.len()!=3{return Err("point must contain 3 numbers".into())}let point=[p[0].as_f64().ok_or("invalid x")? as f32,p[1].as_f64().ok_or("invalid y")? as f32,p[2].as_f64().ok_or("invalid z")? as f32];Ok(json!({"distance":blood::distance(shape,point),"kernelEmbedded":blood::BLOOD_KERNEL_SOURCE.contains("namespace radinvfx.blood")}))},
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
    {"name":"scene.delete","description":"Delete a scene object by id.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"scene.rename","description":"Rename a scene object.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"name":{"type":"string"}},"required":["id","name"]}},
    {"name":"scene.transform","description":"Set object position and scale.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"},"position":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}},"scale":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}}},"required":["id"]}},
    {"name":"scene.mesh_stats","description":"Return indexed mesh vertex and triangle counts.","inputSchema":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},
    {"name":"modeling.sdf_sample","description":"Sample a Blood SDF kernel at a point.","inputSchema":{"type":"object","properties":{"shape":{"type":"string","enum":["ellipsoid","capsule","rounded_box","torus"]},"point":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}}},"required":["point"]}},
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

#[cfg(test)]mod tests{use super::*;#[test]fn ai_mutates_live_scene(){let mut s=Scene::default();let r=dispatch(&mut s,"scene.create",&json!({"kind":"Mesh","primitive":"Cube","name":"AI Creature"})).unwrap();let id=r["id"].as_u64().unwrap();dispatch(&mut s,"scene.transform",&json!({"id":id,"position":[1,2,3]})).unwrap();assert_eq!(s.items[0].position,[1.0,2.0,3.0]);assert_eq!(s.items[0].geometry.as_ref().unwrap().indices.len()/3,12);}}
