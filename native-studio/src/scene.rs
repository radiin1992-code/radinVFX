use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SceneItem {
    pub id: u64, pub name: String, pub kind: String,
    pub position: [f32; 3], pub rotation: [f32; 4], pub scale: [f32; 3],
    pub properties: Value,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Scene { pub items: Vec<SceneItem>, next_id: u64 }

impl Scene {
    pub fn create(&mut self, kind: &str, name: impl Into<String>) -> u64 {
        self.next_id = self.next_id.max(1);
        let id = self.next_id; self.next_id += 1;
        self.items.push(SceneItem { id, name:name.into(), kind:kind.into(),
            position:[0.0;3], rotation:[0.0,0.0,0.0,1.0], scale:[1.0;3], properties:json!({}) });
        id
    }
    pub fn get_mut(&mut self,id:u64)->Option<&mut SceneItem>{self.items.iter_mut().find(|x|x.id==id)}
    pub fn remove(&mut self,id:u64)->bool{let n=self.items.len();self.items.retain(|x|x.id!=id);n!=self.items.len()}
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn ids_are_unique_and_delete_is_exact(){let mut s=Scene::default();let a=s.create("Mesh","A");let b=s.create("Light","B");assert_ne!(a,b);assert!(s.remove(a));assert_eq!(s.items[0].id,b);}
}
