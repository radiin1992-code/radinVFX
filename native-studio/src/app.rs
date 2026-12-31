use eframe::egui;
use egui::{Color32, RichText, Stroke, Vec2};
use serde::{Deserialize,Serialize};
use serde_json::Value;
use std::{io::{BufRead,BufReader,Write},path::PathBuf,sync::mpsc::{self,Receiver,Sender},time::Duration};
type RpcEnvelope=(Value,Sender<Option<Value>>);
#[derive(Serialize,Deserialize)]
struct ProjectDocument{
 version:u32,
 scene:Scene,
 #[serde(default)] timeline:crate::timeline::Timeline,
 #[serde(default)] sound:crate::audio::SoundDesign,
 #[serde(default)] particles:crate::particles::ParticleSystem,
 #[serde(default)] world:crate::world::WorldSettings,
 #[serde(default)] rig:crate::rig::Rig,
}

use crate::{mcp,mesh,scene::Scene,viewport::{self,ViewCamera}};

const BG:Color32=Color32::from_rgb(10,13,19);
const PANEL:Color32=Color32::from_rgb(17,22,31);
const PANEL_2:Color32=Color32::from_rgb(23,29,41);
const LINE:Color32=Color32::from_rgb(42,52,68);
const MUTED:Color32=Color32::from_rgb(128,145,166);
const TEXT:Color32=Color32::from_rgb(226,234,244);
const MINT:Color32=Color32::from_rgb(190,245,112);
const BLUE:Color32=Color32::from_rgb(93,157,255);
const ORANGE:Color32=Color32::from_rgb(255,174,100);

