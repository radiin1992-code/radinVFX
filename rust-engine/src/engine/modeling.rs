use super::mesh::{Face, Mesh, Vec3};
use std::collections::{HashMap, HashSet};

pub fn extrude_faces(mesh:&Mesh,face_ids:&[usize],distance:f32)->Result<Mesh,String>{
 let selected:HashSet<usize>=face_ids.iter().copied().filter(|i|*i<mesh.faces.len()).collect();
 if selected.is_empty(){return Err("Select at least one valid face to extrude".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 let edge_faces=mesh.edges();let mut top=HashMap::<u32,u32>::new();let mut selected_faces=Vec::new();
 for(i,f)in mesh.faces.iter().enumerate(){if selected.contains(&i){let normal=mesh.face_normal(f);let mut nf=f.clone();for id in &mut nf.vertices{let new=*top.entry(*id).or_insert_with(||{let p=mesh.vertices[*id as usize]+normal*distance;out.add_vertex(p)});*id=new}selected_faces.push(nf)}else{out.faces.push(f.clone())}}
 for(i,f)in mesh.faces.iter().enumerate(){if !selected.contains(&i){continue}for(a,b)in f.edges(){let key=if a<b{[a,b]}else{[b,a]};let adjacent=edge_faces.get(&key).map(Vec::as_slice).unwrap_or(&[]);let selected_count=adjacent.iter().filter(|fi|selected.contains(*fi)).count();if selected_count==1{let(na,nb)=(top[&a],top[&b]);let mut side=Face::new(vec![a,b,nb,na]);side.material=f.material;side.smooth=f.smooth;let ua=f.uvs.iter().position(|_|true).map(|_|[0.0,0.0]).unwrap_or([0.0,0.0]);side.uvs=vec![ua,ua,ua,ua];out.faces.push(side)}}}
 out.faces.extend(selected_faces);out.compact();let report=out.report();if !report.valid{return Err("Extrude produced invalid mesh topology".into())}Ok(out)
}

pub fn inset_face(mesh:&Mesh,face_index:usize,amount:f32)->Result<Mesh,String>{
 let f=mesh.faces.get(face_index).ok_or("Face index is out of range")?;if f.vertices.len()<3{return Err("Cannot inset a face with fewer than three vertices".into())}
 let t=amount.clamp(0.01,0.95);let center=mesh.face_center(f);let mut out=mesh.clone();let mut inner=Vec::with_capacity(f.vertices.len());
 for id in &f.vertices{let p=mesh.vertices[*id as usize].lerp(center,t);inner.push(out.add_vertex(p))}
 let mut replacement=Vec::new();for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let mut side=Face::new(vec![f.vertices[i],f.vertices[j],inner[j],inner[i]]);side.material=f.material;side.smooth=f.smooth;replacement.push(side)}
 let mut inside=Face::new(inner);inside.material=f.material;inside.smooth=f.smooth;replacement.push(inside);
 out.faces.splice(face_index..=face_index,replacement);out.compact();Ok(out)
}

pub fn subdivide(mesh:&Mesh)->Result<Mesh,String>{
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 let mut mid=HashMap::<[u32;2],u32>::new();
 for f in &mesh.faces{
  if f.vertices.len()<3{continue}
  let center=mesh.face_center(f);let ci=out.add_vertex(center);
  let mut mids=Vec::with_capacity(f.vertices.len());
  for(a,b)in f.edges(){let key=if a<b{[a,b]}else{[b,a]};let id=*mid.entry(key).or_insert_with(||out.add_vertex(mesh.vertices[a as usize].lerp(mesh.vertices[b as usize],0.5)));mids.push(id)}
  for i in 0..f.vertices.len(){let j=(i+f.vertices.len()-1)%f.vertices.len();let mut q=Face::new(vec![f.vertices[i],mids[i],ci,mids[j]]);q.material=f.material;q.smooth=f.smooth;out.faces.push(q)}
 }
 out.compact();let r=out.report();if !r.valid{return Err("Subdivision produced invalid mesh topology".into())}Ok(out)
}

pub fn delete_faces(mesh:&Mesh,face_ids:&[usize])->Mesh{
 let ids:HashSet<usize>=face_ids.iter().copied().collect();let mut out=mesh.clone();out.faces=out.faces.into_iter().enumerate().filter_map(|(i,f)|(!ids.contains(&i)).then_some(f)).collect();out.compact();out
}
pub fn flip_normals(mesh:&Mesh,face_ids:Option<&[usize]>)->Mesh{
 let mut out=mesh.clone();for(i,f)in out.faces.iter_mut().enumerate(){if face_ids.is_none_or(|ids|ids.contains(&i)){f.vertices.reverse();f.uvs.reverse()}}out
}
pub fn merge_vertices(mesh:&Mesh,ids:&[u32])->Result<Mesh,String>{
 let unique:HashSet<u32>=ids.iter().copied().collect();if unique.len()<2{return Err("Select at least two vertices".into())}
 if unique.iter().any(|i|*i as usize>=mesh.vertices.len()){return Err("Vertex index is out of range".into())}
 let center=unique.iter().fold(Vec3::ZERO,|a,i|a+mesh.vertices[*i as usize])/(unique.len() as f32);let keep=*unique.iter().min().unwrap();
 let mut out=mesh.clone();out.vertices[keep as usize]=center;
 for f in &mut out.faces{for i in &mut f.vertices{if unique.contains(i){*i=keep}}}
 out.faces.retain(|f|{let s:HashSet<u32>=f.vertices.iter().copied().collect();s.len()==f.vertices.len()&&f.vertices.len()>=3});out.compact();Ok(out)
}
pub fn transform_selected(mesh:&Mesh,ids:&[u32],translation:Vec3,pivot:Vec3,scale:Vec3)->Result<Mesh,String>{
 let mut out=mesh.clone();let selected:HashSet<u32>=ids.iter().copied().collect();if selected.iter().any(|i|*i as usize>=out.vertices.len()){return Err("Vertex selection is out of range".into())}
 for i in selected{let p=out.vertices[i as usize]-pivot;out.vertices[i as usize]=pivot+p.component_mul(scale)+translation}Ok(out)
}
#[cfg(test)]mod tests{
 use super::*;
 fn cube()->Mesh{let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,-1.),Vec3::new(1.,-1.,-1.),Vec3::new(1.,1.,-1.),Vec3::new(-1.,1.,-1.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];for f in [vec![0,3,2,1],vec![4,5,6,7],vec![0,1,5,4],vec![1,2,6,5],vec![2,3,7,6],vec![3,0,4,7]]{m.add_face(f);}m}
 #[test]fn extrude_one_cube_face_keeps_closed_solid(){let m=cube();let out=extrude_faces(&m,&[1],0.5).unwrap();assert!(out.is_closed());assert!(out.volume()>8.0)}
 #[test]fn inset_preserves_valid_faces(){let out=inset_face(&cube(),1,0.2).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),10)}
 #[test]fn subdivision_increases_polygon_resolution(){let out=subdivide(&cube()).unwrap();assert_eq!(out.faces.len(),24);assert!(out.report().valid)}
 #[test]fn merge_selected_vertices_removes_degenerate_faces(){let mut m=cube();m.vertices.push(Vec3::new(1.,1.,1.));let out=merge_vertices(&m,&[6,8]).unwrap();assert!(out.report().valid);assert_eq!(out.vertices.len(),8)}
}