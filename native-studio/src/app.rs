use eframe::egui;
use crate::{mcp,scene::Scene};
#[derive(Clone,Copy,PartialEq,Eq)]enum CreateTab{Geometry,Modeling,Rig,Material,Vfx,Sfx,Animation,Environment}
pub struct RadinApp{scene:Scene,selected:Option<u64>,create_open:bool,tab:CreateTab,status:String}
impl RadinApp{
 pub fn new(_: &eframe::CreationContext<'_>)->Self{Self{scene:Scene::default(),selected:None,create_open:false,tab:CreateTab::Geometry,status:"Native Rust viewport ready".into()}}
 fn add(&mut self,kind:&str,name:&str){let id=self.scene.create(kind,name);self.selected=Some(id);self.status=format!("Created {name} · #{id}");}
 fn add_primitive(&mut self,kind:&str,name:&str){let id=self.scene.create_primitive(kind,name,24);self.selected=Some(id);self.status=format!("Generated indexed mesh {name} · #{}",id);}
 fn create_window(&mut self,ctx:&egui::Context){if ctx.input(|i|i.key_pressed(egui::Key::Escape)){self.create_open=false;}let mut open=self.create_open;
 egui::Window::new("CREATE WORKSPACE").id(egui::Id::new("radinvfx-create-workspace")).open(&mut open).collapsible(false).resizable(true).default_size([560.0,520.0]).show(ctx,|ui|{
  ui.horizontal_wrapped(|ui|for(label,tab)in[("GEOMETRY",CreateTab::Geometry),("MODELING",CreateTab::Modeling),("RIG",CreateTab::Rig),("MATERIAL",CreateTab::Material),("VFX",CreateTab::Vfx),("SFX",CreateTab::Sfx),("ANIMATION",CreateTab::Animation),("ENVIRONMENT",CreateTab::Environment)]{if ui.selectable_label(self.tab==tab,label).clicked(){self.tab=tab;}});
  ui.separator();egui::ScrollArea::vertical().show(ui,|ui|match self.tab{
   CreateTab::Geometry=>{ui.heading("Primitive library");ui.label("Editable geometry · local transforms · procedural source");ui.horizontal_wrapped(|ui|for(n,k)in[("Cube","Part"),("UV Sphere","Sphere"),("Icosphere","Icosphere"),("Cylinder","Cylinder"),("Cone","Cone"),("Torus","Torus"),("Capsule","Capsule"),("Plane","Plane"),("Wedge","Wedge"),("Ring","Ring")]{if ui.button(n).clicked(){self.add_primitive(k,n);}});},
   CreateTab::Modeling=>{ui.heading("Mesh production");ui.label("Topology-aware modeling and Blood SDF remeshing");ui.horizontal_wrapped(|ui|for n in["Extrude","Inset","Bevel","Loop Cut","Bridge Loops","Dissolve","Subdivide","Voxel Remesh","Sculpt","UV Unwrap","Texture Paint"]{if ui.button(n).clicked(){self.status=format!("{n}: awaiting selected mesh");}});if ui.button("Blood · Organic SDF Mesh").clicked(){self.status="Blood SDF preview kernel is embedded; meshing/export integration is next".into();}},
   CreateTab::Rig=>{ui.heading("Character rigging");ui.horizontal_wrapped(|ui|for n in["Humanoid Rig","Creature Rig","Quadruped Rig","Tentacle Chain","Auto Weights","Weight Paint","Mirror Weights","IK Chain"]{if ui.button(n).clicked(){self.status=format!("{n}: select a mesh");}});},
   CreateTab::Material=>{ui.heading("Surface authoring");ui.horizontal_wrapped(|ui|for n in["PBR","Metal","Glass","Ceramic","Rubber","Neon","Hologram","Subsurface","Layered Material"]{if ui.button(n).clicked(){self.status=format!("Material preset: {n}");}});ui.label("Base color · Metallic · Roughness · IOR · Transmission · Clearcoat · Emission · Normal / ORM maps");},
   CreateTab::Vfx=>{ui.heading("Visual effects");ui.horizontal_wrapped(|ui|for n in["Particle System","Mesh Trail","Beam","Ribbon","Shockwave","Volumetric Fog","SDF Volume","Force Field","Turbulence","Color Grading"]{if ui.button(n).clicked(){self.add("VfxNode",n);}});},
   CreateTab::Sfx=>{ui.heading("Sound design");ui.horizontal_wrapped(|ui|for n in["Audio Layer","Impact","Whoosh","Ambience","Spatial Emitter","Reverb Bus","EQ","Compressor","Pitch Curve"]{if ui.button(n).clicked(){self.add("SfxLayer",n);}});},
   CreateTab::Animation=>{ui.heading("Animation system");ui.horizontal_wrapped(|ui|for n in["Animation Clip","Keyframe Track","Pose Library","Motion Path","Constraint","Bake Action","Retarget Rig"]{if ui.button(n).clicked(){self.add("Animation",n);}});ui.label("Timeline · Dope Sheet · Graph Editor · interpolation curves · markers · event tracks");},
   CreateTab::Environment=>{ui.heading("World and lighting");ui.horizontal_wrapped(|ui|for n in["Sun Light","Point Light","Spot Light","Area Light","Sky Atmosphere","Volumetric Cloud","Fog Layer","Reflection Probe","Camera"]{if ui.button(n).clicked(){self.add("Environment",n);}});}
  });ui.separator();ui.label("All categories share one scene graph and AI command surface.");
 });self.create_open=open;}
}
impl eframe::App for RadinApp{
 fn update(&mut self,ctx:&egui::Context,_:&mut eframe::Frame){
  egui::TopBottomPanel::top("topbar").show(ctx,|ui|ui.horizontal(|ui|{ui.heading("radinVFX");ui.separator();if ui.button("＋ CREATE").clicked(){self.create_open=true;}ui.label("NATIVE / RUST");ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{ui.label(&self.status);});}));
  egui::SidePanel::left("scene_hierarchy").resizable(true).default_width(210.0).show(ctx,|ui|{ui.heading("SCENE");for item in &self.scene.items{if ui.selectable_label(self.selected==Some(item.id),format!("{}  {}",item.kind,item.name)).clicked(){self.selected=Some(item.id);}}});
  egui::CentralPanel::default().show(ctx,|ui|ui.centered_and_justified(|ui|ui.vertical_centered(|ui|{ui.heading("3D VIEWPORT");ui.label("Native renderer integration point · live scene graph");ui.label(format!("{} scene objects",self.scene.items.len()));if ui.button("Open Create Workspace").clicked(){self.create_open=true;}})));
  egui::TopBottomPanel::bottom("status").show(ctx,|ui|ui.horizontal(|ui|{ui.label("SCENE");ui.separator();ui.label(format!("{} objects",self.scene.items.len()));ui.separator();ui.label("ESC closes Create");}));
  if self.create_open{self.create_window(ctx);}let _=mcp::TOOL_NAMES;
 }
}
