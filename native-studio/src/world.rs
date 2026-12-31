use serde::{Deserialize,Serialize};
#[derive(Clone,Debug,Serialize,Deserialize,PartialEq)]
pub struct WorldSettings{
 pub background:[u8;3],pub grid:[u8;3],pub ambient:f32,pub key_light:f32,pub fog_enabled:bool,pub fog_color:[u8;3],pub fog_start:f32,pub fog_end:f32,pub exposure:f32,pub bloom_enabled:bool,pub bloom_strength:f32,
}
impl Default for WorldSettings{fn default()->Self{Self{background:[8,12,18],grid:[27,37,49],ambient:0.28,key_light:0.72,fog_enabled:false,fog_color:[80,100,130],fog_start:8.0,fog_end:28.0,exposure:1.0,bloom_enabled:false,bloom_strength:0.25}}}
