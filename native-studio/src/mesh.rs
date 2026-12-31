use serde::{Deserialize,Serialize};
#[derive(Clone,Debug,Serialize,Deserialize,Default,PartialEq)]
pub struct MeshData{pub vertices:Vec<[f32;3]>,pub indices:Vec<u32>,pub normals:Vec<[f32;3]>}
fn push_tri(m:&mut MeshData,a:u32,b:u32,c:u32){m.indices.extend([a,b,c]);}
fn normalize_radius(p:[f32;3],radius:f32)->[f32;3]{let l=(p[0]*p[0]+p[1]*p[1]+p[2]*p[2]).sqrt().max(1.0e-8);[p[0]/l*radius,p[1]/l*radius,p[2]/l*radius]}
fn icosphere_midpoint(vertices:&mut Vec<[f32;3]>,cache:&mut std::collections::HashMap<(u32,u32),u32>,a:u32,b:u32)->u32{
 let key=if a<b{(a,b)}else{(b,a)};
 if let Some(&id)=cache.get(&key){return id}
 let p=vertices[a as usize];let q=vertices[b as usize];
 let id=vertices.len() as u32;
 vertices.push(normalize_radius([(p[0]+q[0])*0.5,(p[1]+q[1])*0.5,(p[2]+q[2])*0.5],0.5));
 cache.insert(key,id);id
}
fn finish(mut m:MeshData)->MeshData{
 let mut n=vec![[0.0;3];m.vertices.len()];
 for t in m.indices.chunks_exact(3){let a=m.vertices[t[0] as usize];let b=m.vertices[t[1] as usize];let c=m.vertices[t[2] as usize];let u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];let v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for i in t{for k in 0..3{n[*i as usize][k]+=q[k];}}}
 for x in &mut n{let l=(x[0]*x[0]+x[1]*x[1]+x[2]*x[2]).sqrt().max(1e-8);for k in 0..3{x[k]/=l;}}
 m.normals=n;m
}
pub fn primitive(name:&str,segments:usize)->MeshData{
 let s=segments.clamp(8,64);let mut m=MeshData::default();
 match name.to_ascii_lowercase().as_str(){
 "cube"|"part"|"box"=>{m.vertices=vec![[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,0.5,-0.5],[-0.5,0.5,-0.5],[-0.5,-0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,0.5],[-0.5,0.5,0.5]];for f in [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]{push_tri(&mut m,f[0],f[1],f[2]);}},
 "plane"|"grid"=>{m.vertices=vec![[-0.5,0.0,-0.5],[0.5,0.0,-0.5],[0.5,0.0,0.5],[-0.5,0.0,0.5]];push_tri(&mut m,0,2,1);push_tri(&mut m,0,3,2);},
 "uv sphere"|"sphere"=>{
  let rings=(s/2).max(4);
  m.vertices.push([0.0,0.5,0.0]);
  for y in 1..rings{let phi=std::f32::consts::PI*y as f32/rings as f32;for x in 0..s{let th=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([phi.sin()*th.cos()*0.5,phi.cos()*0.5,phi.sin()*th.sin()*0.5]);}}
  let bottom=m.vertices.len() as u32;m.vertices.push([0.0,-0.5,0.0]);
  let ring=|row:usize,x:usize|1+((row-1)*s+x)as u32;
  for x in 0..s{let a=ring(1,x);let b=ring(1,(x+1)%s);push_tri(&mut m,0,b,a);}
  for y in 1..(rings-1){for x in 0..s{let a=ring(y,x);let b=ring(y+1,x);let c=ring(y,(x+1)%s);let d=ring(y+1,(x+1)%s);push_tri(&mut m,a,c,b);push_tri(&mut m,c,d,b);}}
  let last=rings-1;for x in 0..s{let a=ring(last,x);let b=ring(last,(x+1)%s);push_tri(&mut m,bottom,a,b);}
 },
 "icosphere"=>{
  let t=(1.0+5.0_f32.sqrt())*0.5;
  m.vertices=vec![[-1.0,t,0.0],[1.0,t,0.0],[-1.0,-t,0.0],[1.0,-t,0.0],[0.0,-1.0,t],[0.0,1.0,t],[0.0,-1.0,-t],[0.0,1.0,-t],[t,0.0,-1.0],[t,0.0,1.0],[-t,0.0,-1.0],[-t,0.0,1.0]];
  for p in &mut m.vertices{*p=normalize_radius(*p,0.5);}
  let mut faces:Vec<[u32;3]>=vec![[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  let levels=(s/12).clamp(1,3);
  for _ in 0..levels{
   let mut cache=std::collections::HashMap::new();let mut next=Vec::with_capacity(faces.len()*4);
   for [a,b,c] in faces{let ab=icosphere_midpoint(&mut m.vertices,&mut cache,a,b);let bc=icosphere_midpoint(&mut m.vertices,&mut cache,b,c);let ca=icosphere_midpoint(&mut m.vertices,&mut cache,c,a);next.extend([[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]]);}
   faces=next;
  }
  for f in faces{push_tri(&mut m,f[0],f[1],f[2]);}
 },
 "cylinder"=>{
  for y in [-0.5_f32,0.5_f32]{for x in 0..s{let a=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([0.5*a.cos(),y,0.5*a.sin()]);}}
  let bottom_center=(2*s)as u32;let top_center=bottom_center+1;m.vertices.push([0.0,-0.5,0.0]);m.vertices.push([0.0,0.5,0.0]);
  for x in 0..s{let next=(x+1)%s;let b=x as u32;let bn=next as u32;let t=(s+x)as u32;let tn=(s+next)as u32;push_tri(&mut m,b,t,bn);push_tri(&mut m,bn,t,tn);push_tri(&mut m,bottom_center,bn,b);push_tri(&mut m,top_center,tn,t);}
 },
 "cone"=>{
  for x in 0..s{let a=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([0.5*a.cos(),-0.5,0.5*a.sin()]);}
  let apex=s as u32;let center=apex+1;m.vertices.push([0.0,0.5,0.0]);m.vertices.push([0.0,-0.5,0.0]);
  for x in 0..s{let next=(x+1)%s;push_tri(&mut m,x as u32,apex,next as u32);push_tri(&mut m,center,x as u32,next as u32);}
 },
 "capsule"=>{
  let hemi=(s/4).max(4);let radius=0.35_f32;let half=0.15_f32;
  m.vertices.push([0.0,half+radius,0.0]);
  for i in 1..=hemi{let phi=std::f32::consts::FRAC_PI_2*i as f32/hemi as f32;let y=half+radius*phi.cos();let r=radius*phi.sin();for x in 0..s{let th=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([r*th.cos(),y,r*th.sin()]);}}
  for x in 0..s{let a=1+x as u32;let b=1+((x+1)%s)as u32;push_tri(&mut m,0,b,a);}
  let bottom_ring_start=m.vertices.len() as u32;
  for x in 0..s{let th=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([radius*th.cos(),-half,radius*th.sin()]);}
  let ring_count=hemi+1;
  for row in 0..(ring_count-1){let upper=1+(row*s)as u32;let lower=upper+s as u32;for x in 0..s{let next=(x+1)%s;let a=upper+x as u32;let b=lower+x as u32;let c=upper+next as u32;let d=lower+next as u32;push_tri(&mut m,a,b,c);push_tri(&mut m,c,b,d);}}
  // Lower hemisphere interior rings and bottom pole.
  let lower_start=m.vertices.len() as u32;
  for i in 1..hemi{let phi=std::f32::consts::FRAC_PI_2+std::f32::consts::FRAC_PI_2*i as f32/hemi as f32;let y=-half+radius*phi.cos();let r=radius*phi.sin();for x in 0..s{let th=std::f32::consts::TAU*x as f32/s as f32;m.vertices.push([r*th.cos(),y,r*th.sin()]);}}
  let bottom_pole=m.vertices.len() as u32;m.vertices.push([0.0,-half-radius,0.0]);
  let mut previous=bottom_ring_start;
  for row in 0..(hemi-1){let next_ring=lower_start+(row*s)as u32;for x in 0..s{let next=(x+1)%s;let a=previous+x as u32;let b=next_ring+x as u32;let c=previous+next as u32;let d=next_ring+next as u32;push_tri(&mut m,a,b,c);push_tri(&mut m,c,b,d);}previous=next_ring;}
  for x in 0..s{let a=previous+x as u32;let b=previous+((x+1)%s)as u32;push_tri(&mut m,bottom_pole,a,b);}
 },
 "torus"|"ring"=>{
  let tube=if name.eq_ignore_ascii_case("ring"){0.08}else{0.18};let minor=(s/2).max(8);
  for i in 0..s{let u=std::f32::consts::TAU*i as f32/s as f32;for j in 0..minor{let v=std::f32::consts::TAU*j as f32/minor as f32;let r=0.35+tube*v.cos();m.vertices.push([r*u.cos(),tube*v.sin(),r*u.sin()]);}}
  for i in 0..s{for j in 0..minor{let a=(i*minor+j)as u32;let b=(((i+1)%s)*minor+j)as u32;let c=(i*minor+(j+1)%minor)as u32;let d=(((i+1)%s)*minor+(j+1)%minor)as u32;push_tri(&mut m,a,c,b);push_tri(&mut m,c,d,b);}}
 },
 "circle"=>{
  m.vertices.push([0.0,0.0,0.0]);
  for i in 0..s{let a=std::f32::consts::TAU*i as f32/s as f32;m.vertices.push([0.5*a.cos(),0.0,0.5*a.sin()]);}
  for i in 0..s{push_tri(&mut m,0,1+i as u32,1+((i+1)%s)as u32);}
 },
 "torus knot"|"torus_knot"=>{
  let path_segments=s*2;let tube_segments=(s/2).max(8);let major=0.34_f32;let tube=0.075_f32;
  let center=|t:f32|{let a=2.0*t;let b=3.0*t;let r=major+0.12*b.cos();[r*a.cos(),0.12*b.sin(),r*a.sin()]};
  for i in 0..path_segments{
   let t=std::f32::consts::TAU*i as f32/path_segments as f32;
   let c=center(t);let before=center(t-0.001);let after=center(t+0.001);
   let mut tangent=[after[0]-before[0],after[1]-before[1],after[2]-before[2]];
   let tl=(tangent[0]*tangent[0]+tangent[1]*tangent[1]+tangent[2]*tangent[2]).sqrt().max(1e-8);for v in &mut tangent{*v/=tl;}
   let up=if tangent[1].abs()>0.92{[1.0,0.0,0.0]}else{[0.0,1.0,0.0]};
   let mut normal=[tangent[1]*up[2]-tangent[2]*up[1],tangent[2]*up[0]-tangent[0]*up[2],tangent[0]*up[1]-tangent[1]*up[0]];
   let nl=(normal[0]*normal[0]+normal[1]*normal[1]+normal[2]*normal[2]).sqrt().max(1e-8);for v in &mut normal{*v/=nl;}
   let binormal=[tangent[1]*normal[2]-tangent[2]*normal[1],tangent[2]*normal[0]-tangent[0]*normal[2],tangent[0]*normal[1]-tangent[1]*normal[0]];
   for j in 0..tube_segments{
    let v=std::f32::consts::TAU*j as f32/tube_segments as f32;let cv=v.cos();let sv=v.sin();
    m.vertices.push([c[0]+tube*(normal[0]*cv+binormal[0]*sv),c[1]+tube*(normal[1]*cv+binormal[1]*sv),c[2]+tube*(normal[2]*cv+binormal[2]*sv)]);
   }
  }
  for i in 0..path_segments{for j in 0..tube_segments{
   let a=(i*tube_segments+j)as u32;let b=(((i+1)%path_segments)*tube_segments+j)as u32;
   let c=(i*tube_segments+(j+1)%tube_segments)as u32;let d=(((i+1)%path_segments)*tube_segments+(j+1)%tube_segments)as u32;
   push_tri(&mut m,a,c,b);push_tri(&mut m,c,d,b);
  }}
 },
 "wedge"=>{m.vertices=vec![[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,-0.5,0.5],[-0.5,-0.5,0.5],[-0.5,0.5,-0.5],[0.5,0.5,-0.5]];for f in [[0,2,1],[0,3,2],[0,1,5],[0,5,4],[1,2,5],[2,3,4],[2,4,5],[3,0,4]]{push_tri(&mut m,f[0],f[1],f[2]);}},
 _=>return primitive("cube",s)
 }
 finish(m)
}
#[cfg(test)]mod tests{use super::*;#[test]fn primitives_have_valid_indexed_geometry(){for n in ["Cube","UV Sphere","Cylinder","Cone","Torus","Torus Knot","Plane","Circle","Wedge","Ring","Capsule"]{let m=primitive(n,16);assert!(!m.vertices.is_empty(),"{n}");assert!(!m.indices.is_empty(),"{n}");assert_eq!(m.normals.len(),m.vertices.len());assert!(m.indices.iter().all(|i|(*i as usize)<m.vertices.len()));}}}

#[derive(Clone,Copy,Debug,Default,PartialEq,Eq)]
pub struct TopologyStats{pub vertices:usize,pub triangles:usize,pub edges:usize,pub boundary_edges:usize,pub non_manifold_edges:usize}
pub fn topology_stats(m:&MeshData)->TopologyStats{
 use std::collections::HashMap;
 let mut edges:HashMap<(u32,u32),usize>=HashMap::new();
 for t in m.indices.chunks_exact(3){for(a,b)in[(t[0],t[1]),(t[1],t[2]),(t[2],t[0])]{let e=if a<b{(a,b)}else{(b,a)};*edges.entry(e).or_default()+=1;}}
 TopologyStats{vertices:m.vertices.len(),triangles:m.indices.len()/3,edges:edges.len(),boundary_edges:edges.values().filter(|&&n|n==1).count(),non_manifold_edges:edges.values().filter(|&&n|n>2).count()}
}
pub fn recalculate_normals(m:&mut MeshData){*m=finish(m.clone());}
pub fn flip_winding(m:&mut MeshData){for t in m.indices.chunks_exact_mut(3){t.swap(1,2);}recalculate_normals(m);}
pub fn extrude_face(m:&mut MeshData,face_index:usize,distance:f32)->Result<(),String>{
 if !distance.is_finite()||distance.abs()>1000.0{return Err("extrusion distance must be finite and within ±1000".into())}
 if m.indices.len()%3!=0{return Err("mesh index buffer is not triangles".into())}
 if face_index>=m.indices.len()/3{return Err("selected face index is out of range".into())}
 if m.indices.iter().any(|&i|i as usize>=m.vertices.len()){return Err("mesh contains an out-of-range index".into())}
 let offset=face_index*3;
 let(a,b,c)=(m.indices[offset],m.indices[offset+1],m.indices[offset+2]);
 let p=m.vertices[a as usize];let q=m.vertices[b as usize];let r=m.vertices[c as usize];
 let u=[q[0]-p[0],q[1]-p[1],q[2]-p[2]];let v=[r[0]-p[0],r[1]-p[1],r[2]-p[2]];
 let mut n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 let length=(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]).sqrt();
 if length<=1.0e-8{return Err("cannot extrude a degenerate face".into())}
 for x in &mut n{*x=*x/length*distance;}
 let start=m.vertices.len() as u32;
 for index in [a,b,c]{let p=m.vertices[index as usize];m.vertices.push([p[0]+n[0],p[1]+n[1],p[2]+n[2]]);}
 let(a2,b2,c2)=(start,start+1,start+2);
 m.indices[offset..offset+3].copy_from_slice(&[a2,b2,c2]);
 // Each side quad is split into two triangles. Winding is chosen to keep
 // every old boundary edge opposite to its neighbouring face.
 push_tri(m,a,b,b2);push_tri(m,a,b2,a2);
 push_tri(m,b,c,c2);push_tri(m,b,c2,b2);
 push_tri(m,c,a,a2);push_tri(m,c,a2,c2);
 recalculate_normals(m);
 Ok(())
}
pub fn subdivide(m:&mut MeshData,levels:usize)->Result<(),String>{
 use std::collections::HashMap;
 if m.indices.len()%3!=0{return Err("mesh index buffer is not triangles".into())}
 if m.indices.iter().any(|&i|i as usize>=m.vertices.len()){return Err("mesh contains an out-of-range index".into())}
 for _ in 0..levels.clamp(1,2){
  let mut next=MeshData::default();next.vertices=m.vertices.clone();let mut mids:HashMap<(u32,u32),u32>=HashMap::new();
  let midpoint=|a:u32,b:u32,next:&mut MeshData,mids:&mut HashMap<(u32,u32),u32>|->u32{
   let key=if a<b{(a,b)}else{(b,a)};
   if let Some(&id)=mids.get(&key){return id}
   let p=m.vertices[a as usize];let q=m.vertices[b as usize];let id=next.vertices.len() as u32;
   next.vertices.push([(p[0]+q[0])*0.5,(p[1]+q[1])*0.5,(p[2]+q[2])*0.5]);mids.insert(key,id);id
  };
  for t in m.indices.chunks_exact(3){let(a,b,c)=(t[0],t[1],t[2]);let ab=midpoint(a,b,&mut next,&mut mids);let bc=midpoint(b,c,&mut next,&mut mids);let ca=midpoint(c,a,&mut next,&mut mids);push_tri(&mut next,a,ab,ca);push_tri(&mut next,ab,b,bc);push_tri(&mut next,ca,bc,c);push_tri(&mut next,ab,bc,ca);}
  m.vertices=next.vertices;m.indices=next.indices;
 }
 recalculate_normals(m);Ok(())
}
#[cfg(test)]mod topology_tests{
 use super::*;
 #[test]fn cube_is_closed_and_subdivision_preserves_closed_edges(){let mut m=primitive("cube",16);assert_eq!(topology_stats(&m).boundary_edges,0);subdivide(&mut m,1).unwrap();let s=topology_stats(&m);assert_eq!(s.triangles,48);assert_eq!(s.boundary_edges,0);}
 #[test]fn winding_flip_preserves_valid_indices(){let mut m=primitive("cube",16);flip_winding(&mut m);assert!(m.indices.iter().all(|i|(*i as usize)<m.vertices.len()));}
 #[test]fn face_extrusion_preserves_closed_manifold_topology(){let mut m=primitive("cube",16);extrude_face(&mut m,0,0.5).unwrap();let s=topology_stats(&m);assert_eq!(s.triangles,18);assert_eq!(s.boundary_edges,0);assert_eq!(s.non_manifold_edges,0);}
 #[test]fn closed_primitives_have_no_boundary_or_non_manifold_edges(){for name in ["Cube","UV Sphere","Icosphere","Cylinder","Cone","Torus","Ring","Capsule","Wedge"]{let m=primitive(name,24);let s=topology_stats(&m);assert_eq!(s.boundary_edges,0,"{name} boundary edges");assert_eq!(s.non_manifold_edges,0,"{name} non-manifold edges");}}
}
