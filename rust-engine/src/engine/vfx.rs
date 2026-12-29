use super::mesh::Vec3;
use serde::{Deserialize,Serialize};
use std::f32::consts::TAU;

#[derive(Clone,Copy,Debug,Serialize,Deserialize,PartialEq)]
#[serde(rename_all="snake_case")]
pub enum Look{Soft,Spark,Smoke,Flame,Star,Ring,Square}
impl Default for Look{fn default()->Self{Self::Soft}}
#[derive(Clone,Copy,Debug,Serialize,Deserialize,PartialEq)]
#[serde(rename_all="snake_case")]
pub enum Source{Point,Disc,Ring,Ball,Box}
impl Default for Source{fn default()->Self{Self::Point}}
#[derive(Clone,Debug,Serialize,Deserialize)]
#[serde(default)]
pub struct Layer{
 pub name:String,pub enabled:bool,pub look:Look,pub source:Source,pub area:Vec3,
 pub rate:f32,pub burst:u32,pub delay:f32,pub life:[f32;2],pub speed:[f32;2],
 pub spread:f32,pub gravity:f32,pub drag:f32,pub swirl:f32,pub spin:f32,pub stretch:f32,
 pub size:[f32;3],pub colors:[[f32;3];3],pub opacity:[f32;3],pub glow:f32,pub vary:f32,
}
impl Default for Layer{fn default()->Self{Self{name:"Particles".into(),enabled:true,look:Look::Soft,source:Source::Point,area:Vec3::new(0.5,0.5,0.5),rate:30.,burst:0,delay:0.,life:[1.,1.5],speed:[1.,1.5],spread:20.,gravity:0.,drag:0.,swirl:0.,spin:0.,stretch:0.,size:[0.2,0.2,0.1],colors:[[1.;3];3],opacity:[1.,1.,0.],glow:0.,vary:0.}}}
#[derive(Clone,Debug,Serialize,Deserialize,Default)]
#[serde(default)]
pub struct Effect{pub name:String,pub length:f32,pub layers:Vec<Layer>}
#[derive(Clone,Debug,Serialize,Deserialize)]
pub struct Particle{pub position:Vec3,pub velocity:Vec3,pub size:f32,pub color:[f32;4],pub rotation:f32,pub look:Look,pub glow:f32,pub stretch:f32,pub seed:f32}
fn clamp(v:f32,a:f32,b:f32)->f32{if v.is_finite(){v.clamp(a,b)}else{a}}
fn hash(mut x:u32)->f32{x^=x<<13;x^=x>>17;x^=x<<5;(x as f32)/(u32::MAX as f32)}
fn curve(v:[f32;3],t:f32)->f32{if t<0.5{v[0]+(v[1]-v[0])*t*2.}else{v[1]+(v[2]-v[1])*(t*2.-1.)}}
fn rgb(a:[f32;3],b:[f32;3],t:f32)->[f32;3]{[0,1,2].map(|i|a[i]+(b[i]-a[i])*t)}
impl Layer{
 pub fn limit(&mut self){
  self.name=self.name.chars().filter(|c|!c.is_control()).take(40).collect();if self.name.is_empty(){self.name="Particles".into()}
  self.area=Vec3::new(clamp(self.area.x(),0.,500.),clamp(self.area.y(),0.,500.),clamp(self.area.z(),0.,500.));
  self.rate=clamp(self.rate,0.,500.);self.burst=self.burst.min(1000);self.delay=clamp(self.delay,0.,30.);
  self.life=[clamp(self.life[0],0.05,20.),clamp(self.life[1],0.05,20.)];self.life.sort_by(f32::total_cmp);
  self.speed=[clamp(self.speed[0],0.,500.),clamp(self.speed[1],0.,500.)];self.speed.sort_by(f32::total_cmp);
  self.spread=clamp(self.spread,0.,180.);self.gravity=clamp(self.gravity,-200.,200.);self.drag=clamp(self.drag,0.,20.);self.swirl=clamp(self.swirl,0.,50.);self.spin=clamp(self.spin,-1440.,1440.);self.stretch=clamp(self.stretch,0.,20.);self.glow=clamp(self.glow,0.,1.);self.vary=clamp(self.vary,0.,1.);
  for i in 0.0.3{self.size[i]=clamp(self.size[i],0.,100.);self.opacity[i]=clamp(self.opacity[i],0.,1.);for c in 0.0.3{self.colors[i][c]=clamp(self.colors[i][c],0.,1.)}}
 }
 fn one(&self,index:u32,salt:u32,age:f32,seed:u32)->Option<Particle>{
  let r=|n:u32|hash(index.wrapping_mul(747796405).wrapping_add(n.wrapping_mul(2891336453)).wrapping_add(salt.wrapping_mul(277803737)));
  let life=self.life[0]+(self.life[1]-self.life[0])*r(0);if age<0.||age>=life{return None}let u=age/life;
  let angle=r(1)*TAU;let h=self.area*0.5;
  let start=match self.source{Source::Point=>Vec3::ZERO,Source::Disc=>Vec3::new(angle.cos()*r(2).sqrt(),angle.sin()*r(2).sqrt(),0.).component_mul(h),Source::Ring=>Vec3::new(angle.cos(),angle.sin(),0.).component_mul(h),Source::Ball=>{let z=r(2)*2.-1.;let q=(1.-z*z).max(0.).sqrt();Vec3::new(angle.cos()*q,angle.sin()*q,z).component_mul(h)*r(3).cbrt()},Source::Box=>Vec3::new((r(1)*2.-1.)*h.x(),(r(2)*2.-1.)*h.y(),(r(3)*2.-1.)*h.z())};
  let cos_min=self.spread.to_radians().cos();let z=1.-r(4)*(1.-cos_min);let q=(1.-z*z).max(0.).sqrt();let a=r(5)*TAU;let speed=self.speed[0]+(self.speed[1]-self.speed[0])*r(6);let v=Vec3::new(a.cos()*q,a.sin()*q,z)*speed;
  let d=self.drag;let e=if d<1e-4{age}else{(1.-(-d*age).exp())/d};let gravity=if d<1e-4{0.5*self.gravity*age*age}else{self.gravity*(age-e)/d};
  let wob=Vec3::new((age*2.3+r(7)*TAU).sin(),(age*1.9+r(8)*TAU).sin(),(age*1.5+r(9)*TAU).sin())*self.swirl*0.08;
  let pos=start+v*e+wob+Vec3::new(0.,0.,gravity);
  let vel=v*(-d*age).exp()+Vec3::new(0.,0.,self.gravity*e)+wob;
  let color=rgb(self.colors[0],self.colors[1],(u*2.).min(1.));let color=if u>0.5{rgb(self.colors[1],self.colors[2],(u-0.5)*2.)}else{color};
  let variation=(r(10)-0.5)*self.vary*0.12;let color=color.map(|c|clamp(c+variation,0.,1.));
  Some(Particle{position:pos,velocity:vel,size:curve(self.size,u)*(0.8+0.4*r(11)),color:[color[0],color[1],color[2],curve(self.opacity,u)],rotation:r(12)*TAU+self.spin.to_radians()*age,look:self.look,glow:self.glow,stretch:self.stretch,seed:r(13)+seed as f32*1e-9})
 }
}
impl Effect{
 pub const PRESETS:&'static[&'static str]=&["Fire","Smoke","Explosion","Sparks","Magic","Portal","Aura","Fountain","Rain","Snow","Fireflies","Confetti"];
 pub fn limit(&mut self){self.length=clamp(self.length,0.2,60.);self.layers.truncate(8);for l in &mut self.layers{l.limit()}}
 pub fn validate(&self)->Vec<String>{let mut errors=Vec::new();if !self.length.is_finite()||!(0.2..=60.).contains(&self.length){errors.push("Effect length must be between 0.2 and 60 seconds".into())}if self.layers.len()>8{errors.push("An effect can contain at most 8 layers".into())}for(i,l)in self.layers.iter().enumerate(){if l.life[0]<=0.||l.life[1]<l.life[0]{errors.push(format!("Layer {} has an invalid lifetime range",i+1))}if l.rate<0.||l.rate>500.||l.burst>1000{errors.push(format!("Layer {} exceeds emission limits",i+1))}}errors}
 pub fn sample(&self,time:f32,origin:Vec3,seed:u32)->Vec<Particle>{
  let mut out=Vec::new();if !time.is_finite()||time<0.{return out}
  for(li,l)in self.layers.iter().enumerate(){if !l.enabled{continue}let salt=li as u32+seed.wrapping_mul(31);let max_live=((l.rate*l.life[1]).ceil()as usize+l.burst as usize).min(1500);
   if l.rate>0.{let last=(time*l.rate).floor()as i64;let first=(((time-l.life[1])*l.rate).ceil()as i64).max(0).max(last-max_live as i64);for n in first..=last{let age=time-n as f32/l.rate;if let Some(mut p)=l.one(n as u32,salt,age,seed){p.position=p.position+origin;out.push(p)}}}
   if l.burst>0{let t=time-l.delay;if t>=0.{let cycle=(t/self.length).floor()as u32;let age=t-cycle as f32*self.length;for i in 0..l.burst.min(1500){if let Some(mut p)=l.one(cycle.wrapping_mul(4099).wrapping_add(i).wrapping_add(1<<30),salt,age,seed){p.position=p.position+origin;out.push(p)}}}}
  }out.truncate(8*1500);out
 }
 pub fn preset(name:&str)->Option<Self>{
  let colors=|a:&str,b:&str,c:&str|[parse(a),parse(b),parse(c)];
  let mut effect=match name.to_lowercase().as_str(){
   "fire"=>Self{name:"Fire".into(),length:3.,layers:vec![
    Layer{name:"Smoke".into(),look:Look::Smoke,source:Source::Disc,area:Vec3::new(0.5,0.5,0.),rate:12.,life:[2.,3.],speed:[0.9,1.3],spread:10.,swirl:0.7,spin:25.,size:[0.5,1.1,1.7],colors:colors("#2A2522","#3A3835","#4A4A4C"),opacity:[0.,0.28,0.],..Default::default()},
    Layer{name:"Flames".into(),look:Look::Flame,source:Source::Disc,area:Vec3::new(0.7,0.7,0.),rate:60.,life:[0.6,1.1],speed:[1.3,2.1],spread:9.,swirl:0.35,size:[0.75,0.65,0.12],colors:colors("#FFC64A","#FF7A1A","#C22A08"),opacity:[0.,0.75,0.],glow:0.85,..Default::default()},
    Layer{name:"Embers".into(),look:Look::Spark,source:Source::Disc,area:Vec3::new(0.6,0.6,0.),rate:14.,life:[1.,1.9],speed:[1.5,2.8],spread:16.,swirl:1.4,stretch:0.6,size:[0.06,0.05,0.02],colors:colors("#FFE08A","#FF9A3C","#FF4A12"),opacity:[1.,1.,0.],glow:1.,..Default::default()}]},
   "smoke"=>Self{name:"Smoke".into(),length:4.,layers:vec![Layer{name:"Smoke".into(),look:Look::Smoke,source:Source::Disc,area:Vec3::new(0.5,0.5,0.),rate:22.,life:[2.5,4.],speed:[0.9,1.4],spread:10.,drag:0.15,swirl:0.8,spin:18.,size:[0.4,1.3,2.2],colors:colors("#8A8A8E","#77777C","#626268"),opacity:[0.,0.42,0.],..Default::default()}]},
   "explosion"=>Self{name:"Explosion".into(),length:2.5,layers:vec![
    Layer{name:"Smoke".into(),look:Look::Smoke,source:Source::Ball,area:Vec3::new(0.8,0.8,0.8),burst:40,delay:0.05,life:[1.2,2.2],speed:[1.5,5.],spread:180.,gravity:-0.7,drag:2.6,spin:30.,size:[0.7,2.,2.6],colors:colors("#5A4030","#3A3634","#2C2C2E"),opacity:[0.7,0.45,0.],..Default::default()},
    Layer{name:"Fireball".into(),look:Look::Flame,source:Source::Ball,area:Vec3::new(0.5,0.5,0.5),burst:60,life:[0.35,0.8],speed:[2.,8.],spread:180.,drag:4.,spin:60.,size:[0.7,1.5,0.5],colors:colors("#FFF0B0","#FF8A20","#B02406"),opacity:[1.,0.8,0.],glow:0.9,..Default::default()},
    Layer{name:"Sparks".into(),look:Look::Spark,burst:90,life:[0.6,1.4],speed:[6.,14.],spread:180.,gravity:9.,drag:1.,stretch:1.2,size:[0.09,0.07,0.02],colors:colors("#FFFFFF","#FFC04A","#FF5A14"),opacity:[1.,1.,0.],glow:1.,..Default::default()}]},
   "sparks"=>Self{name:"Sparks".into(),length:1.5,layers:vec![Layer{name:"Sparks".into(),look:Look::Spark,rate:20.,burst:45,life:[0.5,1.1],speed:[3.,7.],spread:40.,gravity:9.8,stretch:1.3,size:[0.07,0.06,0.02],colors:colors("#FFFFFF","#FFC860","#FF6A1A"),opacity:[1.,1.,0.],glow:1.,..Default::default()}]},
   "magic"=>Self{name:"Magic".into(),length:3.,layers:vec![Layer{name:"Haze".into(),source:Source::Ball,area:Vec3::new(1.,1.,1.),rate:30.,life:[1.,1.8],speed:[0.1,0.5],spread:180.,gravity:-0.5,swirl:1.2,size:[0.1,0.45,0.1],colors:colors("#5A6CFF","#A04AFF","#3A1A9A"),opacity:[0.,0.35,0.],glow:1.,..Default::default()},Layer{name:"Glints".into(),look:Look::Star,source:Source::Ball,area:Vec3::new(1.4,1.4,1.4),rate:38.,life:[0.7,1.6],speed:[0.1,0.5],spread:180.,gravity:-0.7,swirl:1.6,spin:70.,size:[0.,0.26,0.],colors:colors("#FFFFFF","#9CC4FF","#B06CFF"),opacity:[1.,1.,0.],glow:1.,vary:0.12,..Default::default()}]},
   "portal"=>Self{name:"Portal".into(),length:3.,layers:vec![Layer{name:"Rim".into(),look:Look::Soft,source:Source::Ring,area:Vec3::new(2.6,2.6,0.),rate:130.,life:[0.6,1.1],speed:[0.1,0.5],spread:60.,swirl:0.6,size:[0.4,0.3,0.05],colors:colors("#B8F0FF","#2AA8FF","#2040E0"),opacity:[0.,0.7,0.],glow:1.,..Default::default()},Layer{name:"Surface".into(),look:Look::Smoke,source:Source::Disc,area:Vec3::new(2.2,2.2,0.),rate:26.,life:[1.2,2.],speed:[0.,0.1],spread:90.,swirl:0.5,spin:90.,size:[0.6,1.2,0.6],colors:colors("#1A50C0","#3080FF","#102880"),opacity:[0.,0.3,0.],glow:0.9,..Default::default()},Layer{name:"Sparks".into(),look:Look::Spark,source:Source::Ring,area:Vec3::new(2.6,2.6,0.),rate:26.,life:[0.7,1.5],speed:[0.8,2.],spread:35.,swirl:1.,stretch:0.8,size:[0.07,0.06,0.],colors:colors("#FFFFFF","#80D8FF","#3060FF"),opacity:[1.,1.,0.],glow:1.,..Default::default()}]},
   "aura"=>Self{name:"Aura".into(),length:3.,layers:vec![Layer{name:"Energy".into(),look:Look::Flame,source:Source::Ring,area:Vec3::new(1.7,1.7,0.),rate:170.,life:[0.7,1.2],speed:[1.5,2.6],spread:4.,size:[0.55,0.45,0.1],colors:colors("#FFF6B0","#FFC52A","#FF7A00"),opacity:[0.,0.5,0.],glow:1.,..Default::default()},Layer{name:"Streaks".into(),look:Look::Spark,source:Source::Disc,area:Vec3::new(2.,2.,0.),rate:22.,life:[0.8,1.5],speed:[1.5,3.5],spread:3.,stretch:1.4,size:[0.06,0.06,0.],colors:colors("#FFFFFF","#FFE890","#FFB020"),opacity:[1.,1.,0.],glow:1.,..Default::default()}]},
   "fountain"=>Self{name:"Fountain".into(),length:3.,layers:vec![Layer{name:"Water".into(),rate:220.,life:[1.2,1.5],speed:[6.,7.],spread:9.,gravity:9.8,stretch:0.7,size:[0.1,0.13,0.16],colors:colors("#E8F8FF","#9CD4F8","#6CB4E8"),opacity:[0.9,0.75,0.2],glow:0.25,..Default::default()}]},
   "rain"=>Self{name:"Rain".into(),length:3.,layers:vec![Layer{name:"Rain".into(),look:Look::Spark,source:Source::Box,area:Vec3::new(8.,8.,0.5),rate:480.,life:[0.65,0.7],speed:[0.,0.],gravity:22.,stretch:3.,size:[0.08,0.08,0.08],colors:colors("#C8DCF0","#C8DCF0","#C8DCF0"),opacity:[0.2,0.65,0.65],..Default::default()}]},
   "snow"=>Self{name:"Snow".into(),length:4.,layers:vec![Layer{name:"Snow".into(),source:Source::Box,area:Vec3::new(8.,8.,0.5),rate:160.,life:[5.,7.],speed:[0.,0.1],spread:180.,gravity:1.1,drag:1.4,swirl:1.5,size:[0.17,0.17,0.15],colors:colors("#FFFFFF","#FFFFFF","#E8F0FF"),opacity:[0.,0.95,0.],..Default::default()}]},
   "fireflies"=>Self{name:"Fireflies".into(),length:4.,layers:vec![Layer{name:"Fireflies".into(),source:Source::Box,area:Vec3::new(5.,5.,1.6),rate:9.,life:[3.,5.],speed:[0.05,0.2],spread:180.,gravity:-0.0,swirl:2.6,size:[0.05,0.16,0.05],colors:colors("#F4FF8A","#C8FF4A","#7ACF20"),opacity:[0.,1.,0.],glow:1.,..Default::default()}]},
   "confetti"=>Self{name:"Confetti".into(),length:3.,layers:vec![Layer{name:"Confetti".into(),look:Look::Square,burst:140,life:[2.,3.],speed:[6.,10.],spread:28.,gravity:5.,drag:1.3,swirl:1.6,spin:320.,size:[0.12,0.12,0.1],colors:colors("#F05A5A","#F05A5A","#F05A5A"),opacity:[1.,1.,0.],vary:1.,..Default::default()}]},
   _=>return None
  };effect.limit();Some(effect)
 }
}
fn parse(s:&str)->[f32;3]{let n=u32::from_str_radix(s.trim_start_matches('#'),16).unwrap_or(0);[16,8,0].map(|i|((n>>i)&255)as f32/255.)}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn every_preset_has_valid_layers_and_generates_particles(){for name in Effect::PRESETS{let e=Effect::preset(name).unwrap();assert!(e.validate().is_empty(),"{name}: {:?}",e.validate());let p=e.sample(0.5,Vec3::ZERO,17);assert!(!p.is_empty(),"{name} produced no particles");assert!(p.iter().all(|x|x.position.finite()&&x.velocity.finite()&&x.size.is_finite()))}}
 #[test]fn effect_sampling_is_deterministic_for_a_fixed_clock(){let e=Effect::preset("Explosion").unwrap();let a=e.sample(0.5,Vec3::new(1.,2.,3.),42);let b=e.sample(0.5,Vec3::new(1.,2.,3.),42);assert_eq!(a.len(),b.len());for(x,y)in a.iter().zip(b.iter()){assert_eq!(x.position,y.position)}}
 #[test]fn layer_limits_prevent_unbounded_particle_counts(){let mut l=Layer::default();l.rate=100000.;l.life=[-1.,1000.];l.burst=100000; l.limit();assert_eq!(l.rate,500.);assert_eq!(l.life,[0.05,20.]);assert_eq!(l.burst,1000)}
}