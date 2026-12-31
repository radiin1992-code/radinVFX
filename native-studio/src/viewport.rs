use eframe::egui::{self,Color32,Pos2,Rect,Stroke,Vec2};
use crate::scene::{Scene,SceneItem};
#[derive(Clone,Copy)]
pub struct ViewCamera{pub yaw:f32,pub pitch:f32,pub zoom:f32}
impl Default for ViewCamera{fn default()->Self{Self{yaw:0.72,pitch:0.48,zoom:1.0}}}
fn project(p:[f32;3],item:&SceneItem,c:ViewCamera,rect:Rect)->Pos2{
 let mut x=p[0]*item.scale[0];let mut y=p[1]*item.scale[1];let mut z=p[2]*item.scale[2];
 let q=item.rotation;let u=[q[0],q[1],q[2]];let uv=[u[1]*z-u[2]*y,u[2]*x-u[0]*z,u[0]*y-u[1]*x];let uuv=[u[1]*uv[2]-u[2]*uv[1],u[2]*uv[0]-u[0]*uv[2],u[0]*uv[1]-u[1]*uv[0]];x+=2.0*(q[3]*uv[0]+uuv[0]);y+=2.0*(q[3]*uv[1]+uuv[1]);z+=2.0*(q[3]*uv[2]+uuv[2]);
 let (sy,cy)=c.yaw.sin_cos();let nx=x*cy-z*sy;let nz=x*sy+z*cy;x=nx;z=nz;
 let (sp,cp)=c.pitch.sin_cos();let ny=y*cp-z*sp;let nz=y*sp+z*cp;y=ny;z=nz;
 x+=item.position[0];y+=item.position[1];z+=item.position[2];
 let scale=rect.height().min(rect.width())*0.085*c.zoom;
 Pos2::new(rect.center().x+x*scale,rect.center().y-y*scale)
}
pub fn draw(ui:&mut egui::Ui,scene:&Scene,selected:Option<u64>,camera:&mut ViewCamera)->egui::Response{
 let available=ui.available_size().max(Vec2::new(220.0,240.0));
 let (rect,response)=ui.allocate_exact_size(available,egui::Sense::drag());
 if response.dragged(){let d=response.drag_delta();camera.yaw+=d.x*0.008;camera.pitch=(camera.pitch+d.y*0.008).clamp(-1.35,1.35);}
 if response.hovered(){let scroll=ui.input(|i|i.smooth_scroll_delta.y);if scroll!=0.0{camera.zoom=(camera.zoom*(1.0+scroll*0.001)).clamp(0.25,4.0);}}
 let painter=ui.painter_at(rect);painter.rect_filled(rect,4.0,Color32::from_rgb(15,19,27));
 let grid=Color32::from_rgb(38,46,58);
 for i in -10..=10{let a=project([i as f32,0.0,-10.0],&grid_item(),*camera,rect);let b=project([i as f32,0.0,10.0],&grid_item(),*camera,rect);painter.line_segment([a,b],Stroke::new(0.7,grid));let a=project([-10.0,0.0,i as f32],&grid_item(),*camera,rect);let b=project([10.0,0.0,i as f32],&grid_item(),*camera,rect);painter.line_segment([a,b],Stroke::new(0.7,grid));}
 painter.text(rect.left_top()+Vec2::new(12.0,10.0),egui::Align2::LEFT_TOP,"ORTHOGRAPHIC  ·  DRAG TO ORBIT  ·  SCROLL TO ZOOM",egui::FontId::monospace(10.0),Color32::from_rgb(133,151,174));
 for item in &scene.items{
  let Some(mesh)=&item.geometry else{continue};
  let color=if Some(item.id)==selected{Color32::from_rgb(255,184,75)}else{Color32::from_rgb(99,177,218)};
  let mut edges=std::collections::HashSet::new();
  for t in mesh.indices.chunks_exact(3){for(a,b)in[(t[0],t[1]),(t[1],t[2]),(t[2],t[0])]{let key=if a<b{(a,b)}else{(b,a)};if edges.insert(key){let p=project(mesh.vertices[a as usize],item,*camera,rect);let q=project(mesh.vertices[b as usize],item,*camera,rect);painter.line_segment([p,q],Stroke::new(if Some(item.id)==selected{1.35}else{0.8},color));}}}
  let center=project([0.0;3],item,*camera,rect);painter.circle_filled(center,if Some(item.id)==selected{4.0}else{2.5},color);
 }
 if scene.items.is_empty(){painter.text(rect.center(),egui::Align2::CENTER_CENTER,"CREATE A MESH TO START",egui::FontId::monospace(15.0),Color32::from_rgb(130,146,166));}
 response
}
fn grid_item()->SceneItem{SceneItem{id:0,name:String::new(),kind:String::new(),position:[0.0;3],rotation:[0.0,0.0,0.0,1.0],scale:[1.0;3],properties:serde_json::json!({}),geometry:None}}
