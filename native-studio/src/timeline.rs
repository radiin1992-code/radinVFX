use serde::{Deserialize,Serialize};
use crate::scene::Scene;

#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct TransformKey { pub time:f32, pub position:[f32;3], pub rotation:[f32;4], pub scale:[f32;3] }
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct ObjectTrack { pub object_id:u64, pub keys:Vec<TransformKey> }
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct TimelineEvent { pub time:f32, pub name:String, pub action:String }
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct Timeline { pub duration:f32, pub fps:u32, pub looping:bool, pub tracks:Vec<ObjectTrack>, pub events:Vec<TimelineEvent> }
impl Default for Timeline { fn default()->Self{Self{duration:5.0,fps:30,looping:false,tracks:Vec::new(),events:Vec::new()}} }
impl Timeline {
 pub fn add_key(&mut self,scene:&Scene,id:u64,time:f32)->Result<(),String>{
  if !time.is_finite()||time<0.0||time>3600.0{return Err("key time must be between 0 and 3600 seconds".into())}
  let item=scene.items.iter().find(|x|x.id==id).ok_or("selected object does not exist")?;
  let track=if let Some(i)=self.tracks.iter_mut().find(|t|t.object_id==id){i}else{self.tracks.push(ObjectTrack{object_id:id,keys:Vec::new()});self.tracks.last_mut().unwrap()};
  track.keys.retain(|k|(k.time-time).abs()>0.0001);
  track.keys.push(TransformKey{time,position:item.position,rotation:item.rotation,scale:item.scale});
  track.keys.sort_by(|a,b|a.time.total_cmp(&b.time));self.duration=self.duration.max(time);Ok(())
 }
 pub fn apply(&self,scene:&mut Scene,time:f32){
  let t=if self.looping&&self.duration>0.0{time.rem_euclid(self.duration)}else{time.clamp(0.0,self.duration)};
  for track in &self.tracks{
   if track.keys.is_empty(){continue}
   let pair=track.keys.windows(2).find(|w|t>=w[0].time&&t<=w[1].time);
   let (a,b)=if let Some(w)=pair{(&w[0],&w[1])}else if t<track.keys[0].time{(&track.keys[0],&track.keys[0])}else{let k=track.keys.last().unwrap();(k,k)};
   let span=(b.time-a.time).max(1.0e-6);let u=if a.time==b.time{0.0}else{((t-a.time)/span).clamp(0.0,1.0)};
   if let Some(item)=scene.get_mut(track.object_id){
    for i in 0..3{item.position[i]=a.position[i]+(b.position[i]-a.position[i])*u;item.scale[i]=a.scale[i]+(b.scale[i]-a.scale[i])*u;}
    let mut dot=0.0;for i in 0..4{dot+=a.rotation[i]*b.rotation[i];}
    let sign=if dot<0.0{-1.0}else{1.0};let mut q=[0.0;4];let mut len=0.0;
    for i in 0..4{q[i]=a.rotation[i]+(b.rotation[i]*sign-a.rotation[i])*u;len+=q[i]*q[i];}
    let inv=len.sqrt().max(1.0e-8).recip();for i in 0..4{item.rotation[i]=q[i]*inv;}
   }
  }
 }
 pub fn remove_key(&mut self,id:u64,index:usize)->Result<(),String>{
  let track=self.tracks.iter_mut().find(|t|t.object_id==id).ok_or("track not found")?;
  if index>=track.keys.len(){return Err("key index out of range".into())}
  track.keys.remove(index);if track.keys.is_empty(){self.tracks.retain(|t|t.object_id!=id);}Ok(())
 }
}
#[cfg(test)]mod tests{
 use super::*;use crate::scene::Scene;
 #[test]fn keys_interpolate_transforms(){let mut s=Scene::default();let id=s.create_primitive("Cube","Cube",12);let mut t=Timeline::default();t.add_key(&s,id,0.0).unwrap();s.get_mut(id).unwrap().position=[10.0,2.0,0.0];t.add_key(&s,id,2.0).unwrap();s.get_mut(id).unwrap().position=[99.0;3];t.apply(&mut s,1.0);assert_eq!(s.get(id).unwrap().position,[5.0,1.0,0.0]);}
 #[test]fn replacing_key_does_not_duplicate(){let mut s=Scene::default();let id=s.create("Part","Part");let mut t=Timeline::default();t.add_key(&s,id,1.0).unwrap();s.get_mut(id).unwrap().position[0]=4.0;t.add_key(&s,id,1.0).unwrap();assert_eq!(t.tracks[0].keys.len(),1);assert_eq!(t.tracks[0].keys[0].position[0],4.0);}
}