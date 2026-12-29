use super::mesh::{Mesh,Vec3};
use serde::{Deserialize,Serialize};
#[derive(Clone,Debug,Serialize,Deserialize)]pub struct Bone{pub id:u16,pub name:String,#[serde(default)]pub parent:Option<u16>,pub head:Vec3,pub tail:Vec3,#[serde(default="radius")]pub radius:f32}
fn radius()->f32{0.25}
#[derive(Clone,Copy,Debug,Default,Serialize,Deserialize)]pub struct Influence{pub bone:u16,pub weight:f32}
#[derive(Clone,Debug,Serialize,Deserialize)]pub struct SkinWeights{pub vertices:Vec<[Influence;4]>}
#[derive(Clone,Copy,Debug,Default,Serialize,Deserialize)]pub struct BonePose{pub translation:Vec3,pub rotation:Vec3}
fn point_segment(p:Vec3,b:&Bone)->f32{let d=b.tail-b.head;let t=((p-b.head).dot(d)/d.dot(d).max(1e-10)).clamp(0.0,1.0);p.distance(b.head+d*t)}
pub fn auto_weights(mesh:&Mesh,bones:&[Bone])->Result<SkinWeights,String>{
 if bones.is_empty(){return Err("Rig needs at least one bone".into())}
 let mut all=Vec::with_capacity(mesh.vertices.len());for p in &mesh.vertices{let mut candidates:Vec<(f32,u16)>=bones.iter().map(|b|((point_segment(*p,b)/b.radius.max(0.001)).max(0.0001),b.id)).collect();candidates.sort_by(|a,b|a.0.total_cmp(&b.0));let chosen=&candidates[..candidates.len().min(4)];let sum=chosen.iter().map(|x|1.0/(x.0*x.0)).sum::<f32>().max(1e-8);let mut weights=[Influence::default();4];for(i,(d,id))in chosen.iter().enumerate(){weights[i]=Influence{bone:*id,weight:(1.0/(d*d))/sum}}all.push(weights)}Ok(SkinWeights{vertices:all})
}
pub fn skin(mesh:&Mesh,bones:&[Bone],weights:&SkinWeights,poses:&[BonePose])->Result<Mesh,String>{
 if weights.vertices.len()!=mesh.vertices.len(){return Err("Skin weights do not match mesh vertex count".into())}
 let by_id:std::collections::HashMap<u16,usize>=bones.iter().enumerate().map(|(i,b)|(b.id,i)).collect();let mut out=mesh.clone();
 for(i,p)in mesh.vertices.iter().enumerate(){let mut result=Vec3::ZERO;let mut total=0.0;for influence in &weights.vertices[i]{if influence.weight<=0.0{continue}let Some(&bi)=by_id.get(&influence.bone)else{continue};let bone=&bones[bi];let pose=poses.get(bi).copied().unwrap_or_default();let local=*p-bone.head;let rotated=super::scene::rotate(local,pose.rotation);result=result+(bone.head+rotated+pose.translation)*influence.weight;total+=influence.weight}if total>1e-6{out.vertices[i]=result/total}}
 Ok(out)
}
#[cfg(test)]mod tests{use super::*;#[test]fn automatic_weights_are_normalized(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(0.,1.,0.)];let b=vec![Bone{id:0,name:"Root".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:0.5},Bone{id:1,name:"Tip".into(),parent:Some(0),head:Vec3::new(0.,1.,0.),tail:Vec3::new(0.,2.,0.),radius:0.5}];let w=auto_weights(&m,&b).unwrap();for v in w.vertices{assert!((v.iter().map(|x|x.weight).sum::<f32>()-1.0).abs()<1e-5)}}#[test]fn skin_applies_bone_translation(){let mut m=Mesh::default();m.vertices=vec![Vec3::ZERO];let b=vec![Bone{id:0,name:"Root".into(),parent:None,head:Vec3::ZERO,tail:Vec3::new(0.,1.,0.),radius:1.}];let w=auto_weights(&m,&b).unwrap();let out=skin(&m,&b,&w,&[BonePose{translation:Vec3::new(2.,0.,0.),rotation:Vec3::ZERO}]).unwrap();assert!((out.vertices[0].x()-2.).abs()<1e-5)}}
