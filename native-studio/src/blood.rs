//! Native SDF adapter for the repository's Blood-authored kernel.
//! The .blood source is embedded; the analytic CPU functions are preview fallbacks,
//! not a claim that the Blood compiler/runtime is already linked.
pub const BLOOD_KERNEL_SOURCE: &str = include_str!("../../blood-engine/root.blood");
#[derive(Clone,Copy,Debug,PartialEq)]
pub enum Shape { Ellipsoid{radius:[f32;3]}, Capsule{a:[f32;3],b:[f32;3],radius:f32}, RoundedBox{half:[f32;3],radius:f32}, Torus{major:f32,minor:f32} }
fn dot(a:[f32;3],b:[f32;3])->f32{a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
fn sub(a:[f32;3],b:[f32;3])->[f32;3]{[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
fn len(v:[f32;3])->f32{dot(v,v).sqrt()}
pub fn smooth_min(a:f32,b:f32,k:f32)->f32{if k<=0.0{return a.min(b)}let h=(0.5+0.5*(b-a)/k).clamp(0.0,1.0);b*(1.0-h)+a*h-k*h*(1.0-h)}
pub fn distance(s:Shape,p:[f32;3])->f32{match s{
 Shape::Ellipsoid{radius:r}=>{let r=[r[0].max(1e-5),r[1].max(1e-5),r[2].max(1e-5)];let k0=len([p[0]/r[0],p[1]/r[1],p[2]/r[2]]);let k1=len([p[0]/(r[0]*r[0]),p[1]/(r[1]*r[1]),p[2]/(r[2]*r[2])]);if k1<=1e-6{-r[0].min(r[1]).min(r[2])}else{k0*(k0-1.0)/k1}},
 Shape::Capsule{a,b,radius}=>{let pa=sub(p,a);let ba=sub(b,a);let h=(dot(pa,ba)/dot(ba,ba).max(1e-8)).clamp(0.0,1.0);len(sub(pa,[ba[0]*h,ba[1]*h,ba[2]*h]))-radius.max(0.0)},
 Shape::RoundedBox{half,radius}=>{let q=[p[0].abs()-half[0],p[1].abs()-half[1],p[2].abs()-half[2]];len([q[0].max(0.0),q[1].max(0.0),q[2].max(0.0)])+q[0].max(q[1]).max(q[2]).min(0.0)-radius.max(0.0)},
 Shape::Torus{major,minor}=>{let x=(p[0]*p[0]+p[2]*p[2]).sqrt()-major.max(0.0);(x*x+p[1]*p[1]).sqrt()-minor.max(0.0)}
}}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn source_is_embedded(){assert!(BLOOD_KERNEL_SOURCE.contains("namespace radinvfx.blood"));assert!(BLOOD_KERNEL_SOURCE.contains("radinvfx_blood_smooth_min"));}
 #[test]fn sdf_signs_are_consistent(){let s=Shape::Ellipsoid{radius:[1.0;3]};assert!(distance(s,[0.0;3])<0.0);assert!(distance(s,[2.0,0.0,0.0])>0.0);}
}
