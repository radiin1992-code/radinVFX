use eframe::egui::{self,Color32,Pos2,Rect,Stroke,Vec2};
use crate::scene::{Scene,SceneItem};

const VOID:Color32=Color32::from_rgb(8,12,18);
const GRID:Color32=Color32::from_rgb(27,37,49);
const GRID_MAJOR:Color32=Color32::from_rgb(42,56,72);
const MINT:Color32=Color32::from_rgb(190,245,112);
const BLUE:Color32=Color32::from_rgb(93,157,255);
const ORANGE:Color32=Color32::from_rgb(255,174,100);
const TEXT:Color32=Color32::from_rgb(229,237,246);

#[derive(Clone,Copy)]
pub struct ViewCamera{pub yaw:f32,pub pitch:f32,pub zoom:f32,pub active_axis:i8,pub active_object:Option<u64>}
impl Default for ViewCamera{fn default()->Self{Self{yaw:0.72,pitch:0.48,zoom:1.0,active_axis:-1,active_object:None}}}
#[derive(Clone,Copy)]
struct Projected{screen:Pos2,depth:f32,view:[f32;3]}

fn project(p:[f32;3],item:&SceneItem,c:ViewCamera,rect:Rect)->Projected{
 let mut v=[p[0]*item.scale[0],p[1]*item.scale[1],p[2]*item.scale[2]];
 let q=item.rotation;let u=[q[0],q[1],q[2]];
 let uv=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 let uuv=[u[1]*uv[2]-u[2]*uv[1],u[2]*uv[0]-u[0]*uv[2],u[0]*uv[1]-u[1]*uv[0]];
 for i in 0..3{v[i]+=2.0*(q[3]*uv[i]+uuv[i]);}
 for i in 0..3{v[i]+=item.position[i];}
 let(sy,cy)=c.yaw.sin_cos();let x=v[0]*cy-v[2]*sy;let z=v[0]*sy+v[2]*cy;v[0]=x;v[2]=z;
 let(sp,cp)=c.pitch.sin_cos();let y=v[1]*cp-v[2]*sp;let z=v[1]*sp+v[2]*cp;v[1]=y;v[2]=z;
 let distance=18.0/c.zoom;
 let depth=(distance-v[2]).max(0.2);
 let focal=rect.height().min(rect.width())*0.86;
 let factor=focal/depth;
 Projected{screen:Pos2::new(rect.center().x+v[0]*factor,rect.center().y-v[1]*factor),depth,view:v}
}
fn point_in_triangle(p:Pos2,a:Pos2,b:Pos2,c:Pos2)->bool{
 let cross=|u:Pos2,v:Pos2,w:Pos2|(v.x-u.x)*(w.y-u.y)-(v.y-u.y)*(w.x-u.x);
 let d1=cross(a,b,p);let d2=cross(b,c,p);let d3=cross(c,a,p);
 let neg=d1<0.0||d2<0.0||d3<0.0;let pos=d1>0.0||d2>0.0||d3>0.0;
 !(neg&&pos)
}
fn material_color(item:&SceneItem)->Color32{
 let values=item.properties.get("materialColor").and_then(|v|v.as_array());
 let channel=|i:usize,default:u8|values.and_then(|a|a.get(i)).and_then(|v|v.as_u64()).map(|v|v.min(255)as u8).unwrap_or(default);
 Color32::from_rgba_unmultiplied(channel(0,93),channel(1,157),channel(2,255),channel(3,255))
}
fn lit_color(base:Color32,intensity:f32)->Color32{
 let k=intensity.clamp(0.18,1.0);
 Color32::from_rgb((base.r() as f32*k) as u8,(base.g() as f32*k) as u8,(base.b() as f32*k) as u8)
}
pub fn draw(ui:&mut egui::Ui,scene:&mut Scene,particles:&crate::particles::ParticleSystem,world:&crate::world::WorldSettings,rig:&crate::rig::Rig,selected:&mut Option<u64>,selected_face:&mut Option<usize>,camera:&mut ViewCamera)->(egui::Response,bool){
 let available=ui.available_size().max(Vec2::new(220.0,240.0));
 let(rect,response)=ui.allocate_exact_size(available,egui::Sense::click_and_drag());
 let grid=SceneItem{id:0,name:String::new(),kind:String::new(),position:[0.0;3],rotation:[0.0,0.0,0.0,1.0],scale:[1.0;3],properties:serde_json::json!({}),geometry:None};
 let mobile=rect.width()<720.0;
 let mut gizmo_started=false;
 if response.drag_started(){
  let pointer=response.interact_pointer_pos();
  let mut axis_hit=None;
  if let (Some(id),Some(pointer))=(*selected,pointer){
   if let Some(item)=scene.items.iter().find(|x|x.id==id){
    let mut anchor=grid.clone();anchor.position=item.position;
    let ends=[project([1.0,0.0,0.0],&anchor,*camera,rect).screen,project([0.0,1.0,0.0],&anchor,*camera,rect).screen,project([0.0,0.0,1.0],&anchor,*camera,rect).screen];
    for axis in 0..3{let d=pointer.distance(ends[axis]);if d<(if mobile{24.0}else{13.0})&&axis_hit.map(|(_,best)|d<best).unwrap_or(true){axis_hit=Some((axis,d));}}
    if let Some((axis,_))=axis_hit{camera.active_axis=axis as i8;camera.active_object=Some(id);gizmo_started=true;}
   }
  }
  if !gizmo_started{camera.active_axis=-1;camera.active_object=None;}
 }
 if response.dragged(){
  if camera.active_axis>=0{
   if !gizmo_started{
    if let Some(id)=camera.active_object{
     if let Some(item)=scene.get_mut(id){
      let axis=camera.active_axis as usize;
      let mut anchor=grid.clone();anchor.position=item.position;
      let mut end_anchor=anchor.clone();end_anchor.position[axis]+=1.0;
      let origin=project([0.0;3],&anchor,*camera,rect).screen;
      let end=project([0.0;3],&end_anchor,*camera,rect).screen;
      let axis_screen=end-origin;let denom=axis_screen.x*axis_screen.x+axis_screen.y*axis_screen.y;
      if denom>0.0001{let delta=ui.input(|i|i.pointer.delta());let amount=(delta.x*axis_screen.x+delta.y*axis_screen.y)/denom;item.position[axis]+=amount;}
     }
    }
   }
  }else if !response.drag_started(){
   let d=ui.input(|i|i.pointer.delta());camera.yaw+=d.x*0.008;camera.pitch=(camera.pitch+d.y*0.008).clamp(-1.35,1.35);
  }
 }
 if response.drag_stopped(){camera.active_axis=-1;camera.active_object=None;}
 if response.hovered(){let scroll=ui.input(|i|i.smooth_scroll_delta.y);if scroll!=0.0{camera.zoom=(camera.zoom*(1.0+scroll*0.001)).clamp(0.35,3.5);}}
 let painter=ui.painter_at(rect);
 let bg=Color32::from_rgb(world.background[0],world.background[1],world.background[2]);
 painter.rect_filled(rect,egui::CornerRadius::same(8),bg);
 let grid_color=Color32::from_rgb(world.grid[0],world.grid[1],world.grid[2]);
 let grid_major=Color32::from_rgb((world.grid[0] as u16+15).min(255)as u8,(world.grid[1] as u16+18).min(255)as u8,(world.grid[2] as u16+22).min(255)as u8);

 for i in -18..=18{
  let major=i%4==0;let col=if major{grid_major}else{grid_color};let width=if major{1.0_f32}else{0.55_f32};
  let a=project([i as f32,0.0,-18.0],&grid,*camera,rect).screen;
  let b=project([i as f32,0.0,18.0],&grid,*camera,rect).screen;
  let c=project([-18.0,0.0,i as f32],&grid,*camera,rect).screen;
  let d=project([18.0,0.0,i as f32],&grid,*camera,rect).screen;
  painter.line_segment([a,b],Stroke::new(width,col));
  painter.line_segment([c,d],Stroke::new(width,col));
 }
 let origin=project([0.0;3],&grid,*camera,rect).screen;
 let axis_x=project([2.0,0.0,0.0],&grid,*camera,rect).screen;
 let axis_z=project([0.0,0.0,2.0],&grid,*camera,rect).screen;
 painter.line_segment([origin,axis_x],Stroke::new(2.0,Color32::from_rgb(198,82,91)));
 painter.line_segment([origin,axis_z],Stroke::new(2.0,Color32::from_rgb(75,150,220)));
 painter.circle_filled(origin,3.0,MINT);
 painter.text(rect.left_top()+Vec2::new(14.0,13.0),egui::Align2::LEFT_TOP,"R//  SPATIAL CANVAS",egui::FontId::monospace(10.0),Color32::from_rgb(151,173,195));
 painter.text(rect.left_top()+Vec2::new(14.0,29.0),egui::Align2::LEFT_TOP,"PERSPECTIVE  /  ORBIT: DRAG  /  ZOOM: SCROLL",egui::FontId::monospace(8.0),Color32::from_rgb(89,109,130));
 painter.text(rect.right_top()+Vec2::new(-14.0,14.0),egui::Align2::RIGHT_TOP,format!("{:02} OBJECTS",scene.items.len()),egui::FontId::monospace(9.0),Color32::from_rgb(130,151,174));

 let mut pick:Option<(u64,usize,f32)>=None;
 for item in &scene.items{
  let Some(mesh)=&item.geometry else{continue};
  let active=Some(item.id)==*selected;
  let material=material_color(item);
  let metallic=item.properties.get("metallic").and_then(|v|v.as_f64()).unwrap_or(0.0)as f32;
  let roughness=item.properties.get("roughness").and_then(|v|v.as_f64()).unwrap_or(0.55)as f32;
  let emission=item.properties.get("emission").and_then(|v|v.as_f64()).unwrap_or(0.0)as f32;
  let base=if active{Color32::from_rgba_unmultiplied(material.r().saturating_add(35),material.g().saturating_add(25),material.b().saturating_add(15),material.a())}else{material};
  let projected:Vec<Projected>=mesh.vertices.iter().map(|p|project(*p,item,*camera,rect)).collect();
  let mut faces:Vec<(f32,usize,[Pos2;3],Color32)>=Vec::with_capacity(mesh.indices.len()/3);
  for (face_index,tri) in mesh.indices.chunks_exact(3).enumerate(){
   let a=projected[tri[0] as usize];let b=projected[tri[1] as usize];let c=projected[tri[2] as usize];
   if a.depth<=0.2||b.depth<=0.2||c.depth<=0.2{continue}
   if let Some(pointer)=response.interact_pointer_pos(){
    if point_in_triangle(pointer,a.screen,b.screen,c.screen){
     let depth=(a.depth+b.depth+c.depth)/3.0;
     if pick.map(|(_,_,d)|depth<d).unwrap_or(true){pick=Some((item.id,face_index,depth));}
    }
   }
   let u=[b.view[0]-a.view[0],b.view[1]-a.view[1],b.view[2]-a.view[2]];
   let v=[c.view[0]-a.view[0],c.view[1]-a.view[1],c.view[2]-a.view[2]];
   let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
   let nl=(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]).sqrt().max(1.0e-6);
   let light=[-0.35_f32,0.78_f32,0.52_f32];
   let diffuse=(n[0]*light[0]+n[1]*light[1]+n[2]*light[2]).abs()/nl;
   let specular=(1.0-roughness).powi(2)*metallic*0.65;let shade=((world.ambient+world.key_light*diffuse+specular).clamp(0.0,2.0)*world.exposure+emission*0.25).clamp(0.05,2.0);
   let mut face_color=if active&&*selected_face==Some(face_index){ORANGE}else{lit_color(base,shade)};
   if world.fog_enabled{
    let fog_t=((((a.depth+b.depth+c.depth)/3.0)-world.fog_start)/(world.fog_end-world.fog_start).max(0.001)).clamp(0.0,1.0);
    let fog=Color32::from_rgb(world.fog_color[0],world.fog_color[1],world.fog_color[2]);
    face_color=Color32::from_rgb((face_color.r()as f32*(1.0-fog_t)+fog.r()as f32*fog_t)as u8,(face_color.g()as f32*(1.0-fog_t)+fog.g()as f32*fog_t)as u8,(face_color.b()as f32*(1.0-fog_t)+fog.b()as f32*fog_t)as u8);
   }
   faces.push(((a.depth+b.depth+c.depth)/3.0,face_index,[a.screen,b.screen,c.screen],face_color));
  }
  faces.sort_by(|a,b|b.0.total_cmp(&a.0));
  for(_,_,points,color)in faces{
   painter.add(egui::Shape::convex_polygon(points.to_vec(),color,Stroke::new(0.55,if emission>0.01{Color32::from_rgb(160,105,255)}else{Color32::from_rgb(12,18,26)})));
  }
  let mut edges=std::collections::HashSet::new();
  for t in mesh.indices.chunks_exact(3){
   for(a,b)in[(t[0],t[1]),(t[1],t[2]),(t[2],t[0])]{
    let key=if a<b{(a,b)}else{(b,a)};
    if edges.insert(key){
     let p=projected[a as usize];let q=projected[b as usize];
     if p.depth>0.2&&q.depth>0.2{
      painter.line_segment([p.screen,q.screen],Stroke::new(if active{1.15}else{0.55},if active{base}else{base.gamma_multiply(0.50)}));
     }
    }
   }
  }
  if active{
   if let Some(face_index)=*selected_face{
    let start=face_index*3;
    if start+2<mesh.indices.len(){
     let tri=&mesh.indices[start..start+3];
     for(a,b)in[(tri[0],tri[1]),(tri[1],tri[2]),(tri[2],tri[0])]{
      painter.line_segment([projected[a as usize].screen,projected[b as usize].screen],Stroke::new(2.4,ORANGE));
     }
    }
   }
  }
  let center=project([0.0;3],item,*camera,rect).screen;
  painter.circle_filled(center,if active{4.0}else{2.2},if active{ORANGE}else{BLUE});
  if active{
   painter.circle_stroke(center,9.0,Stroke::new(1.0,MINT));
   painter.text(center+Vec2::new(12.0,-12.0),egui::Align2::LEFT_BOTTOM,item.name.clone(),egui::FontId::monospace(9.0),TEXT);
   let mut axis_item=grid.clone();axis_item.position=item.position;
   let gx=project([1.0,0.0,0.0],&axis_item,*camera,rect).screen;
   let gy=project([0.0,1.0,0.0],&axis_item,*camera,rect).screen;
   let gz=project([0.0,0.0,1.0],&axis_item,*camera,rect).screen;
   painter.line_segment([center,gx],Stroke::new(if mobile{3.0}else{2.0},Color32::from_rgb(222,91,100)));
   painter.line_segment([center,gy],Stroke::new(if mobile{3.0}else{2.0},MINT));
   painter.line_segment([center,gz],Stroke::new(if mobile{3.0}else{2.0},BLUE));
   painter.circle_filled(gx,if mobile{7.0}else{4.0},Color32::from_rgb(222,91,100));
   painter.circle_filled(gy,if mobile{7.0}else{4.0},MINT);
   painter.circle_filled(gz,if mobile{7.0}else{4.0},BLUE);
  }
 }
 // Draw editable skeleton bones over the scene.
 for bone in &rig.bones{
  let head=project(bone.head,&grid,*camera,rect);
  let tail=project(bone.tail,&grid,*camera,rect);
  if head.depth>0.2&&tail.depth>0.2{
   painter.line_segment([head.screen,tail.screen],Stroke::new(3.0,Color32::from_rgb(190,95,255)));
   painter.circle_filled(head.screen,4.0,Color32::from_rgb(255,190,90));
   painter.circle_filled(tail.screen,3.0,Color32::from_rgb(110,190,255));
   painter.text(tail.screen+Vec2::new(5.0,-5.0),egui::Align2::LEFT_BOTTOM,&bone.name,egui::FontId::monospace(8.0),Color32::from_rgb(220,190,255));
  }
 }
 // Draw live particle simulation in the same perspective canvas as scene geometry.
 for particle in &particles.particles{
  let point=project(particle.position,&grid,*camera,rect);
  if point.depth>0.2{
   let fade=(1.0-particle.age/particle.lifetime.max(0.001)).clamp(0.0,1.0);
   let radius=(particles.settings.size*rect.height()*0.22/point.depth).clamp(1.0,18.0);
   let color=Color32::from_rgba_unmultiplied(255,176,96,(fade*225.0)as u8);
   painter.circle_filled(point.screen,radius,color);
   painter.circle_stroke(point.screen,radius,Stroke::new(0.7,Color32::from_rgba_unmultiplied(255,224,175,(fade*150.0)as u8)));
  }
 }
 if response.clicked(){
  if let Some((id,face,_))=pick{*selected=Some(id);*selected_face=Some(face);}else{*selected=None;*selected_face=None;}
 }
 if scene.items.is_empty(){
  painter.text(rect.center()+Vec2::new(0.0,-10.0),egui::Align2::CENTER_CENTER,"NOTHING HERE. YET.",egui::FontId::monospace(17.0),Color32::from_rgb(160,180,200));
  painter.text(rect.center()+Vec2::new(0.0,15.0),egui::Align2::CENTER_CENTER,"OPEN BUILD TO DROP YOUR FIRST FORM",egui::FontId::monospace(9.0),Color32::from_rgb(93,115,137));
 }
 (response,gizmo_started)
}