#[derive(Clone,Copy,PartialEq,Eq)]
enum CreateTab{Geometry,Modeling,Rig,Material,Vfx,Sfx,Animation,Environment}
impl CreateTab{
 fn label(self)->&'static str{match self{Self::Geometry=>"01  SHAPES",Self::Modeling=>"02  MESH LAB",Self::Rig=>"03  RIG",Self::Material=>"04  SURFACE",Self::Vfx=>"05  FX LAB",Self::Sfx=>"06  SOUND",Self::Animation=>"07  MOTION",Self::Environment=>"08  WORLD"}}
}
pub struct RadinApp{
 scene:Scene,selected:Option<u64>,selected_face:Option<usize>,create_open:bool,tab:CreateTab,status:String,
 camera:ViewCamera,undo:Vec<Scene>,redo:Vec<Scene>,show_help:bool,rpc_rx:Receiver<RpcEnvelope>,project_path:Option<PathBuf>,mobile_show_scene:bool,mobile_show_inspector:bool,lobby:bool,particles:crate::particles::ParticleSystem,sound:crate::audio::SoundDesign,timeline:crate::timeline::Timeline,timeline_time:f32,timeline_playing:bool,timeline_base:Option<Scene>,world:crate::world::WorldSettings,
}
impl RadinApp{
 pub fn new(_: &eframe::CreationContext<'_>)->Self{
  let (rpc_tx,rpc_rx)=mpsc::channel::<RpcEnvelope>();
  std::thread::spawn(move||{
   let stdin=std::io::stdin();
   let mut reader=BufReader::new(stdin.lock());
   let stdout=std::io::stdout();
   let mut writer=stdout.lock();
   loop{
    let mut line=String::new();
    match reader.read_line(&mut line){Ok(0)|Err(_)=>break,Ok(_)=>{}}
    if line.trim().is_empty(){continue;}
    let request:Value=match serde_json::from_str(&line){Ok(value)=>value,Err(error)=>{
     let response=serde_json::json!({"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":format!("Parse error: {error}")}});
     if serde_json::to_writer(&mut writer,&response).is_err()||writer.write_all(b"\n").is_err(){break;}
     let _=writer.flush();continue;
    }};
    let (reply_tx,reply_rx)=mpsc::channel();
    if rpc_tx.send((request,reply_tx)).is_err(){break;}
    match reply_rx.recv_timeout(Duration::from_secs(30)){
     Ok(Some(response))=>{if serde_json::to_writer(&mut writer,&response).is_err()||writer.write_all(b"\n").is_err(){break;}let _=writer.flush();}
     Ok(None)=>{},
     Err(_)=>{let response=serde_json::json!({"jsonrpc":"2.0","id":null,"error":{"code":-32000,"message":"Native editor did not process the request in time"}});let _=serde_json::to_writer(&mut writer,&response);let _=writer.write_all(b"\n");let _=writer.flush();}
    }
   }
  });
  Self{scene:Scene::default(),selected:None,selected_face:None,create_open:false,tab:CreateTab::Geometry,status:"SYSTEM READY  /  MCP STDIO READY".into(),camera:ViewCamera::default(),undo:Vec::new(),redo:Vec::new(),show_help:false,rpc_rx,project_path:None,mobile_show_scene:false,mobile_show_inspector:false,lobby:true,particles:crate::particles::ParticleSystem::default(),sound:crate::audio::SoundDesign::default(),timeline:crate::timeline::Timeline::default(),timeline_time:0.0,timeline_playing:false,timeline_base:None,world:crate::world::WorldSettings::default(),rig:crate::rig::Rig::default()}
 }
 fn theme(ctx:&egui::Context){
  let mut style=(*ctx.style()).clone();
  style.spacing.item_spacing=Vec2::new(7.0,7.0);
  style.spacing.button_padding=Vec2::new(10.0,7.0);
  style.visuals=egui::Visuals::dark();
  style.visuals.window_fill=PANEL;
  style.visuals.panel_fill=BG;
  style.visuals.extreme_bg_color=Color32::from_rgb(8,11,16);
  style.visuals.faint_bg_color=PANEL_2;
  style.visuals.selection.bg_fill=MINT;
  style.visuals.selection.stroke=Stroke::new(1.0_f32,MINT);
  style.visuals.widgets.noninteractive.bg_fill=PANEL;
  style.visuals.widgets.noninteractive.fg_stroke=Stroke::new(1.0_f32,TEXT);
  style.visuals.widgets.inactive.bg_fill=PANEL_2;
  style.visuals.widgets.inactive.fg_stroke=Stroke::new(1.0_f32,TEXT);
  style.visuals.widgets.hovered.bg_fill=Color32::from_rgb(38,51,61);
  style.visuals.widgets.hovered.fg_stroke=Stroke::new(1.0_f32,MINT);
  style.visuals.widgets.active.bg_fill=Color32::from_rgb(53,71,57);
  style.visuals.widgets.active.fg_stroke=Stroke::new(1.0_f32,MINT);
  style.visuals.window_stroke=Stroke::new(1.0_f32,LINE);
  style.visuals.widgets.noninteractive.corner_radius=egui::CornerRadius::same(5);
  style.visuals.widgets.inactive.corner_radius=egui::CornerRadius::same(5);
  style.visuals.widgets.hovered.corner_radius=egui::CornerRadius::same(5);
  ctx.set_style(style);
 }
 fn checkpoint(&mut self){self.undo.push(self.scene.clone());if self.undo.len()>64{self.undo.remove(0);}self.redo.clear();}
 fn add_primitive(&mut self,kind:&str,name:&str){self.checkpoint();let id=self.scene.create_primitive(kind,name,24);self.selected=Some(id);self.selected_face=None;self.status=format!("CREATED  /  {name}  /  #{id}");}
 fn add_blood_mesh(&mut self,shape:crate::blood::Shape,name:&str){
  match crate::blood::mesh_from_shape(&shape,28){
   Ok(geometry)=>{self.checkpoint();let id=self.scene.create_mesh("BloodSdfMesh",name,geometry);self.selected=Some(id);self.selected_face=None;self.status=format!("BLOOD FIELD MESHED  /  #{id}");},
   Err(e)=>self.status=format!("BLOOD ERROR  /  {e}")
  }
 }
 fn undo(&mut self){if let Some(prev)=self.undo.pop(){self.redo.push(self.scene.clone());self.scene=prev;self.selected=self.selected.filter(|id|self.scene.items.iter().any(|x|x.id==*id));self.selected_face=None;self.status="UNDO APPLIED".into();}}
 fn redo(&mut self){if let Some(next)=self.redo.pop(){self.undo.push(self.scene.clone());self.scene=next;self.selected=self.selected.filter(|id|self.scene.items.iter().any(|x|x.id==*id));self.selected_face=None;self.status="REDO APPLIED".into();}}
 fn duplicate_selected(&mut self){
  let Some(id)=self.selected else{return};
  let Some(source)=self.scene.items.iter().find(|x|x.id==id).cloned() else{return};
  self.checkpoint();
  let new_id=self.scene.create(&source.kind,format!("{} Copy",source.name));
  if let Some(copy)=self.scene.get_mut(new_id){
   copy.position=[source.position[0]+1.0,source.position[1],source.position[2]];
   copy.rotation=source.rotation;copy.scale=source.scale;
   copy.properties=source.properties;copy.geometry=source.geometry;
  }
  self.selected=Some(new_id);self.selected_face=None;self.status=format!("DUPLICATED OBJECT  /  #{new_id}");
 }
 fn delete_selected(&mut self){
  let Some(id)=self.selected else{return};
  self.checkpoint();
  if self.scene.remove(id){self.selected=None;self.selected_face=None;self.status=format!("OBJECT DELETED  /  #{id}");}
 }
 fn choose_save_path()->Option<PathBuf>{
  #[cfg(not(target_os="android"))]
  {rfd::FileDialog::new().add_filter("RadinVFX Project",&["radin","json"]).set_file_name("Untitled.radin").save_file()}
  #[cfg(target_os="android")]
  {Some(PathBuf::from("radinvfx_project.radin"))}
 }
 fn choose_open_path()->Option<PathBuf>{
  #[cfg(not(target_os="android"))]
  {rfd::FileDialog::new().add_filter("RadinVFX Project",&["radin","json"]).pick_file()}
  #[cfg(target_os="android")]
  {Some(PathBuf::from("radinvfx_project.radin"))}
 }
 fn save_project(&mut self,save_as:bool){
  let path=if save_as{None}else{self.project_path.clone()}.or_else(Self::choose_save_path);
  let Some(path)=path else{self.status="SAVE CANCELLED".into();return};
  let document=ProjectDocument{version:2,scene:self.scene.clone(),timeline:self.timeline.clone(),sound:self.sound.clone(),particles:self.particles.clone(),world:self.world.clone(),rig:self.rig.clone()};
  match serde_json::to_vec_pretty(&document){
   Ok(data)=>match std::fs::write(&path,data){
    Ok(_)=>{self.status=format!("PROJECT SAVED  /  {}",path.display());self.project_path=Some(path);}
    Err(e)=>self.status=format!("SAVE FAILED  /  {e}")
   },
   Err(e)=>self.status=format!("SERIALIZE FAILED  /  {e}")
  }
 }
 fn load_project(&mut self){
  let Some(path)=Self::choose_open_path() else{self.status="OPEN CANCELLED".into();return};
  match std::fs::read_to_string(&path){
   Ok(data)=>{
    let parsed=serde_json::from_str::<ProjectDocument>(&data);
    let loaded=if let Ok(doc)=parsed{Some((doc.scene,doc.timeline,doc.sound,doc.particles,doc.world,doc.rig))}else{
     serde_json::from_str::<Scene>(&data).ok().map(|scene|(scene,crate::timeline::Timeline::default(),crate::audio::SoundDesign::default(),crate::particles::ParticleSystem::default(),crate::world::WorldSettings::default(),crate::rig::Rig::default()))
    };
    match loaded{
     Some((scene,timeline,sound,particles,world,rig))=>match scene.validate().and_then(|_|rig.validate()){Ok(())=>{
      self.checkpoint();self.scene=scene;self.timeline=timeline;self.sound=sound;self.particles=particles;self.world=world;self.rig=rig;
      self.selected=None;self.selected_face=None;self.camera=ViewCamera::default();self.project_path=Some(path.clone());
      self.status=format!("PROJECT OPENED  /  {}",path.display());
     },Err(e)=>self.status=format!("OPEN FAILED  /  INVALID SCENE  /  {e}")},
     None=>self.status="OPEN FAILED  /  INVALID PROJECT DOCUMENT".into()
    }
   },
   Err(e)=>self.status=format!("OPEN FAILED  /  {e}")
  }
 }
 fn section_title(ui:&mut egui::Ui,kicker:&str,title:&str){
  ui.horizontal(|ui|{ui.label(RichText::new(kicker).monospace().size(9.0).color(MINT).strong());ui.label(RichText::new(title).size(16.0).color(TEXT).strong());});
 }
 fn tool_card(ui:&mut egui::Ui,code:&str,title:&str,detail:&str,accent:Color32,enabled:bool)->bool{
  let fill=if enabled{PANEL_2}else{Color32::from_rgb(18,21,28)};
  let stroke=if enabled{LINE}else{Color32::from_rgb(31,36,45)};
  let response=ui.add_enabled_ui(enabled,|ui|{
   egui::Frame::new().fill(fill).stroke(Stroke::new(1.0_f32,stroke)).corner_radius(egui::CornerRadius::same(7)).inner_margin(egui::Margin::same(10)).show(ui,|ui|{
    ui.set_min_size(Vec2::new(ui.available_width().min(112.0),55.0));
    ui.horizontal(|ui|{ui.label(RichText::new(code).monospace().size(10.0).strong().color(accent));ui.label(RichText::new(title).size(12.0).strong().color(TEXT));});
    ui.label(RichText::new(detail).size(9.0).color(MUTED));
   });
  }).response;
  response.interact(egui::Sense::click()).clicked()
 }
 fn create_drawer(&mut self,ctx:&egui::Context){
  if ctx.input(|i|i.key_pressed(egui::Key::Escape)){self.create_open=false;return;}
  let screen=ctx.screen_rect();let mobile=screen.width()<720.0;let deck_width=(screen.width()-20.0).clamp(300.0,490.0);let deck_x=if mobile{10.0}else{218.0};let deck_y=if mobile{58.0}else{66.0};
  egui::Area::new(egui::Id::new("radinvfx-create-drawer")).order(egui::Order::Foreground).fixed_pos(egui::pos2(deck_x,deck_y)).show(ctx,|ui|{
   egui::Frame::new().fill(PANEL).stroke(Stroke::new(1.0_f32,LINE)).corner_radius(egui::CornerRadius::same(10)).shadow(egui::Shadow{ offset:[0,12], blur:28, spread:2, color:Color32::from_black_alpha(150)}).inner_margin(egui::Margin::same(14)).show(ui,|ui|{
    ui.set_min_width(deck_width);ui.set_max_width(deck_width);
    ui.horizontal(|ui|{
     ui.label(RichText::new("CREATE /").monospace().size(10.0).strong().color(MINT));
     ui.label(RichText::new("BUILD SOMETHING STRANGE").size(14.0).strong().color(TEXT));
     ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{
      if ui.add(egui::Button::new(RichText::new("×").size(18.0).color(ORANGE)).fill(Color32::from_rgb(49,31,34))).clicked(){self.create_open=false;}
     });
    });
    ui.add_space(8.0);
    ui.horizontal_wrapped(|ui|{
     for tab in [CreateTab::Geometry,CreateTab::Modeling,CreateTab::Rig,CreateTab::Material,CreateTab::Vfx,CreateTab::Sfx,CreateTab::Animation,CreateTab::Environment]{
      let active=self.tab==tab;
      let fill=if active{Color32::from_rgb(48,66,48)}else{PANEL_2};
      let col=if active{MINT}else{MUTED};
      if ui.add(egui::Button::new(RichText::new(tab.label()).monospace().size(9.0).color(col)).fill(fill).stroke(Stroke::new(1.0_f32,if active{MINT}else{LINE}))).clicked(){self.tab=tab;}
     }
    });
    ui.add_space(8.0);ui.separator();
    egui::ScrollArea::vertical().max_height((screen.height()-120.0).max(280.0)).show(ui,|ui|match self.tab{
     CreateTab::Geometry=>{
      Self::section_title(ui,"LIBRARY  /  001","Primitive forms");
      ui.label(RichText::new("Clean indexed meshes. Select a form to add it to the live scene.").size(10.0).color(MUTED));
      ui.add_space(9.0);
      egui::Grid::new("radin-primitive-grid").num_columns(3).spacing(Vec2::new(8.0,8.0)).show(ui,|ui|{
       for (code,title,kind) in [("01","Cube","Cube"),("02","UV Sphere","UV Sphere"),("03","Icosphere","Icosphere"),("04","Cylinder","Cylinder"),("05","Cone","Cone"),("06","Torus","Torus"),("07","Capsule","Capsule"),("08","Plane","Plane"),("09","Wedge","Wedge"),("10","Ring","Ring"),("11","Torus Knot","Torus Knot"),("12","Circle","Circle")]{
        if Self::tool_card(ui,code,title,"ADD TO SCENE",BLUE,true){self.add_primitive(kind,title);}
        if code=="03"||code=="06"||code=="09"||code=="12"{ui.end_row();}
       }
      });
      ui.add_space(8.0);ui.separator();Self::section_title(ui,"BLOOD  /  SDF","Organic generators");
      ui.horizontal_wrapped(|ui|{
       if Self::tool_card(ui,"B1","Creature","SMOOTH-UNION CREATURE",ORANGE,true){self.add_blood_mesh(crate::blood::creature_shape(),"Blood Creature");}
       if Self::tool_card(ui,"B2","Tentacle","CAPSULE FIELD",ORANGE,true){self.add_blood_mesh(crate::blood::Shape::Capsule{a:[0.0,-0.65,0.0],b:[0.0,0.65,0.0],radius:0.28},"Blood Tentacle");}
       if Self::tool_card(ui,"B3","Armor","ROUNDED FIELD",ORANGE,true){self.add_blood_mesh(crate::blood::Shape::RoundedBox{half:[0.58,0.42,0.24],radius:0.18},"Blood Armor");}
       if Self::tool_card(ui,"B4","Ring","TORUS FIELD",ORANGE,true){self.add_blood_mesh(crate::blood::Shape::Torus{major:0.58,minor:0.19},"Blood Ring");}
      });
     },
     CreateTab::Modeling=>{
      Self::section_title(ui,"MESH LAB  /  002","Topology operations");
      ui.label(RichText::new("Destructive operations act on the selected indexed mesh.").size(10.0).color(MUTED));
      let enabled=self.selected.and_then(|id|self.scene.items.iter().find(|x|x.id==id)).and_then(|x|x.geometry.as_ref()).is_some();
      let face_enabled=enabled&&self.selected_face.is_some();
      ui.add_space(10.0);
      ui.horizontal_wrapped(|ui|{
       if Self::tool_card(ui,"M1","Subdivide","SPLIT EACH TRIANGLE",MINT,enabled){self.checkpoint();if let Some(id)=self.selected{if let Some(g)=self.scene.get_mut(id).and_then(|x|x.geometry.as_mut()){match mesh::subdivide(g,1){Ok(())=>self.status="SUBDIVISION COMPLETE".into(),Err(e)=>self.status=e}}}}
       if Self::tool_card(ui,"M2","Flip winding","REVERSE FACE ORDER",MINT,enabled){self.checkpoint();if let Some(g)=self.selected.and_then(|id|self.scene.get_mut(id)).and_then(|x|x.geometry.as_mut()){mesh::flip_winding(g);self.status="WINDING FLIPPED".into();}}
       if Self::tool_card(ui,"M3","Recalculate","SMOOTH NORMALS",MINT,enabled){self.checkpoint();if let Some(g)=self.selected.and_then(|id|self.scene.get_mut(id)).and_then(|x|x.geometry.as_mut()){mesh::recalculate_normals(g);self.status="NORMALS RECALCULATED".into();}}
       if Self::tool_card(ui,"M4","Extrude Face","PUSH SELECTED TRIANGLE",ORANGE,face_enabled){if let (Some(id),Some(face))=(self.selected,self.selected_face){self.checkpoint();if let Some(g)=self.scene.get_mut(id).and_then(|x|x.geometry.as_mut()){match mesh::extrude_face(g,face,0.35){Ok(())=>self.status=format!("FACE EXTRUDED  /  FACE {face}"),Err(e)=>self.status=format!("EXTRUDE FAILED  /  {e}")}}}}
      });
      ui.add_space(10.0);ui.label(RichText::new("IN DEVELOPMENT").monospace().size(9.0).color(ORANGE));
      ui.label(RichText::new("Bevel · Loop Cut · Bridge · UV Unwrap · Sculpt").size(10.0).color(MUTED));
      ui.label(RichText::new(if let Some(face)=self.selected_face{format!("ACTIVE FACE  /  {face}")}else{"CLICK A TRIANGLE IN THE VIEWPORT TO SELECT A FACE".into()}).monospace().size(9.0).color(if self.selected_face.is_some(){ORANGE}else{MUTED}));
     },
     CreateTab::Rig=>{
      Self::section_title(ui,"RIG SYSTEM  /  003","Character skeleton");
      ui.horizontal(|ui|{ui.label("RIG");ui.text_edit_singleline(&mut self.rig.name);});
      ui.label(RichText::new(format!("BONES  /  {}",self.rig.bones.len())).monospace().size(9.0).color(MINT));
      ui.horizontal_wrapped(|ui|{
       if ui.button("＋ ROOT").clicked(){if let Err(e)=self.rig.add_bone("Root",None){self.status=e;}}
       if ui.button("＋ CHILD").clicked(){let parent=self.rig.bones.last().map(|b|b.id);if let Err(e)=self.rig.add_bone(format!("Bone {}",self.rig.bones.len()+1),parent){self.status=e;}}
       if ui.button("HUMANOID").clicked()&&self.rig.bones.is_empty(){
        if let Ok(root)=self.rig.add_bone("Root",None){if let Ok(spine)=self.rig.add_bone("Spine",Some(root)){if let Ok(chest)=self.rig.add_bone("Chest",Some(spine)){let _=self.rig.add_bone("Head",Some(chest));let _=self.rig.add_bone("LeftArm",Some(chest));let _=self.rig.add_bone("RightArm",Some(chest));}}let _=self.rig.add_bone("LeftLeg",Some(root));let _=self.rig.add_bone("RightLeg",Some(root));}
       }
      });
      let mut delete=None;
      for bone in &mut self.rig.bones{
       egui::CollapsingHeader::new(format!("{}  /  #{}",bone.name,bone.id)).id_salt(("rig-bone",bone.id)).show(ui,|ui|{
        ui.text_edit_singleline(&mut bone.name);
        for (label,index) in [("Head X",0),("Head Y",1),("Head Z",2)]{ui.add(egui::DragValue::new(&mut bone.head[index]).speed(0.02).prefix(format!("{label} ")));}
        for (label,index) in [("Tail X",0),("Tail Y",1),("Tail Z",2)]{ui.add(egui::DragValue::new(&mut bone.tail[index]).speed(0.02).prefix(format!("{label} ")));}
        if ui.small_button("DELETE BONE").clicked(){delete=Some(bone.id);}
       });
      }
      if let Some(id)=delete{self.rig.remove_bone(id);}
      if let Err(e)=self.rig.validate(){ui.colored_label(ORANGE,e);}
      ui.label(RichText::new("Native bone hierarchy and editable head/tail transforms are active. GPU skin weights, inverse kinematics and animated mesh deformation are not implemented yet.").size(9.0).color(ORANGE));
     },
     CreateTab::Material=>{
      Self::section_title(ui,"SURFACE LAB  /  004","Physically based material");
      let Some(id)=self.selected else{ui.label(RichText::new("Select a mesh to edit its surface.").color(MUTED));return};
      let Some(item)=self.scene.get_mut(id) else{return};
      let props=&mut item.properties;
      let color=props.get("materialColor").and_then(|v|v.as_array()).cloned().unwrap_or_else(||vec![serde_json::json!(93),serde_json::json!(157),serde_json::json!(255),serde_json::json!(255)]);
      let mut rgba=[color.get(0).and_then(|v|v.as_u64()).unwrap_or(93)as u8,color.get(1).and_then(|v|v.as_u64()).unwrap_or(157)as u8,color.get(2).and_then(|v|v.as_u64()).unwrap_or(255)as u8,color.get(3).and_then(|v|v.as_u64()).unwrap_or(255)as u8];
      ui.label(RichText::new("BASE COLOR").monospace().size(9.0).color(BLUE));
      let before=rgba;
      for (label,index) in [("Red",0),("Green",1),("Blue",2),("Alpha",3)]{ui.add(egui::Slider::new(&mut rgba[index],0..=255).text(label));}
      if rgba!=before{props["materialColor"]=serde_json::json!(rgba);}
      let mut metallic=props.get("metallic").and_then(|v|v.as_f64()).unwrap_or(0.0)as f32;
      let mut roughness=props.get("roughness").and_then(|v|v.as_f64()).unwrap_or(0.55)as f32;
      let mut emission=props.get("emission").and_then(|v|v.as_f64()).unwrap_or(0.0)as f32;
      ui.separator();
      ui.add(egui::Slider::new(&mut metallic,0.0..=1.0).text("Metallic"));
      ui.add(egui::Slider::new(&mut roughness,0.02..=1.0).text("Roughness"));
      ui.add(egui::Slider::new(&mut emission,0.0..=2.0).text("Emission"));
      props["metallic"]=serde_json::json!(metallic);
      props["roughness"]=serde_json::json!(roughness);
      props["emission"]=serde_json::json!(emission);
      ui.separator();
      ui.label(RichText::new("MATERIAL PRESETS").monospace().size(9.0).color(BLUE));
      ui.horizontal_wrapped(|ui|{
       for (name,m,r,e,c) in [("MATTE",0.0,0.9,0.0,[150,160,175,255]),("METAL",1.0,0.22,0.0,[170,190,210,255]),("GLOW",0.0,0.3,1.4,[120,80,255,255]),("GLASS",0.0,0.08,0.0,[130,210,255,110])]{
        if ui.button(name).clicked(){props["metallic"]=serde_json::json!(m);props["roughness"]=serde_json::json!(r);props["emission"]=serde_json::json!(e);props["materialColor"]=serde_json::json!(c);}
       }
      });
      ui.label(RichText::new("Native viewport preview approximates metallic response and emission. Texture maps and a full shader graph are still pending.").size(9.0).color(ORANGE));
     },
     CreateTab::Vfx=>{
      Self::section_title(ui,"PARTICLE ENGINE  /  005","VFX simulation");
      ui.label(RichText::new("Live deterministic CPU particle emitter.").size(10.0).color(MUTED));
      ui.add_space(8.0);
      ui.horizontal(|ui|{
       if ui.button(if self.particles.running{"PAUSE"}else{"▶ EMIT"}).clicked(){if self.particles.running{self.particles.stop();}else{self.particles.start();}}
       if ui.button("CLEAR").clicked(){self.particles.clear();}
       if ui.button("RESET").clicked(){self.particles=crate::particles::ParticleSystem::default();}
      });
      ui.label(RichText::new(format!("LIVE PARTICLES  {}   /   EMITTED {}",self.particles.particles.len(),self.particles.emitted)).monospace().size(9.0).color(MINT));
      ui.add(egui::Slider::new(&mut self.particles.settings.rate,0.0..=500.0).text("Emission / sec"));
      ui.add(egui::Slider::new(&mut self.particles.settings.lifetime,0.05..=12.0).text("Lifetime"));
      ui.add(egui::Slider::new(&mut self.particles.settings.speed,0.0..=20.0).text("Initial speed"));
      ui.add(egui::Slider::new(&mut self.particles.settings.spread,0.0..=5.0).text("Spread"));
      ui.add(egui::Slider::new(&mut self.particles.settings.size,0.005..=1.0).text("Particle size"));
      ui.add(egui::Slider::new(&mut self.particles.settings.gravity[1],-20.0..=20.0).text("Gravity Y"));
      ui.checkbox(&mut self.particles.settings.looping,"Continuous emission");
      ui.separator();
      ui.label(RichText::new("EMITTER PRESET").monospace().size(9.0).color(BLUE));
      ui.horizontal_wrapped(|ui|{
       if ui.button("SPARKS").clicked(){self.particles.settings=crate::particles::ParticleSettings{rate:90.0,lifetime:0.8,speed:8.0,spread:1.0,gravity:[0.0,-5.0,0.0],size:0.035,looping:true,seed:12};}
       if ui.button("SMOKE").clicked(){self.particles.settings=crate::particles::ParticleSettings{rate:24.0,lifetime:4.0,speed:1.2,spread:0.5,gravity:[0.0,0.8,0.0],size:0.22,looping:true,seed:23};}
       if ui.button("BURST").clicked(){self.particles.settings=crate::particles::ParticleSettings{rate:500.0,lifetime:1.5,speed:10.0,spread:2.0,gravity:[0.0,-3.0,0.0],size:0.08,looping:false,seed:41};self.particles.clear();self.particles.start();}
      });
      ui.label(RichText::new("Simulation core is active; viewport particle rendering and GPU graph nodes remain to be ported.").size(9.0).color(ORANGE));
     },
     CreateTab::Sfx=>{
      Self::section_title(ui,"SOUND DESIGN  /  006","Procedural audio lab");
      ui.horizontal(|ui|{
       ui.label("DESIGN");ui.text_edit_singleline(&mut self.sound.name);
      });
      ui.add(egui::Slider::new(&mut self.sound.sample_rate,8000..=96000).text("Sample rate"));
      ui.add(egui::Slider::new(&mut self.sound.master_gain,0.0..=1.0).text("Master gain"));
      ui.separator();
      ui.label(RichText::new(format!("LAYERS  /  {}",self.sound.layers.len())).monospace().size(9.0).color(MINT));
      ui.horizontal_wrapped(|ui|{
       if ui.button("＋ OSCILLATOR").clicked(){self.sound.layers.push(crate::audio::SoundLayer::default());}
       if ui.button("＋ NOISE").clicked(){let mut l=crate::audio::SoundLayer::default();l.name="Noise".into();l.waveform=crate::audio::Waveform::Noise;l.frequency=80.0;l.duration=0.6;self.sound.layers.push(l);}
       if ui.button("＋ IMPACT").clicked(){let mut l=crate::audio::SoundLayer::default();l.name="Impact".into();l.waveform=crate::audio::Waveform::Sine;l.frequency=120.0;l.end_frequency=35.0;l.duration=0.35;l.release=0.3;l.gain=0.8;self.sound.layers.push(l);}
      });
      let mut remove=None;
      for (i,layer) in self.sound.layers.iter_mut().enumerate(){
       egui::CollapsingHeader::new(format!("{:02}  {}",i+1,layer.name)).default_open(i==0).show(ui,|ui|{
        ui.checkbox(&mut layer.enabled,"Enabled");
        ui.text_edit_singleline(&mut layer.name);
        egui::ComboBox::from_id_salt(("radin-wave",i)).selected_text(match layer.waveform{crate::audio::Waveform::Sine=>"Sine",crate::audio::Waveform::Square=>"Square",crate::audio::Waveform::Saw=>"Saw",crate::audio::Waveform::Triangle=>"Triangle",crate::audio::Waveform::Noise=>"Noise"}).show_ui(ui,|ui|{
         ui.selectable_value(&mut layer.waveform,crate::audio::Waveform::Sine,"Sine");ui.selectable_value(&mut layer.waveform,crate::audio::Waveform::Square,"Square");ui.selectable_value(&mut layer.waveform,crate::audio::Waveform::Saw,"Saw");ui.selectable_value(&mut layer.waveform,crate::audio::Waveform::Triangle,"Triangle");ui.selectable_value(&mut layer.waveform,crate::audio::Waveform::Noise,"Noise");
        });
        ui.add(egui::Slider::new(&mut layer.frequency,20.0..=20000.0).text("Frequency"));
        ui.add(egui::Slider::new(&mut layer.end_frequency,20.0..=20000.0).text("End frequency"));
        ui.add(egui::Slider::new(&mut layer.duration,0.01..=20.0).text("Duration"));
        ui.add(egui::Slider::new(&mut layer.gain,0.0..=1.0).text("Gain"));
        ui.add(egui::Slider::new(&mut layer.pan,-1.0..=1.0).text("Pan"));
        ui.add(egui::Slider::new(&mut layer.attack,0.001..=5.0).text("Attack"));
        ui.add(egui::Slider::new(&mut layer.decay,0.001..=5.0).text("Decay"));
        ui.add(egui::Slider::new(&mut layer.sustain,0.0..=1.0).text("Sustain"));
        ui.add(egui::Slider::new(&mut layer.release,0.001..=5.0).text("Release"));
        if ui.small_button("REMOVE LAYER").clicked(){remove=Some(i);}
       });
      }
      if let Some(i)=remove{self.sound.layers.remove(i);}
      if ui.button("RENDER WAV  /  16-BIT STEREO").clicked(){
       match self.sound.render_wav(){Ok(wav)=>match std::fs::write("radinvfx_sound.wav",&wav){Ok(())=>self.status=format!("WAV RENDERED  /  {} BYTES  /  radinvfx_sound.wav",wav.len()),Err(e)=>self.status=format!("WAV SAVE FAILED  /  {e}")},Err(e)=>self.status=format!("WAV RENDER FAILED  /  {e}")}
      }
      ui.label(RichText::new("Layer synthesis and PCM WAV rendering are native Rust. File picker / Android Downloads integration and spatial attachment are still pending.").size(9.0).color(ORANGE));
     },
     CreateTab::Animation=>{
      Self::section_title(ui,"MOTION SYSTEM  /  007","Transform timeline");
      ui.horizontal(|ui|{
       ui.label("DURATION");ui.add(egui::DragValue::new(&mut self.timeline.duration).range(0.1..=600.0).speed(0.1));
       ui.label("FPS");ui.add(egui::DragValue::new(&mut self.timeline.fps).range(1..=240));
      });
      ui.checkbox(&mut self.timeline.looping,"Loop playback");
      ui.add(egui::Slider::new(&mut self.timeline_time,0.0..=self.timeline.duration.max(0.1)).text("Playhead"));
      ui.horizontal_wrapped(|ui|{
       if ui.button("◆ ADD KEY").clicked(){if let Some(id)=self.selected{match self.timeline.add_key(&self.scene,id,self.timeline_time){Ok(())=>self.status=format!("KEY ADDED  /  {:.2}s",self.timeline_time),Err(e)=>self.status=e}}else{self.status="SELECT AN OBJECT FIRST".into();}}
       if ui.button(if self.timeline_playing{"■ STOP"}else{"▶ PLAY"}).clicked(){
        if self.timeline_playing{self.timeline_playing=false;if let Some(base)=self.timeline_base.take(){self.scene=base;}}
        else if !self.timeline.tracks.is_empty(){self.timeline_base=Some(self.scene.clone());self.timeline_time=0.0;self.timeline_playing=true;}
       }
       if ui.button("CLEAR KEYS").clicked(){self.timeline=crate::timeline::Timeline::default();self.timeline_playing=false;self.timeline_base=None;}
      });
      ui.separator();
      ui.label(RichText::new(format!("TRACKS  {}   /   KEYS  {}",self.timeline.tracks.len(),self.timeline.tracks.iter().map(|t|t.keys.len()).sum::<usize>())).monospace().size(9.0).color(MINT));
      for track in &self.timeline.tracks{
       ui.label(RichText::new(format!("OBJECT  #{}  ·  {} KEYS",track.object_id,track.keys.len())).monospace().size(9.0).color(TEXT));
       for (i,key) in track.keys.iter().enumerate(){ui.horizontal(|ui|{
        if ui.small_button(format!("KEY {:02}  {:.2}s",i+1,key.time)).clicked(){self.timeline_time=key.time;self.timeline.apply(&mut self.scene,key.time);self.timeline_playing=false;self.timeline_base=None;}
       });}
      }
      ui.label(RichText::new("Native transform keyframes, interpolation and playback are active. Character rigging, curves, events and MP4 baking remain to be ported.").size(9.0).color(ORANGE));
     },
     CreateTab::Environment=>{
      Self::section_title(ui,"WORLD BUILDER  /  008","Lighting & atmosphere");
      ui.label(RichText::new("Live viewport environment controls.").size(10.0).color(MUTED));
      ui.add_space(8.0);
      ui.label(RichText::new("BACKGROUND").monospace().size(9.0).color(BLUE));
      for (label,index) in [("Red",0),("Green",1),("Blue",2)]{ui.add(egui::Slider::new(&mut self.world.background[index],0..=255).text(label));}
      ui.label(RichText::new("GRID COLOR").monospace().size(9.0).color(BLUE));
      for (label,index) in [("Grid R",0),("Grid G",1),("Grid B",2)]{ui.add(egui::Slider::new(&mut self.world.grid[index],0..=180).text(label));}
      ui.separator();
      ui.add(egui::Slider::new(&mut self.world.ambient,0.0..=1.0).text("Ambient light"));
      ui.add(egui::Slider::new(&mut self.world.key_light,0.0..=2.0).text("Key light"));
      ui.add(egui::Slider::new(&mut self.world.exposure,0.1..=3.0).text("Exposure"));
      ui.separator();
      ui.checkbox(&mut self.world.fog_enabled,"Enable distance fog");
      ui.add_enabled(self.world.fog_enabled,egui::Slider::new(&mut self.world.fog_start,0.0..=100.0).text("Fog start"));
      ui.add_enabled(self.world.fog_enabled,egui::Slider::new(&mut self.world.fog_end,0.1..=200.0).text("Fog end"));
      ui.label(RichText::new("FOG COLOR").monospace().size(9.0).color(BLUE));
      for (label,index) in [("Fog R",0),("Fog G",1),("Fog B",2)]{ui.add_enabled(self.world.fog_enabled,egui::Slider::new(&mut self.world.fog_color[index],0..=255).text(label));}
      ui.separator();
      ui.checkbox(&mut self.world.bloom_enabled,"Bloom highlight");
      ui.add_enabled(self.world.bloom_enabled,egui::Slider::new(&mut self.world.bloom_strength,0.0..=1.0).text("Bloom strength"));
      ui.label(RichText::new("Settings are stored in the project. Bloom is a preview approximation; full HDR post-processing is still pending.").size(9.0).color(ORANGE));
     },
    });
    ui.separator();
    ui.horizontal(|ui|{ui.label(RichText::new("RADIN / TOOL DECK").monospace().size(9.0).color(MUTED));ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|ui.label(RichText::new("ESC  CLOSE").monospace().size(9.0).color(MINT)));});
   });
  });
 }

 fn lobby_screen(&mut self,ctx:&egui::Context){
  egui::CentralPanel::default().frame(egui::Frame::new().fill(BG).inner_margin(egui::Margin::same(18))).show(ctx,|ui|{
   ui.vertical_centered(|ui|{
    ui.add_space((ui.available_height()*0.10).clamp(18.0,72.0));
    ui.label(RichText::new("✦").size(58.0).color(Color32::from_rgb(177,70,255)));
    ui.add_space(8.0);
    ui.label(RichText::new("radinVFX").monospace().size(34.0).strong().color(TEXT));
    ui.label(RichText::new("NATIVE  /  3D + VFX WORKSHOP").monospace().size(10.0).strong().color(MINT));
    ui.add_space(8.0);
    ui.label(RichText::new("Create a world. Shape every detail.").size(13.0).color(MUTED));
    ui.add_space(30.0);
    let recent_exists=self.project_path.as_ref().map(|p|p.exists()).unwrap_or(false)
      || PathBuf::from("radinvfx_project.radin").exists();
    let card_width=ui.available_width().min(430.0);
    ui.allocate_ui_with_layout(Vec2::new(card_width,ui.available_height()),egui::Layout::top_down(egui::Align::Center),|ui|{
     let new_btn=egui::Button::new(RichText::new("＋   NEW PROJECT").monospace().size(14.0).strong().color(Color32::from_rgb(9,14,18)))
      .fill(MINT).min_size(Vec2::new(card_width.min(360.0),54.0));
     if ui.add(new_btn).clicked(){
      self.scene=Scene::default();self.selected=None;self.selected_face=None;self.undo.clear();self.redo.clear();
      self.project_path=None;self.camera=ViewCamera::default();self.create_open=false;self.lobby=false;self.status="NEW PROJECT CREATED".into();
     }
     ui.add_space(12.0);
     let open_btn=egui::Button::new(RichText::new("OPEN PROJECT").monospace().size(12.0).strong().color(TEXT))
      .fill(PANEL_2).stroke(Stroke::new(1.0,LINE)).min_size(Vec2::new(card_width.min(360.0),48.0));
     if ui.add(open_btn).clicked(){self.load_project();if self.project_path.is_some(){self.lobby=false;}}
     ui.add_space(22.0);
     egui::Frame::new().fill(PANEL).stroke(Stroke::new(1.0,LINE)).corner_radius(egui::CornerRadius::same(9))
      .inner_margin(egui::Margin::same(14)).show(ui,|ui|{
       ui.set_min_width(card_width.min(360.0));
       ui.horizontal(|ui|{
        ui.label(RichText::new("RECENT PROJECT").monospace().size(10.0).strong().color(MINT));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{
         ui.label(RichText::new(if recent_exists{"AVAILABLE"}else{"NO SAVES YET"}).monospace().size(8.0).color(MUTED));
        });
       });
       ui.separator();
       if recent_exists{
        let name=self.project_path.as_ref().and_then(|p|p.file_name()).and_then(|x|x.to_str()).unwrap_or("radinvfx_project.radin").to_owned();
        ui.horizontal(|ui|{
         ui.label(RichText::new("◈").size(22.0).color(Color32::from_rgb(177,70,255)));
         ui.vertical(|ui|{
          ui.label(RichText::new(name).strong().color(TEXT));
          ui.label(RichText::new("LOCAL PROJECT  /  DEVICE STORAGE").monospace().size(8.0).color(MUTED));
         });
        });
        if ui.add(egui::Button::new(RichText::new("CONTINUE").monospace().size(10.0).color(MINT)).fill(PANEL_2).min_size(Vec2::new(ui.available_width(),38.0))).clicked(){
         if self.project_path.is_none(){self.load_project();}
         if self.project_path.is_some(){self.lobby=false;}
        }
       }else{
        ui.label(RichText::new("Your saved projects will appear here.").size(10.0).color(MUTED));
        ui.label(RichText::new("Start a project or open an existing .radin file.").size(9.0).color(MUTED));
       }
      });
     ui.add_space(24.0);
     ui.label(RichText::new("R//   RADIN VFX STUDIO     •     NATIVE RUST").monospace().size(8.0).color(MUTED));
    });
   });
  });
 }

 fn reserved_panel(ui:&mut egui::Ui,title:&str,description:&str){
  ui.add_space(10.0);Self::section_title(ui,"WORKSPACE  /  LOCKED",title);
  ui.label(RichText::new(description).size(11.0).color(MUTED));
  ui.add_space(16.0);
  ui.label(RichText::new("PIPELINE SLOT").monospace().size(9.0).color(ORANGE));
  ui.label(RichText::new("This module is reserved for its real engine implementation.").size(10.0).color(TEXT));
 }
 fn inspector(&mut self,ui:&mut egui::Ui){
  ui.label(RichText::new("OBJECT / INSPECTOR").monospace().size(10.0).strong().color(MINT));
  ui.add_space(8.0);
  let Some(id)=self.selected else{ui.label(RichText::new("No active selection").color(MUTED));ui.label(RichText::new("Choose an object from the scene tree.").size(10.0).color(MUTED));return};
  if !self.scene.items.iter().any(|x|x.id==id){ui.label("Selection missing.");return}
  let before=self.scene.clone();let mut changed=false;let mut delete=false;
  if let Some(item)=self.scene.get_mut(id){
   egui::Frame::new().fill(PANEL_2).corner_radius(egui::CornerRadius::same(7)).inner_margin(egui::Margin::same(10)).show(ui,|ui|{
    ui.label(RichText::new(&item.name).size(14.0).strong().color(TEXT));
    ui.label(RichText::new(format!("{}  /  ID {:04}",item.kind,id)).monospace().size(9.0).color(MUTED));
    if let Some(face)=self.selected_face{ui.label(RichText::new(format!("FACE SELECTION  /  {face}")).monospace().size(9.0).color(ORANGE));}
   });
   ui.add_space(10.0);
   ui.label(RichText::new("IDENTITY").monospace().size(9.0).color(BLUE));
   changed|=ui.text_edit_singleline(&mut item.name).changed();
   ui.add_space(8.0);ui.label(RichText::new("POSITION").monospace().size(9.0).color(BLUE));
   for(i,label)in["X","Y","Z"].iter().enumerate(){ui.horizontal(|ui|{ui.label(RichText::new(*label).monospace().size(10.0).color(MUTED));changed|=ui.add(egui::DragValue::new(&mut item.position[i]).speed(0.05).fixed_decimals(3)).changed();});}
   ui.add_space(7.0);ui.label(RichText::new("SCALE").monospace().size(9.0).color(BLUE));
   for(i,label)in["X","Y","Z"].iter().enumerate(){ui.horizontal(|ui|{ui.label(RichText::new(*label).monospace().size(10.0).color(MUTED));changed|=ui.add(egui::DragValue::new(&mut item.scale[i]).speed(0.02).range(0.001..=1000.0).fixed_decimals(3)).changed();});}
   ui.add_space(10.0);ui.label(RichText::new("MATERIAL / BASE COLOR").monospace().size(9.0).color(BLUE));
   let stored=item.properties.get("materialColor").and_then(|v|v.as_array()).cloned().unwrap_or_else(||vec![serde_json::json!(112),serde_json::json!(174),serde_json::json!(255),serde_json::json!(255)]);
   let channel=|i:usize|stored.get(i).and_then(|v|v.as_u64()).unwrap_or(255).min(255)as u8;
   let mut color=Color32::from_rgba_unmultiplied(channel(0),channel(1),channel(2),channel(3));
   if ui.color_edit_button_srgba(&mut color).changed(){item.properties["materialColor"]=serde_json::json!([color.r(),color.g(),color.b(),color.a()]);changed=true;}
   ui.add_space(7.0);ui.label(RichText::new("ROTATION / QUATERNION").monospace().size(9.0).color(BLUE));
   for(i,label)in["X","Y","Z","W"].iter().enumerate(){ui.horizontal(|ui|{ui.label(RichText::new(*label).monospace().size(10.0).color(MUTED));changed|=ui.add(egui::DragValue::new(&mut item.rotation[i]).speed(0.005).range(-1.0..=1.0).fixed_decimals(3)).changed();});}
   if let Some(g)=&item.geometry{
    let stats=mesh::topology_stats(g);ui.add_space(10.0);
    ui.label(RichText::new("TOPOLOGY").monospace().size(9.0).color(BLUE));
    for(k,v)in[("VERTICES",stats.vertices),("TRIANGLES",stats.triangles),("EDGES",stats.edges),("BOUNDARY",stats.boundary_edges),("NON-MANIFOLD",stats.non_manifold_edges)]{
     ui.horizontal(|ui|{ui.label(RichText::new(k).monospace().size(9.0).color(MUTED));ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|ui.label(RichText::new(v.to_string()).monospace().size(10.0).color(TEXT)));});
    }
   }
   ui.add_space(12.0);delete=ui.add(egui::Button::new(RichText::new("DELETE OBJECT  ×").monospace().size(10.0).color(Color32::from_rgb(255,150,145))).fill(Color32::from_rgb(55,30,36))).clicked();
  }
  if changed{self.undo.push(before);if self.undo.len()>64{self.undo.remove(0);}self.redo.clear();self.status="OBJECT PROPERTIES UPDATED".into();}
  if delete{self.checkpoint();self.scene.remove(id);self.selected=None;self.selected_face=None;self.status="OBJECT DELETED".into();}
 }
}
impl eframe::App for RadinApp{
 fn update(&mut self,ctx:&egui::Context,_:&mut eframe::Frame){
  Self::theme(ctx);
  let mobile=ctx.screen_rect().width()<720.0;
  #[cfg(target_os="android")]
  egui::TopBottomPanel::top("radin-android-safe-area").exact_height(28.0).frame(egui::Frame::new().fill(BG)).show(ctx,|ui|ui.set_min_height(28.0));
  while let Ok((request,reply))=self.rpc_rx.try_recv(){
   let method=request["method"].as_str().unwrap_or("unknown");
   let response=mcp::handle_rpc(&mut self.scene,&request);
   if method=="tools/call"{self.status=format!("AI COMMAND EXECUTED  /  {} OBJECTS",self.scene.items.len());}
   let _=reply.send(response);
  }
  let dt=ctx.input(|i|i.unstable_dt).clamp(0.0,0.1);
  self.particles.update(dt);
  if self.timeline_playing{
   self.timeline_time+=dt;
   if self.timeline_time>self.timeline.duration{
    if self.timeline.looping&&self.timeline.duration>0.0{self.timeline_time=self.timeline_time.rem_euclid(self.timeline.duration);}
    else{self.timeline_time=self.timeline.duration;self.timeline_playing=false;}
   }
   self.timeline.apply(&mut self.scene,self.timeline_time);
   ctx.request_repaint();
  }
  if self.particles.running{ctx.request_repaint();}
  if self.lobby{self.lobby_screen(ctx);return;}
  if ctx.input(|i|i.modifiers.command&&i.key_pressed(egui::Key::Z)){self.undo();}
  if ctx.input(|i|i.modifiers.command&&i.modifiers.shift&&i.key_pressed(egui::Key::Z)){self.redo();}
  if ctx.input(|i|i.modifiers.command&&i.key_pressed(egui::Key::S)){self.save_project(false);}
  if ctx.input(|i|i.modifiers.command&&i.modifiers.shift&&i.key_pressed(egui::Key::S)){self.save_project(true);}
  if ctx.input(|i|i.modifiers.command&&i.key_pressed(egui::Key::O)){self.load_project();}
  if ctx.input(|i|i.modifiers.command&&i.key_pressed(egui::Key::D)){self.duplicate_selected();}
  if !ctx.wants_keyboard_input()&&ctx.input(|i|i.key_pressed(egui::Key::Delete)||i.key_pressed(egui::Key::Backspace)){self.delete_selected();}
  if !ctx.wants_keyboard_input()&&ctx.input(|i|i.key_pressed(egui::Key::F)){self.camera=ViewCamera::default();}
  egui::TopBottomPanel::top("radin-topbar").exact_height(54.0).frame(egui::Frame::new().fill(Color32::from_rgb(13,17,25)).stroke(Stroke::new(1.0_f32,LINE)).inner_margin(egui::Margin::symmetric(if mobile{6}else{13},7))).show(ctx,|ui|{
   ui.horizontal_centered(|ui|{
    ui.label(RichText::new("R//").monospace().size(if mobile{18.0}else{23.0}).strong().color(MINT));
    if !mobile{ui.vertical(|ui|{ui.label(RichText::new("RADIN").monospace().size(12.0).strong().color(TEXT));ui.label(RichText::new("VFX WORKSHOP").monospace().size(8.0).color(MUTED));});}
    ui.separator();
    if ui.button(RichText::new("HOME").monospace().size(9.0).color(Color32::from_rgb(177,70,255))).clicked(){self.lobby=true;self.create_open=false;}
    if ui.add(egui::Button::new(RichText::new(if self.create_open{"×"}else{"＋ BUILD"}).monospace().size(10.0).strong().color(if self.create_open{ORANGE}else{MINT})).fill(Color32::from_rgb(31,44,37))).clicked(){self.create_open=!self.create_open;}
    if ui.button(RichText::new(if mobile{"UNDO"}else{"↶  UNDO"}).monospace().size(9.0)).clicked(){self.undo();}
    if !mobile&&ui.button(RichText::new("↷  REDO").monospace().size(9.0)).clicked(){self.redo();}
    if ui.button(RichText::new("SAVE").monospace().size(9.0)).clicked(){self.save_project(false);}
    if !mobile&&ui.button(RichText::new("SAVE AS").monospace().size(9.0)).clicked(){self.save_project(true);}
    if !mobile&&ui.button(RichText::new("OPEN").monospace().size(9.0)).clicked(){self.load_project();}
    if mobile{
     if ui.button(RichText::new("SCN").monospace().size(9.0).color(BLUE)).clicked(){self.mobile_show_scene=!self.mobile_show_scene;}
     if ui.button(RichText::new("PROP").monospace().size(9.0).color(MINT)).clicked(){self.mobile_show_inspector=!self.mobile_show_inspector;}
    }else{
     ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{
      ui.label(RichText::new("● MCP STDIO").monospace().size(9.0).color(MINT));
      ui.label(RichText::new("NATIVE / 01").monospace().size(9.0).color(MUTED));
     });
    }
   });
  });
  if mobile{
   if self.mobile_show_scene{
    let mut open=true;
    egui::Window::new("SCENE GRAPH").id(egui::Id::new("radin-mobile-scene")).open(&mut open).default_size([190.0,280.0]).resizable(true).show(ctx,|ui|{
     ui.label(RichText::new(format!("OBJECTS  {:02}",self.scene.items.len())).monospace().size(9.0).color(MUTED));ui.separator();
     let entries:Vec<(u64,String,String)>=self.scene.items.iter().map(|x|(x.id,x.kind.clone(),x.name.clone())).collect();
     egui::ScrollArea::vertical().show(ui,|ui|for(id,kind,name)in entries{if ui.selectable_label(self.selected==Some(id),format!("{}  {}",if kind=="Mesh"{"◇"}else{"◈"},name)).clicked(){self.selected=Some(id);self.selected_face=None;self.mobile_show_scene=false;}});
    });
    self.mobile_show_scene=open;
   }
   if self.mobile_show_inspector{
    let mut open=true;
    egui::Window::new("PROPERTIES").id(egui::Id::new("radin-mobile-inspector")).open(&mut open).default_size([220.0,400.0]).resizable(true).show(ctx,|ui|self.inspector(ui));
    self.mobile_show_inspector=open;
   }
  }else{
   egui::SidePanel::left("radin-scene-dock").resizable(true).default_width(205.0).width_range(170.0..=270.0).frame(egui::Frame::new().fill(PANEL).stroke(Stroke::new(1.0_f32,LINE)).inner_margin(egui::Margin::same(11))).show(ctx,|ui|{
   ui.horizontal(|ui|{ui.label(RichText::new("01").monospace().size(10.0).color(MINT));ui.label(RichText::new("SCENE GRAPH").monospace().size(11.0).strong().color(TEXT));});
   ui.label(RichText::new("LIVE OBJECT HIERARCHY").monospace().size(8.0).color(MUTED));
   ui.add_space(9.0);
   ui.horizontal(|ui|{ui.label(RichText::new(format!("OBJECTS  {:02}",self.scene.items.len())).monospace().size(9.0).color(MUTED));ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|if ui.small_button("+").clicked(){self.create_open=true;self.tab=CreateTab::Geometry;});});
   ui.separator();
   let entries:Vec<(u64,String,String)>=self.scene.items.iter().map(|x|(x.id,x.kind.clone(),x.name.clone())).collect();
   egui::ScrollArea::vertical().show(ui,|ui|{
    for(id,kind,name)in entries{
     let active=self.selected==Some(id);
     let fill=if active{Color32::from_rgb(42,57,46)}else{Color32::TRANSPARENT};
     egui::Frame::new().fill(fill).corner_radius(egui::CornerRadius::same(5)).inner_margin(egui::Margin::symmetric(6,5)).show(ui,|ui|{
      ui.horizontal(|ui|{
       ui.label(RichText::new(if kind=="Mesh"{"◇"}else{"◈"}).size(13.0).color(if active{MINT}else{BLUE}));
       if ui.selectable_label(active,RichText::new(name).size(10.0).color(if active{TEXT}else{MUTED})).clicked(){self.selected=Some(id);self.selected_face=None;}
       ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|ui.label(RichText::new(format!("{id:03}")).monospace().size(8.0).color(MUTED)));
      });
     });
    }
   });
   if self.scene.items.is_empty(){ui.add_space(12.0);ui.label(RichText::new("Your scene is quiet.").size(11.0).color(MUTED));ui.label(RichText::new("Use BUILD to add the first form.").size(9.0).color(MUTED));}
  });
  egui::SidePanel::right("radin-inspector-dock").resizable(true).default_width(235.0).width_range(190.0..=300.0).frame(egui::Frame::new().fill(PANEL).stroke(Stroke::new(1.0_f32,LINE)).inner_margin(egui::Margin::same(11))).show(ctx,|ui|self.inspector(ui));
  
  }
  egui::CentralPanel::default().frame(egui::Frame::new().fill(BG).inner_margin(egui::Margin::same(8))).show(ctx,|ui|{
   ui.horizontal(|ui|{
    ui.label(RichText::new("02").monospace().size(10.0).color(BLUE));
    ui.label(RichText::new("WORKSPACE").monospace().size(11.0).strong().color(TEXT));
    ui.separator();ui.label(RichText::new("PERSPECTIVE / SHADED WIREFRAME").monospace().size(8.0).color(MUTED));
    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|if ui.small_button("FRAME").clicked(){self.camera=ViewCamera::default();});
   });
   ui.add_space(6.0);
   egui::Frame::new().fill(Color32::from_rgb(8,12,18)).stroke(Stroke::new(1.0_f32,LINE)).corner_radius(egui::CornerRadius::same(8)).show(ui,|ui|{let(_,gizmo_started)=viewport::draw(ui,&mut self.scene,&self.particles,&self.world,&self.rig,&mut self.selected,&mut self.selected_face,&mut self.camera);if gizmo_started{self.checkpoint();self.status="MOVE GIZMO / AXIS LOCKED".into();}});
  });
  egui::TopBottomPanel::bottom("radin-statusbar").exact_height(29.0).frame(egui::Frame::new().fill(Color32::from_rgb(13,17,25)).stroke(Stroke::new(1.0_f32,LINE)).inner_margin(egui::Margin::symmetric(12,5))).show(ctx,|ui|{
   ui.horizontal_centered(|ui|{
    ui.label(RichText::new("●").color(MINT).size(9.0));
    if mobile{
     ui.label(RichText::new(format!("{} OBJECTS",self.scene.items.len())).monospace().size(8.0).color(TEXT));
     ui.separator();ui.label(RichText::new("MCP STDIO").monospace().size(8.0).color(MINT));
    }else{
     ui.label(RichText::new(&self.status).monospace().size(8.0).color(TEXT));
     ui.with_layout(egui::Layout::right_to_left(egui::Align::Center),|ui|{
      ui.label(RichText::new(format!("UNDO {:02}",self.undo.len())).monospace().size(8.0).color(MUTED));
      ui.separator();ui.label(RichText::new(format!("{} OBJECTS",self.scene.items.len())).monospace().size(8.0).color(MUTED));
      ui.separator();ui.label(RichText::new("RADIN / NATIVE").monospace().size(8.0).color(MINT));
     });
    }
   });
  });
  if self.create_open{self.create_drawer(ctx);}
  let _=(&self.show_help,&mcp::TOOL_NAMES);
 }
}
