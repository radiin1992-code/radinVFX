use super::mesh::{Mesh,Vec3};
use serde::{Deserialize,Serialize};
use std::collections::HashSet;
#[derive(Clone,Debug,Serialize,Deserialize)]pub struct Bone{pub id:u16,pub name:String,#[serde(default)]pub parent:Option<u16>,pub head:Vec3,pub tail:Vec3,#[serde(default="radius")]pub radius:f32}
fn radius()->f32{0.25}
#[derive(Clone,Copy,Debug,Default,Serialize,Deserialize)]pub struct Influence{pub bone:u16,pub weight:f32}
#[derive(Clone,Debug,Serialize,Deserialize)]pub struct SkinWeights{pub vertices:Vec<[Influence;4]>}
#[derive(Clone,Copy,Debug,Default,Serialize,Deserialize)]pub struct BonePose{pub translation:Vec3,pub rotation:Vec3}
fn validate_bones(bones:&[Bone])->Result<(),String>{
 if bones.is_empty(){return Err("Rig needs at least one bone".into())}
 if bones.len()>256{return Err("Rig exceeds the 256-bone safety limit".into())}
 let mut ids=HashSet::new();
 for bone in bones{if !ids.insert(bone.id){return Err(format!("Duplicate bone id: {}",bone.id))}if !bone.head.finite()||!bone.tail.finite()||!bone.radius.is_finite()||bone.radius<=0.0{return Err(format!("Bone {} has invalid geometry or radius",bone.name))}}
 for bone in bones{if let Some(parent)=bone.parent{if parent==bone.id||!ids.contains(&parent){return Err(format!("Bone {} has an invalid parent reference",bone.name))}let mut seen=HashSet::new();let mut current=Some(bone.id);while let Some(id)=current{if !seen.insert(id){return Err("Rig hierarchy contains a parent cycle".into())}current=bones.iter().find(|b|b.id==id).and_then(|b|b.parent)}}}
 Ok(())
}
pub const ACTS:&[&str]=&["Walk","Run","Trot","Idle","Jump","Fly","Swim","Attack","Wave","Roar"];
pub fn action_clip(bones:&[Bone],kind:&str,fps:u32,duration_frames:u32,amount:f32)->Result<super::animation::AnimationClip,String>{
 validate_bones(bones)?;
 if !ACTS.iter().any(|name|name.eq_ignore_ascii_case(kind)){return Err(format!("Unknown rig action: {kind}"))}
 let fps=fps.clamp(1,120);let duration_frames=duration_frames.clamp(2,7200);let strength=if amount.is_finite(){amount.clamp(0.0,4.0)}else{1.0};let name=kind.to_ascii_lowercase();let looped=!matches!(name.as_str(),"jump"|"attack"|"roar");
 let mut tracks=Vec::new();for bone in bones{let n=bone.name.to_ascii_lowercase();let leg=n.contains("leg")||n.contains("foot")||n.contains("thigh")||n.contains("hip")||n.contains("knee")||n.contains("ankle");let arm=n.contains("arm")||n.contains("hand")||n.contains("shoulder")||n.contains("elbow")||n.contains("wrist");let tail=n.contains("tail");let wing=n.contains("wing");let head=n.contains("head")||n.contains("jaw")||n.contains("neck");let body=n.contains("body")||n.contains("spine")||n.contains("root")||n.contains("torso");
  let mut amplitude=0.0;let axis=if tail||wing{2}else{0};match name.as_str(){
   "walk"=>{if leg{amplitude=0.55}else if arm{amplitude=0.25}else if body{amplitude=0.035}},
   "run"=>{if leg{amplitude=1.0}else if arm{amplitude=0.65}else if body{amplitude=0.08}},
   "trot"=>{if leg{amplitude=0.78}else if arm{amplitude=0.18}else if body{amplitude=0.05}},
   "idle"=>{if tail{amplitude=0.08}else if head{amplitude=0.025}else if body{amplitude=0.018}},
   "jump"=>{if leg{amplitude=0.7}else if arm{amplitude=0.45}else if body{amplitude=0.12}},
   "fly"=>{if wing{amplitude=1.15}else if arm{amplitude=0.85}else if tail{amplitude=0.22}else if body{amplitude=0.08}},
   "swim"=>{if leg||arm{amplitude=0.5}else if tail{amplitude=0.35}else if body{amplitude=0.06}},
   "attack"=>{if arm||leg{amplitude=1.3}else if tail{amplitude=0.9}else if head{amplitude=0.55}},
   "wave"=>{if arm{amplitude=1.0}else if body{amplitude=0.04}},
   "roar"=>{if head{amplitude=0.65}else if body{amplitude=0.12}else if tail{amplitude=0.2}},
   _=>{}
  }amplitude*=strength;if amplitude<=1e-5{continue}
  let phase=if n.contains("left")||n.contains("_l"){0.0}else if n.contains("right")||n.contains("_r"){std::f32::consts::PI}else{0.0};
  let mut keys=Vec::new();for (step,t) in [0.0f32,0.25,0.5,0.75,1.0].into_iter().enumerate(){let wave=match name.as_str(){"jump"=>if t<0.5{(t*2.0*std::f32::consts::PI).sin()}else{(1.0-t)*2.0},"attack"=>if t<0.25{(t/0.25*std::f32::consts::FRAC_PI_2).sin()}else if t<0.5{(1.0-(t-0.25)/0.25)*0.35}else{0.0},"wave"=>((t*std::f32::consts::TAU*2.0)+phase).sin(),"roar"=>if t<0.25{t/0.25}else if t<0.65{1.0}else{(1.0-t)/0.35},_=>((t*std::f32::consts::TAU)+phase).sin()};
   let value=wave*amplitude;let rotation=match axis{2=>Vec3::new(0.0,0.0,value),_=>Vec3::new(value,0.0,0.0)};let position=if body&&name=="jump"{Vec3::new(0.0,(t*std::f32::consts::PI).sin()*amplitude*0.2,0.0)}else{Vec3::ZERO};
   keys.push(super::animation::Keyframe{frame:t*duration_frames as f32,position,rotation,scale:Vec3::new(1.0,1.0,1.0),easing:super::animation::Easing::Sine,direction:super::animation::Direction::InOut});
   let _=step;
  }
  tracks.push(super::animation::Track{object_id:bone.id as u64,keys});
 }
 if tracks.is_empty(){return Err("No bone names matched the requested action; use names containing leg, arm, tail, wing, head, body or spine".into())}
 Ok(super::animation::AnimationClip{name:format!("{} · Generated",kind),fps,duration_frames,looped,tracks})
}
fn point_segment(p:Vec3,b:&Bone)->f32{let d=b.tail-b.head;let t=((p-b.head).dot(d)/d.dot(d).max(1e-10)).clamp(0.0,1.0);p.distance(b.head+d*t)}
pub fn auto_weights(mesh:&Mesh,bones:&[Bone])->Result<SkinWeights,String>{
 validate_bones(bones)?;
 let mut all=Vec::with_capacity(mesh.vertices.len());for p in &mesh.vertices{let mut candidates:Vec<(f32,u16)>=bones.iter().map(|b|((point_segment(*p,b)/b.radius.max(0.001)).max(0.0001),b.id)).collect();candidates.sort_by(|a,b|a.0.total_cmp(&b.0));let chosen=&candidates[..candidates.len().min(4)];let sum=chosen.iter().map(|x|1.0/(x.0*x.0)).sum::<f32>().max(1e-8);let mut weights=[Influence::default();4];for(i,(d,id))in chosen.iter().enumerate(){weights[i]=Influence{bone:*id,weight:(1.0/(d*d))/sum}}all.push(weights)}Ok(SkinWeights{vertices:all})
}
#[derive(Clone,Copy)]struct BoneAffine{basis:[Vec3;3],translation:Vec3}
impl BoneAffine{
 fn vector(self,p:Vec3)->Vec3{self.basis[0]*p.x()+self.basis[1]*p.y()+self.basis[2]*p.z()}
 fn point(self,p:Vec3)->Vec3{self.vector(p)+self.translation}
 fn compose(self,local:Self)->Self{Self{basis:local.basis.map(|axis|self.vector(axis)),translation:self.point(local.translation)}}
}
fn bone_affine(index:usize,bones:&[Bone],poses:&[BonePose],by_id:&std::collections::HashMap<u16,usize>,cache:&mut[Option<BoneAffine>],visiting:&mut HashSet<usize>)->Result<BoneAffine,String>{
 if let Some(value)=cache[index]{return Ok(value)}if !visiting.insert(index){return Err("Rig hierarchy contains a parent cycle".into())}
 let bone=&bones[index];let pose=poses.get(index).copied().unwrap_or_default();let basis=[super::scene::rotate(Vec3::new(1.0,0.0,0.0),pose.rotation),super::scene::rotate(Vec3::new(0.0,1.0,0.0),pose.rotation),super::scene::rotate(Vec3::new(0.0,0.0,1.0),pose.rotation)];
 let rotate=|p:Vec3|basis[0]*p.x()+basis[1]*p.y()+basis[2]*p.z();let local=BoneAffine{basis,translation:bone.head+pose.translation-rotate(bone.head)};
 let global=if let Some(parent)=bone.parent{let parent_index=*by_id.get(&parent).ok_or("Rig parent bone was not found")?;bone_affine(parent_index,bones,poses,by_id,cache,visiting)?.compose(local)}else{local};
 visiting.remove(&index);cache[index]=Some(global);Ok(global)
}
pub fn skin(mesh:&Mesh,bones:&[Bone],weights:&SkinWeights,poses:&[BonePose])->Result<Mesh,String>{
 validate_bones(bones)?;if poses.len()>256{return Err("Rig pose exceeds the 256-bone safety limit".into())}if poses.iter().any(|p|!p.translation.finite()||!p.rotation.finite()){return Err("Rig pose contains non-finite transforms".into())}
 if weights.vertices.len()!=mesh.vertices.len(){return Err("Skin weights do not match mesh vertex count".into())}
 let by_id:std::collections::HashMap<u16,usize>=bones.iter().enumerate().map(|(i,b)|(b.id,i)).collect();for vertex in &weights.vertices{for influence in vertex{if !influence.weight.is_finite()||influence.weight<0.0{return Err("Skin weights must be finite and non-negative".into())}if influence.weight>0.0&&!by_id.contains_key(&influence.bone){return Err(format!("Skin weight references missing bone {}",influence.bone))}}}let mut cache=vec![None;bones.len()];let mut transforms=Vec::with_capacity(bones.len());for i in 0..bones.len(){transforms.push(bone_affine(i,bones,poses,&by_id,&mut cache,&mut HashSet::new())?)}let mut out=mesh.clone();
 for(i,p)in mesh.vertices.iter().enumerate(){let mut result=Vec3::ZERO;let mut total=0.0;for influence in &weights.vertices[i]{if influence.weight<=0.0{continue}let Some(&bi)=by_id.get(&influence.bone)else{continue};result=result+transforms[bi].point(*p)*influence.weight;total+=influence.weight}if total>1e-6{out.vertices[i]=result/total}}
 Ok(out)
}
#[cfg(test)]mod action_tests{use super::*;#[test]fn generates_walk_and_fly_clips_for_named_bones(){let bones=vec![Bone{id:1,name:"LeftLeg".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.2},Bone{id:2,name:"RightWing".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.2}];let walk=action_clip(&bones,"Walk",30,60,1.).unwrap();assert_eq!(walk.tracks.len(),1);assert_eq!(walk.tracks[0].object_id,1);let fly=action_clip(&bones,"Fly",30,60,1.).unwrap();assert_eq!(fly.tracks.len(),1);assert_eq!(fly.tracks[0].object_id,2)}#[test]fn rejects_unknown_actions(){assert!(action_clip(&[Bone{id:1,name:"Tail".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.2}],"Teleport",30,60,1.).is_err())}}
#[cfg(test)]mod tests{use super::*;#[test]fn automatic_weights_are_normalized(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(0.,1.,0.)];let b=vec![Bone{id:0,name:"Root".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.5},Bone{id:1,name:"Tip".into(),parent:Some(0),head:Vec3::new(0.,1.,0.),tail:Vec3::new(0.,2.,0.),radius:0.5}];let w=auto_weights(&m,&b).unwrap();for v in w.vertices{assert!((v.iter().map(|x|x.weight).sum::<f32>()-1.0).abs()<1e-5)}}#[test]fn skin_applies_bone_translation(){let mut m=Mesh::default();m.vertices=vec![Vec3::ZERO];let b=vec![Bone{id:0,name:"Root".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:1.}];let w=auto_weights(&m,&b).unwrap();let out=skin(&m,&b,&w,&[BonePose{translation:Vec3::new(2.,0.,0.),rotation:Vec3::ZERO}]).unwrap();assert!((out.vertices[0].x()-2.).abs()<1e-5)}}

