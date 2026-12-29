use super::{mesh::{Face,Mesh,Vec3},modeling,sculpt,rig};
use serde::{Deserialize,Serialize};

#[derive(Clone,Debug,Serialize,Deserialize)]
#[serde(tag="type",rename_all="snake_case")]
pub enum Modifier{
 Mirror{axis:usize,merge:f32},
 Array{count:usize,offset:Vec3},
 Solidify{thickness:f32},
 Bevel{width:f32},
 SimpleDeform{kind:String,axis:usize,amount:f32},
 Displace{strength:f32,scale:f32,seed:u32},
 Cast{factor:f32},
 Wireframe{thickness:f32,sides:usize},
 Screw{angle:f32,steps:usize,height:f32,axis:usize},
 SkinSurface{radius:f32,sides:usize},
 Triangulate,
 TrisToQuads{angle:f32},
 DissolveFlat{angle:f32},
 Subsurf{levels:usize},
 Sculpt{brush:String,center:Vec3,radius:f32,strength:f32,#[serde(default)]delta:Vec3},
 Skin{bones:Vec<rig::Bone>,#[serde(default)]poses:Vec<rig::BonePose>},
 LoopCut{edge:[u32;2],cuts:usize,slide:f32},
 FillHoles,
 BridgeLoops{loop_a:Vec<u32>,loop_b:Vec<u32>,twist:usize},
 Boolean{operation:String,other_mesh:Mesh},
 Weld{distance:f32},
 FlipNormals,
 Center,
 Normalize,
 Spherize{amount:f32},
 RadialArray{count:usize,axis:usize,#[serde(default)]center:Vec3},
 Smooth{factor:f32,iterations:usize},
 Decimate{ratio:f32},
 Subdivide{levels:usize},
 Extrude{distance:f32},
 Wave{amplitude:f32,frequency:f32,axis:usize,#[serde(default)]radial:bool},
 Bulge{strength:f32,radius:f32},
}
pub fn apply_stack(source:&Mesh,stack:&[Modifier])->Result<Mesh,String>{
 let mut mesh=source.clone();for m in stack{mesh=apply(&mesh,m)?;if mesh.vertices.len()>80_000||mesh.faces.len()>120_000{return Err("Modifier stack exceeds the 80,000-vertex / 120,000-face engine safety limit".into())}let report=mesh.report();if !report.valid{return Err("Modifier stack produced invalid geometry".into())}}Ok(mesh)
}
pub fn apply(mesh:&Mesh,m:&Modifier)->Result<Mesh,String>{match m{
 Modifier::Mirror{axis,merge}=>mirror(mesh,*axis,*merge),
 Modifier::Array{count,offset}=>array(mesh,*count,*offset),
 Modifier::Solidify{thickness}=>solidify(mesh,*thickness),
 Modifier::Bevel{width}=>modeling::bevel(mesh,*width),
 Modifier::SimpleDeform{kind,axis,amount}=>simple_deform(mesh,kind,*axis,*amount),
 Modifier::Displace{strength,scale,seed}=>displace(mesh,*strength,*scale,*seed),
 Modifier::Cast{factor}=>cast(mesh,*factor),
 Modifier::Wireframe{thickness,sides}=>wireframe(mesh,*thickness,*sides),
 Modifier::Screw{angle,steps,height,axis}=>screw(mesh,*angle,*steps,*height,*axis),
 Modifier::SkinSurface{radius,sides}=>skin_surface(mesh,*radius,*sides),
 Modifier::Triangulate=>Ok(modeling::triangulate(mesh)),
 Modifier::TrisToQuads{angle}=>Ok(modeling::tris_to_quads(mesh,*angle)),
 Modifier::DissolveFlat{angle}=>Ok(modeling::dissolve_flat(mesh,*angle)),
 Modifier::Subsurf{levels}=>{let mut out=mesh.clone();for _ in 0..(*levels).clamp(1,3){out=modeling::subdivide(&out)?}Ok(out)},
 Modifier::LoopCut{edge,cuts,slide}=>modeling::loop_cut(mesh,*edge,*cuts,*slide),
 Modifier::FillHoles=>modeling::fill_holes(mesh).map(|(m,_)|m),
 Modifier::BridgeLoops{loop_a,loop_b,twist}=>modeling::bridge_loops(mesh,loop_a,loop_b,*twist),
 Modifier::Boolean{operation,other_mesh}=>{let op=match operation.as_str(){"union"=>super::csg::BooleanOp::Union,"difference"=>super::csg::BooleanOp::Difference,"intersection"=>super::csg::BooleanOp::Intersection,_=>return Err("Boolean modifier operation must be union, difference or intersection".into())};super::csg::boolean(mesh,other_mesh,op)},
 Modifier::Weld{distance}=>{let mut out=mesh.clone();out.weld(*distance);Ok(out)},
 Modifier::FlipNormals=>Ok(modeling::flip_normals(mesh,None)),
 Modifier::Center=>{let mut out=mesh.clone();if let Some((lo,hi))=out.bounds(){let center=(lo+hi)*0.5;out.transform(-center,Vec3::new(1.0,1.0,1.0))}Ok(out)},
 Modifier::Normalize=>{let mut out=mesh.clone();if let Some((lo,hi))=out.bounds(){let size=hi-lo;let max=size.x().max(size.y()).max(size.z()).max(1e-6);out.transform(Vec3::ZERO,Vec3::new(1.0/max,1.0/max,1.0/max))}Ok(out)},
 Modifier::Spherize{amount}=>{let mut out=mesh.clone();if !out.vertices.is_empty(){let center=out.vertices.iter().fold(Vec3::ZERO,|a,p|a+*p)/(out.vertices.len()as f32);let radius=out.vertices.iter().map(|p|p.distance(center)).sum::<f32>()/(out.vertices.len()as f32);for p in &mut out.vertices{let dir=(*p-center).normalized();*p=p.lerp(center+dir*radius,amount.clamp(0.0,1.0))}}Ok(out)},
 Modifier::RadialArray{count,axis,center}=>radial_array(mesh,*count,*axis,*center),
 Modifier::Skin{bones,poses}=>{let weights=rig::auto_weights(mesh,bones)?;rig::skin(mesh,bones,&weights,poses)},
 Modifier::Sculpt{brush,center,radius,strength,delta}=>{let mode=match brush.as_str(){"draw"=>sculpt::Brush::Draw,"clay"=>sculpt::Brush::Clay,"inflate"=>sculpt::Brush::Inflate,"crease"=>sculpt::Brush::Crease,"smooth"=>sculpt::Brush::Smooth,"flatten"=>sculpt::Brush::Flatten,"pinch"=>sculpt::Brush::Pinch,"grab"=>sculpt::Brush::Grab,"displace"=>sculpt::Brush::Displace,"twist"=>sculpt::Brush::Twist,"mask"=>sculpt::Brush::Mask,_=>return Err(format!("Unsupported sculpt brush: {brush}"))};let mut out=mesh.clone();let mut mask=Vec::new();sculpt::dab(&mut out,&mut mask,mode,*center,*radius,*strength,*delta);Ok(out)},
 Modifier::Smooth{factor,iterations}=>smooth(mesh,*factor,*iterations),
 Modifier::Decimate{ratio}=>decimate(mesh,*ratio),
 Modifier::Subdivide{levels}=>{let mut o=mesh.clone();for _ in 0..(*levels).clamp(1,3){o=modeling::subdivide(&o)?}Ok(o)},
 Modifier::Extrude{distance}=>{let ids:Vec<usize>=(0..mesh.faces.len()).collect();modeling::extrude_faces(mesh,&ids,*distance)},
 Modifier::Wave{amplitude,frequency,axis,radial}=>wave(mesh,*amplitude,*frequency,*axis,*radial),
 Modifier::Bulge{strength,radius}=>bulge(mesh,*strength,*radius)
}}

fn simple_deform(mesh:&Mesh,kind:&str,axis:usize,amount:f32)->Result<Mesh,String>{
 if axis>2{return Err("Deform axis must be X, Y or Z".into())}let Some((lo,hi))=mesh.bounds()else{return Ok(mesh.clone())};let span=(hi.0[axis]-lo.0[axis]).max(1e-6);let mut out=mesh.clone();for p in &mut out.vertices{let t=(p.0[axis]-lo.0[axis])/span-0.5;let a=(axis+1)%3;let b=(axis+2)%3;match kind{
  "twist"=>{let angle=amount.to_radians()*t;let(sn,cs)=angle.sin_cos();let(x,y)=(p.0[a],p.0[b]);p.0[a]=x*cs-y*sn;p.0[b]=x*sn+y*cs},
  "bend"=>{let angle=(amount.to_radians()*t).clamp(-3.0,3.0);let radius=span/amount.to_radians().abs().max(1e-4);let(x,y)=(p.0[a],p.0[axis]-lo.0[axis]);p.0[a]=x+(radius-y)*angle.sin();p.0[axis]=lo.0[axis]+radius*(1.0-angle.cos())+y*angle.cos()},
  "taper"=>{let k=(1.0+amount*t).clamp(0.01,100.0);p.0[a]*=k;p.0[b]*=k},
  "shear"=>{p.0[a]+=amount*t*span},
  "squash"=>{let k=(1.0-amount.abs()*t.abs()).clamp(0.05,1.0);p.0[a]*=k;p.0[b]*=k},
  "stretch"=>{p.0[axis]=lo.0[axis]+(p.0[axis]-lo.0[axis])*(1.0+amount*t).clamp(0.01,100.0)},
  _=>return Err(format!("Unknown simple deform mode: {kind}"))
 }}Ok(out)
}
fn wave(mesh:&Mesh,amplitude:f32,frequency:f32,axis:usize,radial:bool)->Result<Mesh,String>{
 if axis>2{return Err("Wave axis must be X, Y or Z".into())}let normals=mesh.vertex_normals();let center=mesh.bounds().map(|(a,b)|(a+b)*0.5).unwrap_or(Vec3::ZERO);let mut out=mesh.clone();
 for(i,p)in out.vertices.iter_mut().enumerate(){let phase=if radial{let d=*p-center;let a=(axis+1)%3;let b=(axis+2)%3;(d.0[a]*d.0[a]+d.0[b]*d.0[b]).sqrt()*frequency}else{p.0[axis]*frequency};let offset=phase.sin()*amplitude.clamp(-100.0,100.0);*p=if radial{*p+normals[i]*offset}else{let mut q=*p;q.0[axis]+=offset;q}}
 Ok(out)
}
fn bulge(mesh:&Mesh,strength:f32,radius:f32)->Result<Mesh,String>{
 let center=mesh.bounds().map(|(a,b)|(a+b)*0.5).unwrap_or(Vec3::ZERO);let normals=mesh.vertex_normals();let r=radius.abs().max(1e-5);let mut out=mesh.clone();
 for(i,p)in out.vertices.iter_mut().enumerate(){let d=p.distance(center)/r;let falloff=(-4.0*d*d).exp();*p=*p+normals[i]*(strength.clamp(-100.0,100.0)*falloff)}
 Ok(out)
}
fn noise3(p:Vec3,seed:u32)->f32{let v=(p.x()*127.1+p.y()*311.7+p.z()*74.7+seed as f32*19.19).sin()*43758.5453;v.fract()*2.0-1.0}
fn displace(mesh:&Mesh,strength:f32,scale:f32,seed:u32)->Result<Mesh,String>{let normals=mesh.vertex_normals();let mut out=mesh.clone();let freq=scale.abs().max(0.001);for(i,p)in out.vertices.iter_mut().enumerate(){let q=*p/freq;let n=noise3(q,seed)*0.65+noise3(q*2.03,seed.wrapping_add(7))*0.25+noise3(q*4.11,seed.wrapping_add(19))*0.1;*p=*p+normals[i]*(n*strength.clamp(-100.0,100.0))}Ok(out)}
fn cast(mesh:&Mesh,factor:f32)->Result<Mesh,String>{if mesh.vertices.is_empty(){return Ok(mesh.clone())}let center=mesh.vertices.iter().fold(Vec3::ZERO,|a,p|a+*p)/(mesh.vertices.len()as f32);let radius=mesh.vertices.iter().map(|p|p.distance(center)).sum::<f32>()/(mesh.vertices.len()as f32);let mut out=mesh.clone();for p in &mut out.vertices{let target=center+(*p-center).normalized()*radius;*p=p.lerp(target,factor.clamp(0.0,1.0))}Ok(out)}
fn rotate_axis(p:Vec3,axis:usize,angle:f32)->Vec3{let(s,c)=angle.sin_cos();match axis{0=>Vec3::new(p.x(),p.y()*c-p.z()*s,p.y()*s+p.z()*c),1=>Vec3::new(p.x()*c+p.z()*s,p.y(),-p.x()*s+p.z()*c),_=>Vec3::new(p.x()*c-p.y()*s,p.x()*s+p.y()*c,p.z())}}
fn wireframe(mesh:&Mesh,thickness:f32,sides:usize)->Result<Mesh,String>{
 let radius=thickness.abs().clamp(0.0001,100.0);let sides=sides.clamp(3,16);let mut edges=std::collections::BTreeSet::<[u32;2]>::new();for e in mesh.edges().keys(){edges.insert(*e);}for e in &mesh.loose_edges{edges.insert(if e[0]<e[1]{*e}else{[e[1],e[0]]});}
 let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};for [a,b] in edges{let Some(pa)=mesh.vertices.get(a as usize).copied()else{continue};let Some(pb)=mesh.vertices.get(b as usize).copied()else{continue};let axis=(pb-pa).normalized();if axis.length()<1e-6{continue}let helper=if axis.z().abs()<0.9{Vec3::new(0.0,0.0,1.0)}else{Vec3::new(0.0,1.0,0.0)};let u=axis.cross(helper).normalized();let v=axis.cross(u).normalized();let base=out.vertices.len()as u32;for p in [pa,pb]{for i in 0..sides{let angle=std::f32::consts::TAU*i as f32/sides as f32;out.add_vertex(p+(u*angle.cos()+v*angle.sin())*radius);}}for i in 0..sides{let j=(i+1)%sides;out.add_face(vec![base+i as u32,base+j as u32,base+sides as u32+j as u32,base+sides as u32+i as u32]);}out.add_face((0..sides).rev().map(|i|base+i as u32).collect());out.add_face((0..sides).map(|i|base+sides as u32+i as u32).collect());if out.faces.len()>200_000{return Err("Wireframe exceeds geometry safety limits".into())}}
 if out.faces.is_empty(){return Err("Wireframe requires at least one valid edge".into())}Ok(out)
}
fn skin_surface(mesh:&Mesh,radius:f32,sides:usize)->Result<Mesh,String>{
 let edges=mesh.edges();if edges.is_empty(){return Err("Skin surface requires a connected edge skeleton".into())}
 let radius=radius.abs().clamp(0.0001,100.0);let sides=sides.clamp(4,16);
 let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};
 for [a,b] in edges.keys(){let(Some(pa),Some(pb))=(mesh.vertices.get(*a as usize),mesh.vertices.get(*b as usize))else{continue};let axis=(*pb-*pa).normalized();if axis.length()<1e-6{continue}
  let helper=if axis.z().abs()<0.9{Vec3::new(0.0,0.0,1.0)}else{Vec3::new(0.0,1.0,0.0)};let u=axis.cross(helper).normalized();let v=axis.cross(u).normalized();let length=pa.distance(*pb);let ra=radius.min(length*0.45).max(radius*0.08);let base=out.vertices.len()as u32;
  for (p,r) in [(*pa,ra),(*pb,ra)]{for k in 0..sides{let angle=std::f32::consts::TAU*k as f32/sides as f32;out.add_vertex(p+(u*angle.cos()+v*angle.sin())*r);}}
  for k in 0..sides{let n=(k+1)%sides;out.add_face(vec![base+k as u32,base+n as u32,base+sides as u32+n as u32,base+sides as u32+k as u32]);}
  out.add_face((0..sides).rev().map(|k|base+k as u32).collect());out.add_face((0..sides).map(|k|base+sides as u32+k as u32).collect());
  if out.faces.len()>200_000{return Err("Skin surface exceeds geometry safety limits".into())}
 }
 if out.faces.is_empty(){return Err("Skin surface could not create geometry".into())}Ok(out)
}
fn screw(mesh:&Mesh,angle:f32,steps:usize,height:f32,axis:usize)->Result<Mesh,String>{
 if axis>2{return Err("Screw axis must be X, Y or Z".into())}let steps=steps.clamp(1,256);let mut edges=mesh.loose_edges.clone();if edges.is_empty(){edges.extend(mesh.edges().keys().copied())}if edges.is_empty(){return Err("Screw requires loose profile edges or mesh edges".into())}
 let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};for [a,b] in edges{let(Some(pa),Some(pb))=(mesh.vertices.get(a as usize),mesh.vertices.get(b as usize))else{continue};let base=out.vertices.len()as u32;for i in 0..=steps{let t=i as f32/steps as f32;let theta=angle.to_radians()*t;for p in [*pa,*pb]{let mut q=rotate_axis(p,axis,theta);q.0[axis]+=height*t;out.add_vertex(q);}}for i in 0..steps{let n=base+(i*2)as u32;out.add_face(vec![n,n+2,n+3,n+1]);}if out.faces.len()>300_000{return Err("Screw modifier exceeds geometry safety limits".into())}}
 if out.faces.is_empty(){return Err("Screw could not generate a surface from the selected profile".into())}Ok(out)
}
fn radial_array(mesh:&Mesh,count:usize,axis:usize,center:Vec3)->Result<Mesh,String>{
 if axis>2{return Err("Radial array axis must be X, Y or Z".into())}let count=count.clamp(2,64);let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};
 for copy in 0..count{let angle=std::f32::consts::TAU*copy as f32/count as f32;let(s,c)=angle.sin_cos();let base=out.vertices.len()as u32;for p in &mesh.vertices{let v=*p-center;let r=match axis{0=>Vec3::new(v.x(),v.y()*c-v.z()*s,v.y()*s+v.z()*c),1=>Vec3::new(v.x()*c+v.z()*s,v.y(),-v.x()*s+v.z()*c),_=>Vec3::new(v.x()*c-v.y()*s,v.x()*s+v.y()*c,v.z())};out.vertices.push(center+r)}for f in &mesh.faces{let mut q=f.clone();for i in &mut q.vertices{*i+=base}out.faces.push(q)}}
 if out.vertices.len()>1_000_000||out.faces.len()>1_000_000{return Err("Radial array exceeds geometry safety limits".into())}Ok(out)
}
fn mirror(mesh:&Mesh,axis:usize,merge:f32)->Result<Mesh,String>{
 if axis>2{return Err("Mirror axis must be X, Y or Z".into())}
 let mut out=mesh.clone();let mut map=Vec::with_capacity(mesh.vertices.len());
 for p in &mesh.vertices{let mut q=*p;q.0[axis] = -q.0[axis];map.push(out.add_vertex(q))}
 for f in &mesh.faces{let mut q=f.clone();for i in &mut q.vertices{*i=map[*i as usize]}q.vertices.reverse();q.uvs.reverse();out.faces.push(q)}
 if merge>0.0{out.weld(merge);}Ok(out)
}
fn array(mesh:&Mesh,count:usize,offset:Vec3)->Result<Mesh,String>{
 let count=count.clamp(1,128);let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};
 for copy in 0..count{let base=out.vertices.len() as u32;let shift=offset*(copy as f32);out.vertices.extend(mesh.vertices.iter().map(|p|*p+shift));for f in &mesh.faces{let mut q=f.clone();for i in &mut q.vertices{*i+=base}out.faces.push(q)}}
 if out.vertices.len()>1_000_000||out.faces.len()>1_000_000{return Err("Array modifier exceeds the geometry safety limit".into())}Ok(out)
}
fn solidify(mesh:&Mesh,thickness:f32)->Result<Mesh,String>{
 if mesh.faces.is_empty(){return Err("Solidify requires polygon faces".into())}
 let t=thickness.clamp(-100.0,100.0);if t.abs()<1e-6{return Ok(mesh.clone())}
 let normals=mesh.vertex_normals();let n=mesh.vertices.len() as u32;
 let mut out=mesh.clone();for(i,p)in mesh.vertices.iter().enumerate(){out.vertices.push(*p-normals[i]*(t.abs()))}
 for f in &mesh.faces{let mut inner=f.clone();for i in &mut inner.vertices{*i+=n}inner.vertices.reverse();inner.uvs.reverse();out.faces.push(inner)}
 let edges=mesh.edges();for(edge,faces)in edges{if faces.len()==1{let(a,b)= (edge[0],edge[1]);let mut side=Face::new(vec![a,b,b+n,a+n]);side.material=mesh.faces[faces[0]].material;out.faces.push(side)}}
 if t<0.0{for p in &mut out.vertices[n as usize..]{*p=*p+Vec3::ZERO;}}
 Ok(out)
}
fn smooth(mesh:&Mesh,factor:f32,iterations:usize)->Result<Mesh,String>{
 let neighbors=mesh.neighbors();let mut out=mesh.clone();let k=factor.clamp(0.0,1.0);for _ in 0..iterations.clamp(1,100){let prev=out.vertices.clone();for(i,adj)in neighbors.iter().enumerate(){if adj.is_empty(){continue}let avg=adj.iter().fold(Vec3::ZERO,|a,j|a+prev[*j as usize])/(adj.len()as f32);out.vertices[i]=prev[i].lerp(avg,k)}}Ok(out)
}
fn decimate(mesh:&Mesh,ratio:f32)->Result<Mesh,String>{
 let target=((mesh.faces.len()as f32)*ratio.clamp(0.02,1.0)).ceil()as usize;if target>=mesh.faces.len(){return Ok(mesh.clone())}
 let mut out=mesh.clone();let mut guard=0;
 while out.faces.len()>target&&guard<mesh.faces.len().min(20_000){guard+=1;let edges=out.edges();let mut best=None::<(f32,[u32;2])>;
  for e in edges.keys(){let d=out.vertices[e[0]as usize].distance(out.vertices[e[1]as usize]);if best.is_none_or(|b|d<b.0){best=Some((d,*e))}}
  let Some((_,[a,b]))=best else{break};let mid=out.vertices[a as usize].lerp(out.vertices[b as usize],0.5);out.vertices[a as usize]=mid;
  for f in &mut out.faces{for i in &mut f.vertices{if *i==b{*i=a}}}
  out.faces.retain(|f|{let mut seen=std::collections::HashSet::new();f.vertices.len()>=3&&f.vertices.iter().all(|i|seen.insert(*i))});
  out.compact();
 }
 if out.faces.len()>target*2{return Err("Decimation could not reach the requested polygon budget without unsafe topology collapse".into())}Ok(out)
}
#[cfg(test)]mod tests{
 use super::*;
 fn cube()->Mesh{let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,-1.),Vec3::new(1.,-1.,-1.),Vec3::new(1.,1.,-1.),Vec3::new(-1.,1.,-1.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];for f in [vec![0,3,2,1],vec![4,5,6,7],vec![0,1,5,4],vec![1,2,6,5],vec![2,3,7,6],vec![3,0,4,7]]{m.add_face(f);}m}
 #[test]fn subsurf_runs_multiple_catmull_clark_levels(){let one=apply(&cube(),&Modifier::Subsurf{levels:1}).unwrap();let two=apply(&cube(),&Modifier::Subsurf{levels:2}).unwrap();assert!(one.report().valid&&two.report().valid);assert!(two.faces.len()>one.faces.len())}
 #[test]fn simple_deform_twist_preserves_valid_mesh(){let out=apply(&cube(),&Modifier::SimpleDeform{kind:"twist".into(),axis:2,amount:45.}).unwrap();assert!(out.report().valid);assert_ne!(out.vertices,cube().vertices)}
 #[test]fn shear_and_squash_simple_deform_are_supported(){let shear=apply(&cube(),&Modifier::SimpleDeform{kind:"shear".into(),axis:2,amount:0.25}).unwrap();let squash=apply(&cube(),&Modifier::SimpleDeform{kind:"squash".into(),axis:2,amount:0.25}).unwrap();assert!(shear.report().valid&&squash.report().valid);assert_ne!(shear.vertices,cube().vertices);assert_ne!(squash.vertices,cube().vertices)}
 #[test]fn displacement_is_deterministic(){let a=apply(&cube(),&Modifier::Displace{strength:0.2,scale:1.,seed:7}).unwrap();let b=apply(&cube(),&Modifier::Displace{strength:0.2,scale:1.,seed:7}).unwrap();assert_eq!(a.vertices,b.vertices)}
 #[test]fn cast_to_sphere_keeps_valid_mesh(){let out=apply(&cube(),&Modifier::Cast{factor:0.5}).unwrap();assert!(out.report().valid)}
 #[test]fn wireframe_generates_closed_edge_tubes(){let out=apply(&cube(),&Modifier::Wireframe{thickness:0.05,sides:4}).unwrap();assert!(out.report().valid);assert!(out.is_closed())}
 #[test]fn skin_surface_builds_geometry_from_edge_skeleton(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(0.,0.,1.)];m.loose_edges.push([0,1]);let out=apply(&m,&Modifier::SkinSurface{radius:0.2,sides:8}).unwrap();assert!(!out.faces.is_empty());assert!(out.report().valid);assert!(out.report().closed)}
 #[test]fn screw_revolves_a_profile_edge(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(1.,0.,0.),Vec3::new(1.,0.,1.)];m.loose_edges.push([0,1]);let out=apply(&m,&Modifier::Screw{angle:360.,steps:16,height:0.,axis:2}).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),16)}
 #[test]fn mirror_creates_second_half(){let m=cube();let out=apply(&m,&Modifier::Mirror{axis:0,merge:0.0001}).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),12)}
 #[test]fn array_creates_independent_copies(){let out=apply(&cube(),&Modifier::Array{count:3,offset:Vec3::new(3.,0.,0.)}).unwrap();assert_eq!(out.faces.len(),18);assert_eq!(out.vertices.len(),24)}
 #[test]fn sculpt_modifier_changes_mesh_without_breaking_topology(){let out=apply(&cube(),&Modifier::Sculpt{brush:"inflate".into(),center:Vec3::new(0.5,0.5,0.5),radius:2.0,strength:0.25,delta:Vec3::ZERO}).unwrap();assert!(out.report().valid);assert_ne!(out.vertices,cube().vertices)}
 #[test]fn skin_modifier_uses_auto_weights_and_pose(){let m=cube();let bones=vec![super::super::rig::Bone{id:0,name:"Root".into(),parent:None,head:Vec3::new(-1.0,0.0,0.0),tail:Vec3::new(1.0,0.0,0.0),radius:2.0}];let out=apply(&m,&Modifier::Skin{bones,poses:vec![super::super::rig::BonePose{translation:Vec3::new(1.0,0.0,0.0),rotation:Vec3::ZERO}]}).unwrap();assert!(out.report().valid);assert!((out.vertices[0].x()-m.vertices[0].x()-1.0).abs()<1e-4)}
 #[test]fn radial_array_creates_rotated_copies(){let out=apply(&cube(),&Modifier::RadialArray{count:4,axis:2,center:Vec3::ZERO}).unwrap();assert_eq!(out.faces.len(),24);assert!(out.report().valid)}
 #[test]fn normalize_scales_longest_dimension_to_one(){let out=apply(&cube(),&Modifier::Normalize).unwrap();let(lo,hi)=out.bounds().unwrap();assert!(((hi-lo).x()-1.0).abs()<1e-5);assert!((out.volume()-1.0).abs()<1e-4)}
 #[test]fn weld_modifier_merges_duplicate_vertices(){let mut m=cube();m.vertices.push(m.vertices[0]);let out=apply(&m,&Modifier::Weld{distance:0.0001}).unwrap();assert_eq!(out.vertices.len(),8)}
 #[test]fn skin_modifier_computes_weights_and_applies_pose(){let m=cube();let out=apply(&m,&Modifier::Skin{bones:vec![rig::Bone{id:0,name:"Root".into(),parent:None,head:Vec3::new(-1.,0.,0.),tail:Vec3::new(1.,0.,0.),radius:2.}],poses:vec![rig::BonePose{translation:Vec3::new(1.,0.,0.),rotation:Vec3::ZERO}]}).unwrap();assert!(out.report().valid);assert!((out.vertices[0].x()-(m.vertices[0].x()+1.)).abs()<1e-4)}
 #[test]fn wave_and_radial_ripple_deform_mesh_deterministically(){let wave=apply(&cube(),&Modifier::Wave{amplitude:0.2,frequency:2.0,axis:2,radial:false}).unwrap();let ripple=apply(&cube(),&Modifier::Wave{amplitude:0.2,frequency:2.0,axis:2,radial:true}).unwrap();assert!(wave.report().valid&&ripple.report().valid);assert_ne!(wave.vertices,cube().vertices);assert_ne!(ripple.vertices,cube().vertices)}
 #[test]fn bulge_falloff_deforms_mesh_without_changing_topology(){let out=apply(&cube(),&Modifier::Bulge{strength:0.3,radius:1.0}).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),cube().faces.len());assert_ne!(out.vertices,cube().vertices)}
 #[test]fn extrude_modifier_preserves_closed_shell(){let out=apply(&cube(),&Modifier::Extrude{distance:0.1}).unwrap();assert!(out.report().valid);assert!(out.is_closed())}
 #[test]fn bevel_chamfers_cube_edges_and_keeps_closed_topology(){let out=apply(&cube(),&Modifier::Bevel{width:0.15}).unwrap();assert!(out.report().valid);assert!(out.is_closed());assert_eq!(out.faces.len(),14)}
 #[test]fn solidify_closes_open_plane(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(1.,0.,0.),Vec3::new(1.,1.,0.),Vec3::new(0.,1.,0.)];m.add_face(vec![0,1,2,3]);let out=apply(&m,&Modifier::Solidify{thickness:0.1}).unwrap();assert!(out.report().valid);assert!(out.is_closed())}
 #[test]fn modifier_stack_keeps_geometry_valid(){let out=apply_stack(&cube(),&[Modifier::Subdivide{levels:1},Modifier::Smooth{factor:0.1,iterations:2}]).unwrap();assert!(out.report().valid);assert!(out.faces.len()>6)}
}