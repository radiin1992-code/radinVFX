use serde::{Deserialize,Serialize};
#[derive(Clone,Copy,Debug,Serialize,Deserialize,PartialEq)]
pub enum Waveform{Sine,Square,Saw,Triangle,Noise}
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct SoundLayer{pub name:String,pub waveform:Waveform,pub frequency:f32,pub end_frequency:f32,pub gain:f32,pub pan:f32,pub attack:f32,pub decay:f32,pub sustain:f32,pub release:f32,pub duration:f32,pub enabled:bool}
impl Default for SoundLayer{fn default()->Self{Self{name:"Oscillator".into(),waveform:Waveform::Sine,frequency:440.0,end_frequency:220.0,gain:0.35,pan:0.0,attack:0.01,decay:0.12,sustain:0.65,release:0.2,duration:1.0,enabled:true}}}
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct SoundDesign{pub name:String,pub sample_rate:u32,pub master_gain:f32,pub layers:Vec<SoundLayer>}
impl Default for SoundDesign{fn default()->Self{Self{name:"New Sound".into(),sample_rate:44100,master_gain:0.8,layers:vec![SoundLayer::default()]}}}
fn noise(seed:&mut u64)->f32{*seed=seed.wrapping_mul(6364136223846793005).wrapping_add(1);((*seed>>33)as u32)as f32/(u32::MAX as f32)*2.0-1.0}
impl SoundDesign{
 pub fn render_wav(&self)->Result<Vec<u8>,String>{
  let rate=self.sample_rate.clamp(8000,96000);let duration=self.layers.iter().filter(|l|l.enabled).map(|l|l.duration+l.release).fold(0.0_f32,f32::max).clamp(0.01,120.0);
  let frames=(duration*rate as f32)as usize;let data_len=frames.checked_mul(4).ok_or("audio buffer too large")?;
  if data_len>32*1024*1024{return Err("audio render exceeds 32 MiB limit".into())}
  let mut pcm=Vec::with_capacity(data_len);let mut seed=0x524144494e_u64;
  for n in 0..frames{let t=n as f32/rate as f32;let mut left=0.0;let mut right=0.0;
   for layer in self.layers.iter().filter(|l|l.enabled){
    let dur=layer.duration.max(0.001);if t>dur+layer.release{continue}
    let progress=(t/dur).clamp(0.0,1.0);let freq=layer.frequency.max(1.0)+(layer.end_frequency-layer.frequency)*progress;
    let phase=std::f32::consts::TAU*freq*t;
    let raw=match layer.waveform{Waveform::Sine=>phase.sin(),Waveform::Square=>if phase.sin()>=0.0{1.0}else{-1.0},Waveform::Saw=>2.0*(phase/std::f32::consts::TAU).fract()-1.0,Waveform::Triangle=>2.0*(2.0*(phase/std::f32::consts::TAU).fract()-1.0).abs()-1.0,Waveform::Noise=>noise(&mut seed)};
    let env=if t<layer.attack.max(0.001){t/layer.attack.max(0.001)}else if t<layer.attack+layer.decay{1.0-(1.0-layer.sustain.clamp(0.0,1.0))*((t-layer.attack)/layer.decay.max(0.001))}else if t<=dur{layer.sustain.clamp(0.0,1.0)}else{layer.sustain.clamp(0.0,1.0)*(1.0-(t-dur)/layer.release.max(0.001)).clamp(0.0,1.0)};
    let sample=raw*env*layer.gain.clamp(0.0,1.0)*self.master_gain.clamp(0.0,1.0);
    let pan=layer.pan.clamp(-1.0,1.0);left+=sample*(1.0-pan).sqrt()*0.7071068;right+=sample*(1.0+pan).sqrt()*0.7071068;
   }
   for v in [left,right]{let x=(v.tanh()*i16::MAX as f32)as i16;pcm.extend_from_slice(&x.to_le_bytes());}
  }
  let mut out=Vec::with_capacity(44+pcm.len());out.extend_from_slice(b"RIFF");out.extend_from_slice(&(36+pcm.len()as u32).to_le_bytes());out.extend_from_slice(b"WAVEfmt ");out.extend_from_slice(&16u32.to_le_bytes());out.extend_from_slice(&1u16.to_le_bytes());out.extend_from_slice(&2u16.to_le_bytes());out.extend_from_slice(&rate.to_le_bytes());out.extend_from_slice(&(rate*4).to_le_bytes());out.extend_from_slice(&4u16.to_le_bytes());out.extend_from_slice(&16u16.to_le_bytes());out.extend_from_slice(b"data");out.extend_from_slice(&(pcm.len()as u32).to_le_bytes());out.extend_from_slice(&pcm);Ok(out)
 }
}
#[cfg(test)]mod tests{use super::*;#[test]fn exports_valid_pcm_wav(){let mut d=SoundDesign::default();d.sample_rate=8000;d.layers[0].duration=0.05;let w=d.render_wav().unwrap();assert_eq!(&w[0..4],b"RIFF");assert_eq!(&w[8..12],b"WAVE");assert_eq!(&w[36..40],b"data");}#[test]fn rejects_huge_render(){let mut d=SoundDesign::default();d.layers[0].duration=120.0;d.sample_rate=96000;assert!(d.render_wav().is_err());}}
