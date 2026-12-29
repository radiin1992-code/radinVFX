use super::mesh::{Face,Mesh,Vec3};
use std::collections::HashMap;
const EPS:f32=1e-5;
#[derive(Clone,Copy,Debug)]struct Plane{normal:Vec3,w:f32}
impl Plane{
 fn from_points(v:&[Vec3])->Option<Self>{if v.len()<3{return None}let n=(v[1]-v[0]).cross(v[2]-v[0]).normalized();(n.length()>0.5).then_some(Self{normal:n,w:n.dot(v[0])})}
 fn flip(&mut self){self.normal=-self.normal;self.w=-self.w}
 fn split(&self,p:Polygon,front:&mut Vec<Polygon>,back:&mut Vec<Polygon>,coplanar_front:&mut Vec<Polygon>,coplanar_back:&mut Vec<Polygon>){
  let mut kinds=Vec::with_capacity(p.vertices.len());let mut kind=0u8;
  for v in &p.vertices{let d=self.normal.dot(*v)-self.w;let k=if d< -EPS{2}else if d>EPS{1}else{0};kind|=k;kinds.push(k)}
  match kind{0=>{if self.normal.dot(p.normal())>0.0{coplanar_front.push(p)}else{coplanar_back.push(p)}},1=>front.push(p),2=>back.push(p),_=>{
   let mut f=Vec::new();let mut b=Vec::new();for i in 0..p.vertices.len(){let j=(i+1)%p.vertices.len();let(a,c)=(p.vertices[i],p.vertices[j]);let(ta,tb)=(kinds[i],kinds[j]);if ta!=2{f.push(a)}if ta!=1{b.push(a)}if (ta|tb)==3{let d=c-a;let den=self.normal.dot(d);if den.abs()>1e-10{let t=(self.w-self.normal.dot(a))/den;let v=a+d*t;f.push(v);b.push(v)}}}
   if f.len()>=3{front.push(Polygon{vertices:f,material:p.material})}if b.len()>=3{back.push(Polygon{vertices:b,material:p.material})}
  }}
 }
}
#[derive(Clone,Debug)]struct Polygon{vertices:Vec<Vec3>,material:u16}
impl Polygon{fn normal(&self)->Vec3{if self.vertices.len()<3{Vec3::ZERO}else{(self.vertices[1]-self.vertices[0]).cross(self.vertices[2]-self.vertices[0]).normalized()}}fn flip(&mut self){self.vertices.reverse()}}
#[derive(Clone,Default)]struct Node{plane:Option<Plane>,polygons:Vec<Polygon>,front:Option<Box<Node>>,back:Option<Box<Node>>}
impl Node{
 fn invert(&mut self){for p in &mut self.polygons{p.flip()}if let Some(p)=&mut self.plane{p.flip()}if let Some(n)=&mut self.front{n.invert()}if let Some(n)=&mut self.back{n.invert()}std::mem::swap(&mut self.front,&mut self.back)}
 fn clip_polygons(&self,polys:Vec<Polygon>)->Vec<Polygon>{let Some(plane)=self.plane else{return polys};let(mut front,mut back,mut cf,mut cb)=(Vec::new(),Vec::new(),Vec::new(),Vec::new());for p in polys{plane.split(p,&mut front,&mut back,&mut cf,&mut cb)}front.extend(cf);back.extend(cb);let front=if let Some(n)=&self.front{n.clip_polygons(front)}else{front};let back=if let Some(n)=&self.back{n.clip_polygons(back)}else{Vec::new()};let mut out=front;out.extend(back);out}
 fn clip_to(&mut self,other:&Node){self.polygons=other.clip_polygons(std::mem::take(&mut self.polygons));if let Some(n)=&mut self.front{n.clip_to(other)}if let Some(n)=&mut self.back{n.clip_to(other)}}
 fn all(&self,out:&mut Vec<Polygon>){out.extend(self.polygons.clone());if let Some(n)=&self.front{n.all(out)}if let Some(n)=&self.back{n.all(out)}}
 fn build(&mut self,polys:Vec<Polygon>){if polys.is_empty(){return}if self.plane.is_none(){self.plane=polys.iter().find_map(|p|Plane::from_points(&p.vertices))}let Some(plane)=self.plane else{return};let(mut front,mut back,mut cf,mut cb)=(Vec::new(),Vec::new(),Vec::new(),Vec::new());for p in polys{plane.split(p,&mut front,&mut back,&mut cf,&mut cb)}self.polygons.extend(cf);self.polygons.extend(cb);if !front.is_empty(){self.front.get_or_insert_with(||Box::new(Node::default())).build(front)}if !back.is_empty(){self.back.get_or_insert_with(||Box::new(Node::default())).build(back)}}
}
#[derive(Clone,Copy,Debug,PartialEq)]pub enum BooleanOp{Union,Difference,Intersection}
fn polygons(mesh:&Mesh)->Vec<Polygon>{mesh.faces.iter().filter_map(|f|{let v:Vec<Vec3>=f.vertices.iter().filter_map(|i|mesh.vertices.get(*i as usize).copied()).collect();(v.len()>=3).then_some(Polygon{vertices:v,material:f.material})}).collect()}
fn from_polygons(polys:Vec<Polygon>)->Mesh{
 let mut out=Mesh::default();let mut map=HashMap::<[i64;3],u32>::new();for p in polys{let mut ids=Vec::new();for v in p.vertices{let key=[(v.x()/(EPS*2.0)).round()as i64,(v.y()/(EPS*2.0)).round()as i64,(v.z()/(EPS*2.0)).round()as i64];let id=*map.entry(key).or_insert_with(||out.add_vertex(v));if ids.last()!=Some(&id){ids.push(id)}}if ids.len()>2&&ids.first()==ids.last(){ids.pop();}if ids.len()>=3{let mut f=Face::new(ids);f.material=p.material;out.faces.push(f)}}out.compact();out
}
fn checked(mesh:&Mesh)->Result<(),String>{let r=mesh.report();if !r.valid{return Err("Boolean input contains invalid mesh data".into())}if !mesh.is_closed(){return Err("Boolean operations require closed manifold input meshes".into())}Ok(())}
pub fn boolean(a:&Mesh,b:&Mesh,op:BooleanOp)->Result<Mesh,String>{
 checked(a)?;checked(b)?;let mut left=Node::default();let mut right=Node::default();left.build(polygons(a));right.build(polygons(b));
 match op{
 BooleanOp::Union=>{left.clip_to(&right);right.clip_to(&left);right.invert();right.clip_to(&left);right.invert();let mut p=Vec::new();right.all(&mut p);left.build(p);let mut out=Vec::new();left.all(&mut out);Ok(from_polygons(out))}
 BooleanOp::Difference=>{left.invert();left.clip_to(&right);right.clip_to(&left);right.invert();right.clip_to(&left);right.invert();let mut p=Vec::new();right.all(&mut p);left.build(p);left.invert();let mut out=Vec::new();left.all(&mut out);Ok(from_polygons(out))}
 BooleanOp::Intersection=>{left.invert();right.clip_to(&left);right.invert();left.clip_to(&right);right.clip_to(&left);let mut p=Vec::new();right.all(&mut p);left.build(p);left.invert();let mut out=Vec::new();left.all(&mut out);Ok(from_polygons(out))}
 }
}
#[cfg(test)]mod tests{
 use super::*;use crate::engine::primitives;
 fn shifted(x:f32)->Mesh{let mut m=primitives::create("cube",12).unwrap();for p in &mut m.vertices{p.0[0]+=x}m}
 #[test]fn union_of_overlapping_cubes_has_expected_volume(){let out=boolean(&shifted(0.0),&shifted(0.5),BooleanOp::Union).unwrap();assert!(out.report().valid);assert!(out.is_closed());assert!((out.volume()-1.5).abs()<0.03,"volume {}",out.volume())}
 #[test]fn intersection_of_overlapping_cubes_keeps_overlap(){let out=boolean(&shifted(0.0),&shifted(0.5),BooleanOp::Intersection).unwrap();assert!(out.is_closed());assert!((out.volume()-0.5).abs()<0.03,"volume {}",out.volume())}
 #[test]fn difference_removes_the_overlap(){let out=boolean(&shifted(0.0),&shifted(0.5),BooleanOp::Difference).unwrap();assert!(out.is_closed());assert!((out.volume()-0.5).abs()<0.03,"volume {}",out.volume())}
 #[test]fn open_mesh_is_rejected(){let p=primitives::create("plane",12).unwrap();assert!(boolean(&p,&shifted(0.0),BooleanOp::Union).is_err())}
}