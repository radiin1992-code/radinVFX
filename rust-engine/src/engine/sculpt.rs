use super::mesh::{Mesh,Vec3};
#[derive(Clone,Copy,Debug)]pub enum Brush{Draw,Clay,Inflate,Crease,Smooth,Flatten,Pinch,Grab,Displace,Twist,Mask}
fn falloff(distance:f32,radius:f32)->f32{let t=(1.0-distance/radius.max(1e-6)).clamp(0.0,1.0);t*t*(3.0-2.0*t)}
pub fn dab(mesh:&mut Mesh,mask:&mut Vec<f32>,brush:Brush,center:Vec3,radius:f32,strength:f32,grab_delta:Vec3){
 if radius<=1e-6||!radius.is_finite(){return}if mask.len()!=mesh.vertices.len(){mask.resize(mesh.vertices.len(),0.0)}
 let normals=mesh.vertex_normals();let neighbors=mesh.neighbors();let original=mesh.vertices.clone();let amount=strength.clamp(-1.0,1.0);
 for i in 0..mesh.vertices.len(){let p=original[i];let d=p.distance(center);if d>=radius{continue}let w=falloff(d,radius)*amount*(1.0-mask[i].clamp(0.0,1.0));if w.abs()<1e-7{continue}
  match brush{
   Brush::Draw=>mesh.vertices[i]=p+normals[i]*w*radius*0.18,
   Brush::Clay=>mesh.vertices[i]=p+normals[i]*w*radius*0.12,
   Brush::Inflate=>mesh.vertices[i]=p+normals[i]*w*radius*0.2,
   Brush::Displace=>mesh.vertices[i]=p+normals[i]*w*radius*0.15,
   Brush::Twist=>{let local=p-center;let angle=w*std::f32::consts::PI;let(sn,cs)=angle.sin_cos();mesh.vertices[i]=center+Vec3::new(local.x()*cs-local.y()*sn,local.x()*sn+local.y()*cs,local.z())},
   Brush::Crease=>mesh.vertices[i]=p-normals[i]*w*radius*0.15,
   Brush::Smooth=>{let adj=&neighbors[i];if !adj.is_empty(){let avg=adj.iter().fold(Vec3::ZERO,|a,j|a+original[*j as usize])/(adj.len()as f32);mesh.vertices[i]=p.lerp(avg,w.abs().min(1.0))}},
   Brush::Flatten=>{let n=normals[i];mesh.vertices[i]=p-n*n.dot(p-center)*w.abs()},
   Brush::Pinch=>mesh.vertices[i]=p.lerp(center,w.abs()*0.35),
   Brush::Grab=>mesh.vertices[i]=p+grab_delta*w,
   Brush::Mask=>mask[i]=(mask[i]+w.abs()).clamp(0.0,1.0),
  }
 }
}
#[cfg(test)]mod tests{use super::*;#[test]fn draw_brush_moves_only_nearby_vertices(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(1.,0.,0.),Vec3::new(0.,1.,0.),Vec3::new(9.,0.,0.)];m.add_face(vec![0,1,2]);let before=m.vertices[0];dab(&mut m,&mut vec![],Brush::Draw,Vec3::ZERO,2.,0.5,Vec3::ZERO);assert_ne!(m.vertices[0],before);assert_eq!(m.vertices[3],Vec3::new(9.,0.,0.))}#[test]fn mask_brush_builds_vertex_mask(){let mut m=Mesh::default();m.vertices=vec![Vec3::ZERO];let mut mask=vec![0.];dab(&mut m,&mut mask,Brush::Mask,Vec3::ZERO,1.,0.5,Vec3::ZERO);assert!(mask[0]>0.4)}}
