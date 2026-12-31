use serde::{Deserialize,Serialize};
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct Bone{pub id:u64,pub name:String,pub parent:Option<u64>,pub head:[f32;3],pub tail:[f32;3],pub rotation:[f32;4]}
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct Rig{pub name:String,pub bones:Vec<Bone>,next_id:u64}
impl Default for Rig{fn default()->Self{Self{name:"Character Rig".into(),bones:Vec::new(),next_id:1}}}
impl Rig{
 pub fn add_bone(&mut self,name:impl Into<String>,parent:Option<u64>)->Result<u64,String>{
  if let Some(p)=parent{if !self.bones.iter().any(|b|b.id==p){return Err("parent bone does not exist".into())}}
  let id=self.next_id.max(1);self.next_id=id+1;
  let head=parent.and_then(|p|self.bones.iter().find(|b|b.id==p).map(|b|b.tail)).unwrap_or([0.0;3]);
  let mut tail=head;tail[1]+=0.5;
  self.bones.push(Bone{id,name:name.into(),parent,head,tail,rotation:[0.0,0.0,0.0,1.0]});Ok(id)
 }
 pub fn remove_bone(&mut self,id:u64)->bool{
  let before=self.bones.len();self.bones.retain(|b|b.id!=id);
  for b in &mut self.bones{if b.parent==Some(id){b.parent=None;}}
  before!=self.bones.len()
 }
 pub fn reparent(&mut self,id:u64,parent:Option<u64>)->Result<(),String>{
  if id==parent.unwrap_or(0){return Err("a bone cannot parent itself".into())}
  if !self.bones.iter().any(|b|b.id==id){return Err("bone does not exist".into())}
  if let Some(p)=parent{if !self.bones.iter().any(|b|b.id==p){return Err("parent does not exist".into())}}
  let mut cursor=parent;while let Some(p)=cursor{if p==id{return Err("parenting would create a cycle".into())}cursor=self.bones.iter().find(|b|b.id==p).and_then(|b|b.parent);}
  self.bones.iter_mut().find(|b|b.id==id).unwrap().parent=parent;Ok(())
 }
 pub fn validate(&self)->Result<(),String>{
  for b in &self.bones{if b.head.iter().chain(b.tail.iter()).chain(b.rotation.iter()).any(|x|!x.is_finite()){return Err(format!("bone {} has invalid transform",b.id))}if let Some(p)=b.parent{if !self.bones.iter().any(|x|x.id==p){return Err(format!("bone {} has missing parent",b.id))}}}
  for b in &self.bones{let mut p=b.parent;let mut steps=0;while let Some(id)=p{if id==b.id{return Err("rig hierarchy contains a cycle".into())}p=self.bones.iter().find(|x|x.id==id).and_then(|x|x.parent);steps+=1;if steps>self.bones.len(){return Err("rig hierarchy is cyclic".into())}}}Ok(())
 }
}
#[cfg(test)]mod tests{use super::*;#[test]fn builds_parented_skeleton(){let mut r=Rig::default();let root=r.add_bone("Root",None).unwrap();let arm=r.add_bone("Arm",Some(root)).unwrap();assert_eq!(r.bones[1].parent,Some(root));assert!(r.validate().is_ok());assert!(r.remove_bone(root));assert_eq!(r.bones[0].parent,None);assert!(r.validate().is_ok());assert_ne!(arm,root);}#[test]fn prevents_cycles(){let mut r=Rig::default();let a=r.add_bone("A",None).unwrap();let b=r.add_bone("B",Some(a)).unwrap();assert!(r.reparent(a,Some(b)).is_err());}}
