//! Blood SDF kernel adapter. Native builds call the repository's compiled
//! Blood shared library; tests and developer builds without that library use
//! the matching deterministic Rust preview implementation.
pub const BLOOD_KERNEL_SOURCE: &str = include_str!("../../blood-engine/root.blood");

#[cfg(feature = "blood-native")]
#[link(name = "radinvfx_blood")]
extern "C" {
    fn radinvfx_blood_version() -> u32;
    fn radinvfx_blood_ellipsoid_distance(x:f32,y:f32,z:f32,rx:f32,ry:f32,rz:f32)->f32;
    fn radinvfx_blood_smooth_min(a:f32,b:f32,k:f32)->f32;
    fn radinvfx_blood_capsule_distance(x:f32,y:f32,z:f32,ax:f32,ay:f32,az:f32,bx:f32,by:f32,bz:f32,r:f32)->f32;
    fn radinvfx_blood_rounded_box_distance(x:f32,y:f32,z:f32,hx:f32,hy:f32,hz:f32,r:f32)->f32;
    fn radinvfx_blood_torus_distance(x:f32,y:f32,z:f32,major:f32,minor:f32)->f32;
}

#[derive(Clone,Copy,Debug,PartialEq)]
pub enum Shape { Ellipsoid{radius:[f32;3]}, Capsule{a:[f32;3],b:[f32;3],radius:f32}, RoundedBox{half:[f32;3],radius:f32}, Torus{major:f32,minor:f32} }
fn dot(a:[f32;3],b:[f32;3])->f32{a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
fn sub(a:[f32;3],b:[f32;3])->[f32;3]{[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
fn len(v:[f32;3])->f32{dot(v,v).sqrt()}

pub fn smooth_min(a:f32,b:f32,k:f32)->f32{
 #[cfg(feature="blood-native")] unsafe { return radinvfx_blood_smooth_min(a,b,k); }
 #[cfg(not(feature="blood-native"))] {
  if k<=0.000001{return a.min(b)}let h=((k-(a-b).abs())/k).max(0.0);a.min(b)-h*h*k*0.25
 }
}
pub fn distance(s:Shape,p:[f32;3])->f32{
 #[cfg(feature="blood-native")] unsafe {
  match s {
   Shape::Ellipsoid{radius:r}=>return radinvfx_blood_ellipsoid_distance(p[0],p[1],p[2],r[0],r[1],r[2]),
   Shape::Capsule{a,b,radius}=>return radinvfx_blood_capsule_distance(p[0],p[1],p[2],a[0],a[1],a[2],b[0],b[1],b[2],radius),
   Shape::RoundedBox{half,radius}=>return radinvfx_blood_rounded_box_distance(p[0],p[1],p[2],half[0],half[1],half[2],radius),
   Shape::Torus{major,minor}=>return radinvfx_blood_torus_distance(p[0],p[1],p[2],major,minor),
  }
 }
 #[cfg(not(feature="blood-native"))]
 match s{
  Shape::Ellipsoid{radius:r}=>{let r=[r[0].max(1e-5),r[1].max(1e-5),r[2].max(1e-5)];let k0=len([p[0]/r[0],p[1]/r[1],p[2]/r[2]]);let k1=len([p[0]/(r[0]*r[0]),p[1]/(r[1]*r[1]),p[2]/(r[2]*r[2])]);if k1<=1e-6{-r[0].min(r[1]).min(r[2])}else{k0*(k0-1.0)/k1}},
  Shape::Capsule{a,b,radius}=>{let pa=sub(p,a);let ba=sub(b,a);let h=(dot(pa,ba)/dot(ba,ba).max(1e-8)).clamp(0.0,1.0);len(sub(pa,[ba[0]*h,ba[1]*h,ba[2]*h]))-radius.max(0.0)},
  Shape::RoundedBox{half,radius}=>{let r=radius.max(0.0);let q=[p[0].abs()-half[0]+r,p[1].abs()-half[1]+r,p[2].abs()-half[2]+r];len([q[0].max(0.0),q[1].max(0.0),q[2].max(0.0)])+q[0].max(q[1]).max(q[2]).min(0.0)-r},
  Shape::Torus{major,minor}=>{let x=(p[0]*p[0]+p[2]*p[2]).sqrt()-major.max(0.0);(x*x+p[1]*p[1]).sqrt()-minor.max(0.0)}
 }
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn source_is_embedded(){assert!(BLOOD_KERNEL_SOURCE.contains("namespace radinvfx.blood"));assert!(BLOOD_KERNEL_SOURCE.contains("radinvfx_blood_smooth_min"));}
 #[test]fn sdf_signs_are_consistent(){let s=Shape::Ellipsoid{radius:[1.0;3]};assert!(distance(s,[0.0;3])<0.0);assert!(distance(s,[2.0,0.0,0.0])>0.0);}
 #[test]fn sdf_mesh_is_closed(){let m=mesh_from_shape(Shape::Ellipsoid{radius:[0.7,0.8,0.6]},20).unwrap();let s=crate::mesh::topology_stats(&m);assert_eq!(s.boundary_edges,0);assert_eq!(s.non_manifold_edges,0);assert!(s.triangles>100);}\n #[cfg(feature="blood-native")]#[test]fn native_blood_abi_is_linked(){unsafe{assert_eq!(radinvfx_blood_version(),1);}}
}
