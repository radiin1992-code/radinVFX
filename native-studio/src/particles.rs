use serde::{Deserialize,Serialize};
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct ParticleSettings{pub rate:f32,pub lifetime:f32,pub speed:f32,pub spread:f32,pub gravity:[f32;3],pub size:f32,pub looping:bool,pub seed:u64}
impl Default for ParticleSettings{fn default()->Self{Self{rate:40.0,lifetime:2.0,speed:2.0,spread:0.65,gravity:[0.0,-2.0,0.0],size:0.08,looping:true,seed:7}}}
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct Particle{pub position:[f32;3],pub velocity:[f32;3],pub age:f32,pub lifetime:f32}
#[derive(Clone,Debug,Default,Serialize,Deserialize,PartialEq)]
pub struct ParticleSystem{pub settings:ParticleSettings,pub particles:Vec<Particle>,pub elapsed:f32,pub accumulator:f32,pub running:bool,pub emitted:u64}
impl ParticleSystem{
 pub fn start(&mut self){self.running=true;}
 pub fn stop(&mut self){self.running=false;}
 pub fn clear(&mut self){self.particles.clear();self.elapsed=0.0;self.accumulator=0.0;self.emitted=0;}
 fn rand(seed:&mut u64)->f32{*seed=seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);((*seed>>40)as u32)as f32/(1u32<<24)as f32}
 pub fn update(&mut self,dt:f32){
  if !self.running||!dt.is_finite()||dt<=0.0{return}
  let dt=dt.min(0.1);self.elapsed+=dt;
  for p in &mut self.particles{p.age+=dt;for i in 0..3{p.velocity[i]+=self.settings.gravity[i]*dt;p.position[i]+=p.velocity[i]*dt;}}
  self.particles.retain(|p|p.age<p.lifetime);
  if self.settings.looping||self.elapsed<=self.settings.lifetime{
   self.accumulator+=(self.settings.rate.clamp(0.0,10000.0))*dt;
   let count=self.accumulator.floor() as usize;self.accumulator-=count as f32;
   let mut seed=self.settings.seed^self.emitted;
   for _ in 0..count.min(1000){
    let x=(Self::rand(&mut seed)*2.0-1.0)*self.settings.spread;
    let z=(Self::rand(&mut seed)*2.0-1.0)*self.settings.spread;
    let y=Self::rand(&mut seed)*self.settings.spread;
    self.particles.push(Particle{position:[0.0;3],velocity:[x*self.settings.speed,y*self.settings.speed,z*self.settings.speed],age:0.0,lifetime:self.settings.lifetime.clamp(0.01,120.0)});self.emitted+=1;
   }
  }
 }
}
#[cfg(test)]mod tests{use super::*;#[test]fn emits_and_expires_particles(){let mut p=ParticleSystem::default();p.settings.rate=20.0;p.settings.lifetime=0.05;p.start();p.update(0.1);assert_eq!(p.particles.len(),2);p.update(0.1);assert!(p.particles.is_empty());}#[test]fn stopped_system_does_not_advance(){let mut p=ParticleSystem::default();p.update(0.1);assert_eq!(p.elapsed,0.0);}}