#[cfg(test)]mod validation_tests{use super::*;fn bone(id:u16,parent:Option<u16>)->Bone{Bone{id,name:format!("Bone{id}"),parent,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.25}}
 #[test]fn rejects_duplicate_bone_ids(){assert!(validate_bones(&[bone(1,None),bone(1,None)]).is_err())}
 #[test]fn rejects_cyclic_bone_hierarchies(){assert!(validate_bones(&[bone(1,Some(2)),bone(2,Some(1))]).is_err())}
 #[test]fn accepts_a_valid_parent_chain(){assert!(validate_bones(&[bone(1,None),bone(2,Some(1)),bone(3,Some(2))]).is_ok())}
 #[test]fn parent_pose_moves_child_bone_vertices(){let mesh=Mesh{vertices:vec![Vec3::new(0.0,2.0,0.0)],..Mesh::default()};let bones=vec![bone(1,None),Bone{id:2,name:"Child".into(),parent:Some(1),head:Vec3::new(0.0,1.0,0.0),tail:Vec3::new(0.0,2.0,0.0),radius:0.25}];let weights=SkinWeights{vertices:vec![[Influence{bone:2,weight:1.0},Influence::default(),Influence::default(),Influence::default()]]};let poses=vec![BonePose{translation:Vec3::ZERO,rotation:Vec3::new(0.0,0.0,std::f32::consts::FRAC_PI_2)}];let out=skin(&mesh,&bones,&weights,&poses).unwrap();assert!((out.vertices[0].x()+2.0).abs()<1e-4);assert!(out.vertices[0].y().abs()<1e-4)}
 #[test]fn rejects_skin_weights_for_missing_bones(){let mesh=Mesh{vertices:vec![Vec3::ZERO],..Mesh::default()};let bones=vec![bone(1,None)];let weights=SkinWeights{vertices:vec![[Influence{bone:9,weight:1.0},Influence::default(),Influence::default(),Influence::default()]]};assert!(skin(&mesh,&bones,&weights,&[]).is_err())}
}
