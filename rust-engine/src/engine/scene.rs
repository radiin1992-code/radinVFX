use super::{mesh::{Mesh,Vec3},modifiers::{self,Modifier}};
use serde::{Deserialize,Serialize};
use std::collections::HashSet;

#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct Material{
 pub name:String,#[serde(default="white")]pub base_color:[f32;4],
 #[serde(default)]pub metallic:f32,#[serde(default="rough")]pub roughness:f32,
 #[serde(default)]pub emission:f32,#[serde(default)]pub alpha:f32,
 #[serde(default)]pub double_sided:bool,#[serde(default)]pub texture_uri:Option<String>,
}
fn white()->[f32;4]{[0.8,0.8,0.8,1.0]}fn rough()->f32{0.5}
impl Default for Material{fn default()->Self{Self{name:"Material".into(),base_color:white(),metallic:0.0,roughness:rough(),emission:0.0,alpha:1.0,double_sided:false,texture_uri:None}}}
#[derive(Clone,Copy,Debug,Serialize,Deserialize)]
pub struct Transform{#[serde(default)]pub position:Vec3,#[serde(default)]pub rotation:Vec3,#[serde(default="one")]pub scale:Vec3}
fn one()->Vec3{Vec3::new(1.0,1.0,1.0)}
impl Default for Transform{fn default()->Self{Self{position:Vec3::ZERO,rotation:Vec3::ZERO,scale:one()}}}
impl Transform{
 pub fn point(&self,p:Vec3)->Vec3{rotate(p.component_mul(self.scale),self.rotation)+self.position}
 pub fn vector(&self,p:Vec3)->Vec3{rotate(p.component_mul(self.scale),self.rotation)}
}
pub fn rotate(p:Vec3,r:Vec3)->Vec3{
 let(sx,cx)=r.x().sin_cos();let(sy,cy)=r.y().sin_cos();let(sz,cz)=r.z().sin_cos();
 let x=Vec3::new(p.x(),p.y()*cx-p.z()*sx,p.y()*sx+p.z()*cx);
 let y=Vec3::new(x.x()*cy+x.z()*sy,x.y(),-x.x()*sy+x.z()*cy);
 Vec3::new(y.x()*cz-y.y()*sz,y.x()*sz+y.y()*cz,y.z())
}
#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct Object{
 pub id:u64,#[serde(default)]pub name:String,#[serde(default)]pub mesh:Mesh,
 #[serde(default)]pub transform:Transform,#[serde(default)]pub parent:Option<u64>,
 #[serde(default)]pub visible:bool,#[serde(default)]pub locked:bool,
 #[serde(default)]pub materials:Vec<Material>,#[serde(default)]pub modifiers:Vec<Modifier>,
}
impl Object{pub fn new(id:u64,name:impl Into<String>,mesh:Mesh)->Self{Self{id,name:name.into(),mesh,transform:Transform::default(),parent:None,visible:true,locked:false,materials:vec![Material::default()],modifiers:Vec::new()}}
 pub fn evaluated_mesh(&self)->Result<Mesh,String>{modifiers::apply_stack(&self.mesh,&self.modifiers)}
}
#[derive(Clone,Debug,Default,Serialize,Deserialize)]
pub struct Scene{#[serde(default)]pub name:String,#[serde(default)]pub objects:Vec<Object>,#[serde(default)]pub active_object:Option<u64>,#[serde(default)]pub frame_rate:u32,#[serde(default)]pub frame_count:u32}
impl Scene{
 pub fn object(&self,id:u64)->Option<&Object>{self.objects.iter().find(|o|o.id==id)}
 pub fn object_mut(&mut self,id:u64)->Option<&mut Object>{self.objects.iter_mut().find(|o|o.id==id)}
 pub fn unique_name(&self,base:&str)->String{if self.objects.iter().all(|o|o.name!=base){return base.into()}for n in 2..100_000{let name=format!("{base}.{n:03}");if self.objects.iter().all(|o|o.name!=name){return name}}format!("{base}.copy")}
 pub fn world_point(&self,id:u64,p:Vec3)->Result<Vec3,String>{let mut chain=Vec::new();let mut current=Some(id);let mut seen=HashSet::new();for _ in 0..128{let Some(k)=current else{break};if !seen.insert(k){return Err("Object hierarchy contains a parent cycle".into())}let o=self.object(k).ok_or("Parent object does not exist")?;chain.push(o.transform);current=o.parent}if current.is_some(){return Err("Object hierarchy is too deep".into())}let mut out=p;for t in chain.iter().rev(){out=t.point(out)}Ok(out)}
 pub fn evaluated_world_mesh(&self,id:u64)->Result<Mesh,String>{let o=self.object(id).ok_or("Object not found")?;let mut mesh=o.evaluated_mesh()?;for(i,p)in mesh.vertices.clone().iter().enumerate(){mesh.vertices[i]=self.world_point(id,*p)?}Ok(mesh)}
 pub fn bounds(&self,visible_only:bool)->Option<(Vec3,Vec3)>{let mut lo=Vec3::new(f32::INFINITY,f32::INFINITY,f32::INFINITY);let mut hi=Vec3::new(f32::NEG_INFINITY,f32::NEG_INFINITY,f32::NEG_INFINITY);let mut any=false;for o in &self.objects{if visible_only&&!o.visible{continue}let Ok(m)=self.evaluated_world_mesh(o.id)else{continue};if let Some((a,b))=m.bounds(){any=true;for k in 0..3{lo.0[k]=lo.0[k].min(a.0[k]);hi.0[k]=hi.0[k].max(b.0[k])}}}any.then_some((lo,hi))}
 pub fn validate(&self)->Vec<String>{let mut issues=Vec::new();let mut ids=HashSet::new();for o in &self.objects{if !ids.insert(o.id){issues.push(format!("Duplicate object id {}",o.id))}if let Some(p)=o.parent{if p==o.id||self.object(p).is_none(){issues.push(format!("Invalid parent link on {}",o.name))}}if !o.transform.position.finite()||!o.transform.rotation.finite()||!o.transform.scale.finite(){issues.push(format!("Non-finite transform on {}",o.name))}let r=o.mesh.report();if !r.valid{issues.push(format!("Invalid mesh on {}",o.name))}}for o in &self.objects{if let Err(e)=self.world_point(o.id,Vec3::ZERO){issues.push(format!("Hierarchy {}: {e}",o.name))}}issues}
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn object_parent_transforms_compose(){let mut s=Scene::default();let mut a=Object::new(1,"Parent",Mesh::default());a.transform.position=Vec3::new(2.,0.,0.);a.transform.rotation=Vec3::new(0.,0.,std::f32::consts::FRAC_PI_2);let mut b=Object::new(2,"Child",Mesh::default());b.parent=Some(1);b.transform.position=Vec3::new(1.,0.,0.);s.objects=vec![a,b];let p=s.world_point(2,Vec3::ZERO).unwrap();assert!((p.x()-2.).abs()<1e-4);assert!((p.y()-1.).abs()<1e-4)}
 #[test]fn hierarchy_cycle_is_reported(){let mut s=Scene::default();let mut a=Object::new(1,"A",Mesh::default());let mut b=Object::new(2,"B",Mesh::default());a.parent=Some(2);b.parent=Some(1);s.objects=vec![a,b];assert!(s.validate().iter().any(|x|x.contains("cycle")))}
 #[test]fn evaluated_mesh_applies_modifier_stack(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(1.,0.,0.),Vec3::new(0.,1.,0.)];m.add_face(vec![0,1,2]);let mut o=Object::new(1,"Plane",m);o.modifiers.push(Modifier::Mirror{axis:0,merge:0.0});assert_eq!(o.evaluated_mesh().unwrap().faces.len(),2)}
}