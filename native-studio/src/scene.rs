use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SceneItem {
    pub id: u64, pub name: String, pub kind: String,
    pub position: [f32; 3], pub rotation: [f32; 4], pub scale: [f32; 3],
    pub properties: Value, pub geometry: Option<crate::mesh::MeshData>,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Scene { pub items: Vec<SceneItem>, #[serde(default)] next_id: u64 }

impl Scene {
    pub fn create(&mut self, kind: &str, name: impl Into<String>) -> u64 {
        self.next_id = self.next_id.max(1).max(self.items.iter().map(|item| item.id.saturating_add(1)).max().unwrap_or(1));
        let id = self.next_id; self.next_id += 1;
        self.items.push(SceneItem { id, name:name.into(), kind:kind.into(),
            position:[0.0;3], rotation:[0.0,0.0,0.0,1.0], scale:[1.0;3], properties:json!({}), geometry:None });
        id
    }
    pub fn create_primitive(&mut self, kind:&str, name:impl Into<String>, detail:usize)->u64 { let id=self.create("Mesh",name); if let Some(item)=self.get_mut(id){item.geometry=Some(crate::mesh::primitive(kind,detail));item.properties=json!({"primitive":kind,"detail":detail});} id }
    pub fn create_mesh(&mut self,kind:&str,name:impl Into<String>,geometry:crate::mesh::MeshData)->u64{let id=self.create(kind,name);if let Some(item)=self.get_mut(id){item.geometry=Some(geometry);}id}
    pub fn get_mut(&mut self,id:u64)->Option<&mut SceneItem>{self.items.iter_mut().find(|x|x.id==id)}
    pub fn remove(&mut self,id:u64)->bool{let n=self.items.len();self.items.retain(|x|x.id!=id);n!=self.items.len()}
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn ids_are_unique_and_delete_is_exact(){let mut s=Scene::default();let a=s.create("Mesh","A");let b=s.create("Light","B");assert_ne!(a,b);assert!(s.remove(a));assert_eq!(s.items[0].id,b);}
 #[test] fn old_project_without_next_id_loads_and_allocates_a_fresh_id(){let mut s:Scene=serde_json::from_value(serde_json::json!({"items":[{"id":7,"name":"Legacy","kind":"Mesh","position":[0,0,0],"rotation":[0,0,0,1],"scale":[1,1,1],"properties":{},"geometry":null}]})).unwrap();let next=s.create("Mesh","New");assert_eq!(next,8);assert_ne!(next,s.items[0].id);}
}
