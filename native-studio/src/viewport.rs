use eframe::egui::{self,Color32,Pos2,Rect,RichText,Stroke,Vec2};
use crate::scene::{Scene,SceneItem};

const VOID:Color32=Color32::from_rgb(8,12,18);
const GRID:Color32=Color32::from_rgb(27,37,49);
const GRID_MAJOR:Color32=Color32::from_rgb(39,51,66);
const MINT:Color32=Color32::from_rgb(190,245,112);
const BLUE:Color32=Color32::from_rgb(93,157,255);
const ORANGE:Color32=Color32::from_rgb(255,174,100);

#[derive(Clone,Copy)]
pub struct ViewCamera{pub yaw:f32,pub pitch:f32,pub zoom:f32}
impl Default for ViewCamera{fn default()->Self{Self{yaw:0.72,pitch:0.48,zoom:1.0}}}

fn project(p:[f32;3],item:&SceneItem,c:ViewCamera,rect:Rect)->Pos2{
 let mut v=[p[0]*item.scale[0],p[1]*item.scale[1],p[2]*item.scale[2]];
 let q=item.rotation;let u=[q[0],q[1],q[2]];
 let uv=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 let uuv=[u[1]*uv[2]-u[2]*uv[1],u[2]*uv[0]-u[0]*uv[2],u[0]*uv[1]-u[1]*uv[0]];
 for i in 0..3{v[i]+=2.0*(q[3]*uv[i]+uuv[i]);}
 let(sy,cy)=c.yaw.sin_cos();let x=v[0]*cy-v[2]*sy;let z=v[0]*sy+v[2]*cy;v[0]=x;v[2]=z;
 let(sp,cp)=c.pitch.sin_cos();let y=v[1]*cp-v[2]*sp;let z=v[1]*sp+v[2]*cp;v[1]=y;v[2]=z;
 for i in 0..3{v[i]+=item.position[i];}
 let scale=rect.height().min(rect.width())*0.085*c.zoom;
 Pos2::new(rect.center().x+v[0]*scale,rect.center().y-v[1]*scale)
}
pub fn draw(ui:&mut egui::Ui,scene:&Scene,selected:Option<u64>,camera:&mut ViewCamera)->egui::Response{
 let available=ui.available_size().max(Vec2::new(220.0,240.0));
 let(rect,response)=ui.allocate_exact_size(available,egui::Sense::drag());
 if response.dragged(){let d=response.drag_delta();camera.yaw+=d.x*0.008;camera.pitch=(camera.pitch+d.y*0.008).clamp(-1.35,1.35);}
 if response.hovered(){let scroll=ui.input(|i|i.smooth_scroll_delta.y);if scroll!=0.0{camera.zoom=(camera.zoom*(1.0+scroll*0.001)).clamp(0.25,4.0);}}
 let painter=ui.painter_at(rect);
 painter.rect_filled(rect,egui::CornerRadius::same(8),VOID);
 let grid=SceneItem{id:0,name:String::new(),kind:String::new(),position:[0.0;3],rotation:[0.0,0.0,0.0,1.0],scale:[1.0;3],properties:serde_json::json!({}),geometry:None};
 for i in -16..=16{
  let major=i%4==0;
  let col=if major{GRID_MAJOR}else{GRID};
  let width=if major{1.0}else{0.55};
  let a=project([i as f32,0.0,-16.0],&grid,*camera,rect);
  let b=project([i as f32,0.0,16.0],&grid,*camera,rect);
  let c=project([-16.0,0.0,i as f32],&grid,*camera,rect);
  let d=project([16.0,0.0,i as f32],&grid,*camera,rect);
  painter.line_segment([a,b],Stroke::new(width,col));
  painter.line_segment([c,d],Stroke::new(width,col));
 }
 let origin=project([0.0;3],&grid,*camera,rect);
 painter.line_segment([origin,origin+Vec2::new(70.0,0.0)],Stroke::new(1.5,Color32::from_rgb(191,83,91)));
 painter.line_segment([origin,origin+Vec2::new(0.0,-70.0)],Stroke::new(1.5,Color32::from_rgb(75,150,220)));
 painter.circle_filled(origin,3.0,MINT);
 painter.text(rect.left_top()+Vec2::new(14.0,13.0),egui::Align2::LEFT_TOP,"R//  SPATIAL CANVAS",egui::FontId::monospace(10.0),Color32::from_rgb(151,173,195));
 painter.text(rect.left_top()+Vec2::new(14.0,29.0),egui::Align2::LEFT_TOP,"ORBIT  /  DRAG      ZOOM  /  SCROLL",egui::FontId::monospace(8.0),Color32::from_rgb(89,109,130));
 painter.text(rect.right_top()+Vec2::new(-14.0,14.0),egui::Align2::RIGHT_TOP,format!("{} OBJECTS",scene.items.len()),egui::FontId::monospace(9.0),Color32::from_rgb(130,151,174));
 for item in &scene.items{
  let Some(mesh)=&item.geometry else{continue};
  let active=Some(item.id)==selected;
  let color=if active{MINT}else{BLUE};
  let mut edges=std::collections::HashSet::new();
  for t in mesh.indices.chunks_exact(3){
   for(a,b)in[(t[0],t[1]),(t[1],t[2]),(t[2],t[0])]{
    let key=if a<b{(a,b)}else{(b,a)};
    if edges.insert(key){
     let p=project(mesh.vertices[a as usize],item,*camera,rect);
     let q=project(mesh.vertices[b as usize],item,*camera,rect);
     painter.line_segment([p,q],Stroke::new(if active{1.35}else{0.8},if active{color}else{color.gamma_multiply(0.72)}));
    }
   }
  }
  let center=project([0.0;3],item,*camera,rect);
  painter.circle_filled(center,if active{4.0}else{2.3},if active{ORANGE}else{BLUE});
  if active{
   painter.circle_stroke(center,9.0,Stroke::new(1.0,MINT));
   painter.text(center+Vec2::new(12.0,-12.0),egui::Align2::LEFT_BOTTOM,item.name.clone(),egui::FontId::monospace(9.0),TEXT_COLOR);
  }
 }
 if scene.items.is_empty(){
  painter.text(rect.center()+Vec2::new(0.0,-10.0),egui::Align2::CENTER_CENTER,"NOTHING HERE. YET.",egui::FontId::monospace(17.0),Color32::from_rgb(160,180,200));
  painter.text(rect.center()+Vec2::new(0.0,15.0),egui::Align2::CENTER_CENTER,"OPEN BUILD TO DROP YOUR FIRST FORM",egui::FontId::monospace(9.0),Color32::from_rgb(93,115,137));
 }
 let _=RichText::new("");
 response
}
const TEXT_COLOR:Color32=Color32::from_rgb(229,237,246);
