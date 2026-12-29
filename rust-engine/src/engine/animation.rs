use super::{mesh::Vec3,scene::Transform};
use serde::{Deserialize,Serialize};

#[derive(Clone,Copy,Debug,Serialize,Deserialize,PartialEq)]
#[serde(rename_all="snake_case")]
pub enum Easing{Linear,Sine,Quad,Cubic,Expo,Back,Bounce,Elastic,Hold}
impl Default for Easing{fn default()->Self{Self::Sine}}
#[derive(Clone,Copy,Debug,Serialize,Deserialize,PartialEq)]
#[serde(rename_all="snake_case")]
pub enum Direction{In,Out,InOut}
impl Default for Direction{fn default()->Self{Self::InOut}}
impl Easing{
 fn enter(self,t:f32)->f32{let x=t.clamp(0.0,1.0);match self{
  Self::Linear=>x,Self::Sine=>1.0-(x*std::f32::consts::FRAC_PI_2).cos(),Self::Quad=>x*x,Self::Cubic=>x*x*x,
  Self::Expo=>if x<=0.0{0.0}else{2.0_f32.powf(10.0*x-10.0)},
  Self::Back=>x*x*(2.70158*x-1.70158),
  Self::Bounce=>{let q=1.0-x;let n=7.5625;let d=2.75;1.0-if q<1.0/d{n*q*q}else if q<2.0/d{let z=q-1.5/d;n*z*z+0.75}else if q<2.5/d{let z=q-2.25/d;n*z*z+0.9375}else{let z=q-2.625/d;n*z*z+0.984375}},
  Self::Elastic=>if x<=0.0||x>=1.0{x}else{-2.0_f32.powf(10.0*x-10.0)*((x*10.0-10.75)*std::f32::consts::TAU/3.0).sin()},
  Self::Hold=>0.0
 }}
 pub fn sample(self,direction:Direction,t:f32)->f32{let x=t.clamp(0.0,1.0);if self==Self::Hold{return if x>=1.0{1.0}else{0.0}}match direction{Direction::In=>self.enter(x),Direction::Out=>1.0-self.enter(1.0-x),Direction::InOut=>if x<0.5{self.enter(x*2.0)*0.5}else{1.0-self.enter(2.0-x*2.0)*0.5}}}
}
type Q=[f32;4];
fn quat_from_euler(r:Vec3)->Q{let(sx,cx)=(r.x()*0.5).sin_cos();let(sy,cy)=(r.y()*0.5).sin_cos();let(sz,cz)=(r.z()*0.5).sin_cos();[sx*cy*cz-cx*sy*sz,cx*sy*cz+sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz]}
fn quat_dot(a:Q,b:Q)->f32{a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]}
fn quat_slerp(mut a:Q,mut b:Q,t:f32)->Q{let mut dot=quat_dot(a,b);if dot<0.0{b=b.map(|v|-v);dot=-dot}if dot>0.9995{let q=std::array::from_fn(|i|a[i]+(b[i]-a[i])*t);let n=quat_dot(q,q).sqrt().max(1e-8);return q.map(|v|v/n)}let theta=dot.clamp(-1.0,1.0).acos();let sin=theta.sin().max(1e-8);let x=((1.0-t)*theta).sin()/sin;let y=(t*theta).sin()/sin;std::array::from_fn(|i|a[i]*x+b[i]*y)}
fn euler_from_quat(q:Q)->Vec3{let[x,y,z,w]=(q[0],q[1],q[2],q[3]);let sinr=2.0*(w*x+y*z);let cosr=1.0-2.0*(x*x+y*y);let roll=sinr.atan2(cosr);let sinp=2.0*(w*y-z*x);let pitch=if sinp.abs()>=1.0{sinp.signum()*std::f32::consts::FRAC_PI_2}else{sinp.asin()};let siny=2.0*(w*z+x*y);let cosy=1.0-2.0*(y*y+z*z);let yaw=siny.atan2(cosy);Vec3::new(roll,pitch,yaw)}
fn one()->Vec3{Vec3::new(1.0,1.0,1.0)}
fn fps()->u32{60}
fn duration()->u32{120}
#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct Keyframe{pub frame:f32,#[serde(default)]pub position:Vec3,#[serde(default)]pub rotation:Vec3,#[serde(default="one")]pub scale:Vec3,#[serde(default)]pub easing:Easing,#[serde(default)]pub direction:Direction}
#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct Track{pub object_id:u64,#[serde(default)]pub keys:Vec<Keyframe>}
#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct AnimationClip{pub name:String,#[serde(default="fps")]pub fps:u32,#[serde(default="duration")]pub duration_frames:u32,#[serde(default)]pub looped:bool,#[serde(default)]pub tracks:Vec<Track>}
impl Track{
 pub fn insert(&mut self,key:Keyframe){if let Some(i)=self.keys.iter().position(|k|(k.frame-key.frame).abs()<1e-4){self.keys[i]=key}else{self.keys.push(key)}self.keys.sort_by(|a,b|a.frame.total_cmp(&b.frame))}
 pub fn sample(&self,frame:f32)->Option<Transform>{if self.keys.is_empty(){return None}if frame<=self.keys[0].frame{return Some(as_transform(&self.keys[0]))}if frame>=self.keys[self.keys.len()-1].frame{return Some(as_transform(self.keys.last()?))}
  let i=self.keys.partition_point(|k|k.frame<=frame);let(a,b)=(&self.keys[i-1],&self.keys[i]);let span=(b.frame-a.frame).max(1e-6);let t=a.easing.sample(a.direction,(frame-a.frame)/span);
  Some(Transform{position:a.position.lerp(b.position,t),rotation:euler_from_quat(quat_slerp(quat_from_euler(a.rotation),quat_from_euler(b.rotation),t)),scale:a.scale.lerp(b.scale,t)})}
}
fn as_transform(k:&Keyframe)->Transform{Transform{position:k.position,rotation:k.rotation,scale:k.scale}}
impl AnimationClip{
 pub fn sample(&self,frame:f32)->Vec<(u64,Transform)>{let mut f=frame.max(0.0);if self.looped&&self.duration_frames>0{f=f.rem_euclid(self.duration_frames as f32)}else{f=f.min(self.duration_frames as f32)}self.tracks.iter().filter_map(|t|t.sample(f).map(|p|(t.object_id,p))).collect()}
 pub fn validate(&self)->Vec<String>{let mut e=Vec::new();if self.fps==0||self.fps>240{e.push("Frame rate must be between 1 and 240".into())}if self.duration_frames==0||self.duration_frames>216_000{e.push("Animation duration is out of range".into())}for t in &self.tracks{if t.keys.windows(2).any(|w|w[0].frame>=w[1].frame){e.push(format!("Track {} has unordered or duplicate keys",t.object_id))}if t.keys.iter().any(|k|!k.frame.is_finite()||!k.position.finite()||!k.rotation.finite()||!k.scale.finite()){e.push(format!("Track {} has non-finite key data",t.object_id))}}e}
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn inserts_and_sorts_keys(){let mut t=Track{object_id:1,keys:vec![]};t.insert(key(20.));t.insert(key(0.));assert_eq!(t.keys[0].frame,0.);assert_eq!(t.keys.len(),2)}
 #[test]fn interpolates_position_rotation_and_scale(){let mut a=key(0.);a.easing=Easing::Linear;let mut b=key(10.);b.easing=Easing::Linear;let t=Track{object_id:1,keys:vec![a,b]};let p=t.sample(5.).unwrap();assert!((p.position.x()-5.).abs()<1e-5);assert!((p.scale.x()-1.5).abs()<1e-5)}
 #[test]fn rotation_uses_shortest_quaternion_arc(){let mut a=key(0.);a.easing=Easing::Linear;a.rotation=Vec3::new(0.,0.,170_f32.to_radians());let mut b=key(10.);b.easing=Easing::Linear;b.rotation=Vec3::new(0.,0.,(-170_f32).to_radians());let t=Track{object_id:1,keys:vec![a,b]};let p=t.sample(5.).unwrap();assert!(p.rotation.z().abs()>3.0,"midpoint should cross the ±π seam, got {}",p.rotation.z())}
 #[test]fn every_easing_direction_reaches_both_endpoints(){for easing in [Easing::Linear,Easing::Sine,Easing::Quad,Easing::Cubic,Easing::Expo,Easing::Back,Easing::Bounce,Easing::Elastic,Easing::Hold]{for direction in [Direction::In,Direction::Out,Direction::InOut]{assert!(easing.sample(direction,0.0).abs()<1e-4,"{easing:?} {direction:?} start");assert!((easing.sample(direction,1.0)-1.0).abs()<1e-4,"{easing:?} {direction:?} end")}}}
 #[test]fn hold_easing_stays_at_start_until_end(){assert_eq!(Easing::Hold.sample(Direction::InOut,0.8),0.0);assert_eq!(Easing::Hold.sample(Direction::InOut,1.0),1.0)}
 fn key(x:f32)->Keyframe{Keyframe{frame:x,position:Vec3::new(x,0.,0.),rotation:Vec3::ZERO,scale:Vec3::new(1.+x*0.1,1.,1.),easing:Easing::Linear,direction:Direction::InOut}}
}