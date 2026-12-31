use eframe::egui;
use crate::{mcp,mesh,scene::Scene,viewport::{self,ViewCamera}};
#[derive(Clone,Copy,PartialEq,Eq)]enum CreateTab{Geometry,Modeling,Rig,Material,Vfx,Sfx,Animation,Environment}
pub struct RadinApp{scene:Scene,selected:Option<u64>,create_open:bool,tab:CreateTab,status:String,camera:ViewCamera,undo:Vec<Scene>,redo:Vec<Scene>}
impl RadinApp{
 pub fn new(_: &eframe::CreationContext<'_>)->Self{Self{scene:Scene::default(),selected:None,create_open:false,tab:CreateTab::Geometry,status:"Native Rust editor ready".into(),camera:ViewCamera::default(),undo:Vec::new(),redo:Vec::new()}}
 fn checkpoint(&mut self){self.undo.push(self.scene.clone());if self.undo.len()>64{self.undo.remove(0);}self.redo.clear();}
 fn add_primitive(&mut self,kind:&str,name:&str){self.checkpoint();let id=self.scene.create_primitive(kind,name,24);self.selected=Some(id);self.status=format!("Mesh created · {name} · #{id}");}
 fn add_blood_mesh(&mut self,shape:crate::blood::Shape,name:&str){match crate::blood::mesh_from_shape(shape,28){Ok(geometry)=>{self.checkpoint();let id=self.scene.create_mesh("BloodSdfMesh",name,geometry);self.selected=Some(id);self.status=format!("Blood SDF mesh generated · #{id}");},Err(e)=>self.status=format!("Blood SDF failed: {e}")}}\n fn undo(&mut self){if let Some(prev)=self.undo.pop(){self.redo.push(self.scene.clone());self.scene=prev;self.selected=self.selected.filter(|id|self.scene.items.iter().any(|x|x.id==*id));self.status="Undo".into();}}
 fn redo(&mut self){if let Some(next)=self.redo.pop(){self.undo.push(self.scene.clone());self.scene=next;self.selected=self.selected.filter(|id|self.scene.items.iter().any(|x|x.id==*id));self.status="Redo".into();}}
 fn save_project(&mut self){match serde_json::to_string_pretty(&self.scene){Ok(data)=>match std::fs::write("radinvfx_project.json",data){Ok(_)=>self.status="Saved radinvfx_project.json in app working directory".into(),Err(e)=>self.status=format!("Save failed: {e}")},Err(e)=>self.status=format!("Serialize failed: {e}")}}
 fn load_project(&mut self){match std::fs::read_to_string("radinvfx_project.json"){Ok(data)=>match serde_json::from_str::<Scene>(&data){Ok(scene)=>{self.checkpoint();self.scene=scene;self.selected=None;self.status="Project loaded".into()},Err(e)=>self.status=format!("Project parse failed: {e}")},Err(e)=>self.status=format!("Open failed: {e}")}}
 fn create_window(&mut self,ctx:&egui::Context){if ctx.input(|i|i.key_pressed(egui::Key::Escape)){self.create_open=false;}let mut open=self.create_open;
 egui::Window::new("CREATE WORKSPACE").id(egui::Id::new("radinvfx-create-workspace")).open(&mut open).collapsible(false).resizable(true).default_size([560.0,520.0]).show(ctx,|ui|{
  ui.horizontal_wrapped(|ui|for(label,tab)in[("GEOMETRY",CreateTab::Geometry),("MODELING",CreateTab::Modeling),("RIG",CreateTab::Rig),("MATERIAL",CreateTab::Material),("VFX",CreateTab::Vfx),("SFX",CreateTab::Sfx),("ANIMATION",CreateTab::Animation),("ENVIRONMENT",CreateTab::Environment)]{if ui.selectable_label(self.tab==tab,label).clicked(){self.tab=tab;}});
  ui.separator();egui::ScrollArea::vertical().show(ui,|ui|match self.tab{
   CreateTab::Geometry=>{ui.heading("Primitive library");ui.label("Indexed editable meshes · 24 segment default");ui.horizontal_wrapped(|ui|for(n,k)in[("Cube","Cube"),("UV Sphere","UV Sphere"),("Icosphere","Icosphere"),("Cylinder","Cylinder"),("Cone","Cone"),("Torus","Torus"),("Capsule","Capsule"),("Plane","Plane"),("Wedge","Wedge"),("Ring","Ring")]{if ui.button(n).clicked(){self.add_primitive(k,n);}});},
   CreateTab::Modeling=>{ui.heading("Mesh operations");ui.label("Operations currently implemented on indexed triangle meshes");let enabled=self.selected.and_then(|id|self.scene.items.iter().find(|x|x.id==id)).and_then(|x|x.geometry.as_ref()).is_some();ui.horizontal_wrapped(|ui|{
    if ui.add_enabled(enabled,egui::Button::new("SUBDIVIDE")).clicked(){self.checkpoint();if let Some(id)=self.selected{if let Some(g)=self.scene.get_mut(id).and_then(|x|x.geometry.as_mut()){match mesh::subdivide(g,1){Ok(())=>self.status="Subdivision complete".into(),Err(e)=>self.status=e}}}}
    if ui.add_enabled(enabled,egui::Button::new("FLIP NORMALS")).clicked(){self.checkpoint();if let Some(g)=self.selected.and_then(|id|self.scene.get_mut(id)).and_then(|x|x.geometry.as_mut()){mesh::flip_winding(g);self.status="Triangle winding flipped".into();}}
    if ui.add_enabled(enabled,egui::Button::new("RECALCULATE NORMALS")).clicked(){self.checkpoint();if let Some(g)=self.selected.and_then(|id|self.scene.get_mut(id)).and_then(|x|x.geometry.as_mut()){mesh::recalculate_normals(g);self.status="Vertex normals recalculated".into();}}
   });ui.add_enabled(false,egui::Button::new("EXTRUDE / BEVEL / LOOP CUT / BRIDGE / UV / SCULPT"));ui.horizontal_wrapped(|ui|{
    if ui.button("BLOOD · ORGANIC CREATURE").clicked(){self.add_blood_mesh(crate::blood::Shape::Ellipsoid{radius:[0.72,0.9,0.62]},"Blood Creature");}
    if ui.button("BLOOD · TENTACLE").clicked(){self.add_blood_mesh(crate::blood::Shape::Capsule{a:[0.0,-0.65,0.0],b:[0.0,0.65,0.0],radius:0.28},"Blood Tentacle");}
    if ui.button("BLOOD · ROUNDED ARMOR").clicked(){self.add_blood_mesh(crate::blood::Shape::RoundedBox{half:[0.58,0.42,0.24],radius:0.18},"Blood Armor");}
    if ui.button("BLOOD · TORUS").clicked(){self.add_blood_mesh(crate::blood::Shape::Torus{major:0.58,minor:0.19},"Blood Ring");}
   });},
   CreateTab::Rig=>{ui.heading("Rigging");ui.label("Rig data model and skin deformation are not connected yet.");for n in["Humanoid Rig","Creature Rig","Quadruped Rig","Tentacle Chain","Auto Weights","Weight Paint","Mirror Weights","IK Chain"]{ui.add_enabled(false,egui::Button::new(n));}},
   CreateTab::Material=>{ui.heading("PBR material authoring");ui.label("Material UI is reserved; shader-backed material rendering is not connected yet.");for n in["Base Color","Metallic","Roughness","IOR","Transmission","Clearcoat","Emission","Normal Map","ORM Map","Layered Material"]{ui.add_enabled(false,egui::Button::new(n));}},
   CreateTab::Vfx=>{ui.heading("Visual effects");ui.label("Particle simulation and render graph are not connected yet.");for n in["Particle System","Mesh Trail","Beam","Ribbon","Shockwave","Volumetric Fog","SDF Volume","Force Field","Turbulence","Color Grading"]{ui.add_enabled(false,egui::Button::new(n));}},
   CreateTab::Sfx=>{ui.heading("Sound design");ui.label("Audio engine and spatial mixer are not connected yet.");for n in["Audio Layer","Impact","Whoosh","Ambience","Spatial Emitter","Reverb Bus","EQ","Compressor","Pitch Curve"]{ui.add_enabled(false,egui::Button::new(n));}},
   CreateTab::Animation=>{ui.heading("Animation");ui.label("Timeline and skeletal animation are not connected yet.");for n in["Animation Clip","Keyframe Track","Pose Library","Motion Path","Constraint","Bake Action","Retarget Rig"]{ui.add_enabled(false,egui::Button::new(n));}},
   CreateTab::Environment=>{ui.heading("World and lighting");ui.label("Lighting and atmosphere renderer integration pending.");for n in["Sun Light","Point Light","Spot Light","Area Light","Sky Atmosphere","Volumetric Cloud","Fog Layer","Reflection Probe","Camera"]{ui.add_enabled(false,egui::Button::new(n));}}
  });ui.separator();ui.label("Disabled tools are not yet implemented; no placeholder action is exposed as functional.");
 });self.create_open=open;}
 fn inspector(&mut self,ui:&mut egui::Ui){
  ui.heading("PROPERTIES");let Some(id)=self.selected else{ui.label("Select an object in the hierarchy.");return};
  if !self.scene.items.iter().any(|x|x.id==id){ui.label("Selection no longer exists.");return}
  let before=self.scene.clone();let mut changed=false;let mut delete=false;
  if let Some(item)=self.scene.get_mut(id){
   ui.label(format!("{}  ·  #{id}",item.kind));
   changed|=ui.text_edit_singleline(&mut item.name).changed();
   ui.separator();ui.label("TRANSFORM");
   for(i,label)in["X","Y","Z"].iter().enumerate(){ui.horizontal(|ui|{ui.label(*label);changed|=ui.add(egui::DragValue::new(&mut item.position[i]).speed(0.05).prefix("P ")).changed();});}
   ui.separator();ui.label("SCALE");
   for(i,label)in["X","Y","Z"].iter().enumerate(){ui.horizontal(|ui|{ui.label(*label);changed|=ui.add(egui::DragValue::new(&mut item.scale[i]).speed(0.02).range(0.001..=1000.0)).changed();});}
   ui.separator();ui.label("ROTATION QUATERNION");for(i,label)in["X","Y","Z","W"].iter().enumerate(){ui.horizontal(|ui|{ui.label(*label);changed|=ui.add(egui::DragValue::new(&mut item.rotation[i]).speed(0.005).range(-1.0..=1.0)).changed();});}
   if let Some(g)=&item.geometry{let stats=mesh::topology_stats(g);ui.separator();ui.label("MESH DATA");ui.label(format!("Vertices  {}",stats.vertices));ui.label(format!("Triangles {}",stats.triangles));ui.label(format!("Edges     {}",stats.edges));ui.label(format!("Boundary  {}",stats.boundary_edges));ui.label(format!("Non-manifold {}",stats.non_manifold_edges));}
   ui.separator();delete=ui.button("DELETE OBJECT").clicked();
  }
  if changed{self.undo.push(before);if self.undo.len()>64{self.undo.remove(0);}self.redo.clear();self.status="Object properties updated".into();}
  if delete{self.checkpoint();self.scene.remove(id);self.selected=None;self.status="Object deleted".into();}
 }
}
impl eframe::App for RadinApp{
 fn update(&mut self,ctx:&egui::Context,_:&mut eframe::Frame){
  if ctx.input(|i|i.modifiers.command&&i.key_pressed(egui::Key::Z)){self.undo();}
  if ctx.input(|i|i.modifiers.command&&i.modifiers.shift&&i.key_pressed(egui::Key::Z)){self.redo();}
  egui::TopBottomPanel::top("topbar").show(ctx,|ui|ui.horizontal(|ui|{
   ui.heading("radinVFX");ui.separator();
   if ui.button("＋ CREATE").clicked(){self.create_open=!self.create_open;}
   if ui.button("UNDO").clicked(){self.undo();}if ui.button("REDO").clicked(){self.redo();}
   if ui.button("SAVE").clicked(){self.save_project();}if ui.button("OPEN").clicked(){self.load_project();}
   ui.separator();ui.label("NATIVE RUST");
   ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{ui.label(&self.status);});
  }));
  egui::SidePanel::left("scene_hierarchy").resizable(true).default_width(205.0).show(ctx,|ui|{
   ui.heading("SCENE");ui.separator();
   let entries:Vec<(u64,String,String)>=self.scene.items.iter().map(|x|(x.id,x.kind.clone(),x.name.clone())).collect();
   for(id,kind,name)in entries{if ui.selectable_label(self.selected==Some(id),format!("{kind}  {name}")).clicked(){self.selected=Some(id);}}
   if self.scene.items.is_empty(){ui.label("Scene is empty.");}
  });
  egui::SidePanel::right("inspector").resizable(true).default_width(220.0).show(ctx,|ui|self.inspector(ui));
  egui::CentralPanel::default().frame(egui::Frame::NONE.inner_margin(4.0)).show(ctx,|ui|{
   ui.horizontal(|ui|{ui.label("VIEWPORT");ui.separator();ui.label("WIRE");if ui.button("FRAME ALL").clicked(){self.camera=ViewCamera::default();}});
   viewport::draw(ui,&self.scene,self.selected,&mut self.camera);
  });
  egui::TopBottomPanel::bottom("status").show(ctx,|ui|ui.horizontal(|ui|{
   ui.label(format!("{} OBJECTS",self.scene.items.len()));ui.separator();
   ui.label(format!("UNDO {}",self.undo.len()));ui.separator();ui.label("ESC closes Create · drag viewport to orbit · scroll to zoom");
  }));
  if self.create_open{self.create_window(ctx);}
  let _=mcp::TOOL_NAMES;
 }
}
