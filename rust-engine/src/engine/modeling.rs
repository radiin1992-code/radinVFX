use super::mesh::{Face, Mesh, Vec3};
use std::collections::{HashMap, HashSet};

pub fn extrude_faces(mesh:&Mesh,face_ids:&[usize],distance:f32)->Result<Mesh,String>{
 let selected:HashSet<usize>=face_ids.iter().copied().filter(|i|*i<mesh.faces.len()).collect();
 if selected.is_empty(){return Err("Select at least one valid face to extrude".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 let edge_faces=mesh.edges();let mut normal_sum=vec![Vec3::ZERO;mesh.vertices.len()];
 for(i,f)in mesh.faces.iter().enumerate(){if selected.contains(&i){let n=mesh.face_normal(f);for id in &f.vertices{normal_sum[*id as usize]=normal_sum[*id as usize]+n}}}
 let mut top=HashMap::<u32,u32>::new();for(i,n)in normal_sum.iter().enumerate(){if n.length()>1e-8{top.insert(i as u32,out.add_vertex(mesh.vertices[i]+n.normalized()*distance));}}
 let mut selected_faces=Vec::new();
 for(i,f)in mesh.faces.iter().enumerate(){if selected.contains(&i){let mut nf=f.clone();for id in &mut nf.vertices{*id=*top.get(id).ok_or("Extrude could not resolve a selected vertex")?}selected_faces.push(nf)}else{out.faces.push(f.clone())}}
 for(i,f)in mesh.faces.iter().enumerate(){if !selected.contains(&i){continue}for(a,b)in f.edges(){let key=if a<b{[a,b]}else{[b,a]};let adjacent=edge_faces.get(&key).map(Vec::as_slice).unwrap_or(&[]);let selected_count=adjacent.iter().filter(|fi|selected.contains(*fi)).count();if selected_count==1{let(na,nb)=(top[&a],top[&b]);let mut side=Face::new(vec![a,b,nb,na]);side.material=f.material;side.smooth=f.smooth;let ia=f.vertices.iter().position(|v|*v==a).unwrap_or(0);let ib=f.vertices.iter().position(|v|*v==b).unwrap_or(0);let ua=f.uvs.get(ia).copied().unwrap_or([0.0,0.0]);let ub=f.uvs.get(ib).copied().unwrap_or([0.0,0.0]);side.uvs=vec![ua,ub,ub,ua];out.faces.push(side)}}}
 out.faces.extend(selected_faces);out.compact();let report=out.report();if !report.valid{return Err("Extrude produced invalid mesh topology".into())}Ok(out)
}

pub fn inset_face(mesh:&Mesh,face_index:usize,amount:f32)->Result<Mesh,String>{
 let f=mesh.faces.get(face_index).ok_or("Face index is out of range")?;if f.vertices.len()<3{return Err("Cannot inset a face with fewer than three vertices".into())}
 let t=amount.clamp(0.01,0.95);let center=mesh.face_center(f);let mut out=mesh.clone();let mut inner=Vec::with_capacity(f.vertices.len());
 for id in &f.vertices{let p=mesh.vertices[*id as usize].lerp(center,t);inner.push(out.add_vertex(p))}
 let mut replacement=Vec::new();for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let mut side=Face::new(vec![f.vertices[i],f.vertices[j],inner[j],inner[i]]);side.material=f.material;side.smooth=f.smooth;replacement.push(side)}
 let mut inside=Face::new(inner);inside.material=f.material;inside.smooth=f.smooth;replacement.push(inside);
 out.faces.splice(face_index..=face_index,replacement);out.compact();Ok(out)
}

pub fn subdivide(mesh:&Mesh)->Result<Mesh,String>{
 let edge_faces=mesh.edges();let face_points:Vec<Vec3>=mesh.faces.iter().map(|f|mesh.face_center(f)).collect();
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:Vec::new()};
 let mut face_point_ids=Vec::with_capacity(mesh.faces.len());
 for p in &face_points{face_point_ids.push(out.add_vertex(*p))}
 let mut edge_point_ids=HashMap::<[u32;2],u32>::new();
 for (edge,adjacent) in &edge_faces{
  let(a,b)=(mesh.vertices[edge[0]as usize],mesh.vertices[edge[1]as usize]);
  let point=if adjacent.len()==2{(a+b+face_points[adjacent[0]]+face_points[adjacent[1]])*0.25}else{a.lerp(b,0.5)};
  let id=out.add_vertex(point);edge_point_ids.insert(*edge,id);
 }
 let mut vertex_faces=vec![Vec::<usize>::new();mesh.vertices.len()];
 let mut vertex_edges=vec![Vec::<[u32;2]>::new();mesh.vertices.len()];
 for(fi,f)in mesh.faces.iter().enumerate(){for v in &f.vertices{vertex_faces[*v as usize].push(fi)}}
 for edge in edge_faces.keys(){vertex_edges[edge[0]as usize].push(*edge);vertex_edges[edge[1]as usize].push(*edge)}
 for vi in 0..mesh.vertices.len(){
  let p=mesh.vertices[vi];let boundary:Vec<u32>=vertex_edges[vi].iter().filter(|e|edge_faces.get(*e).is_some_and(|faces|faces.len()==1)).map(|e|if e[0]==vi as u32{e[1]}else{e[0]}).collect();
  let next=if boundary.len()==2{(p*6.0+mesh.vertices[boundary[0]as usize]+mesh.vertices[boundary[1]as usize])*0.125}
  else if boundary.len()>2||vertex_faces[vi].is_empty(){p}
  else{let n=vertex_faces[vi].len()as f32;let favg=vertex_faces[vi].iter().fold(Vec3::ZERO,|a,fi|a+face_points[*fi])/n;let ravg=vertex_edges[vi].iter().fold(Vec3::ZERO,|a,e|a+mesh.vertices[e[0]as usize].lerp(mesh.vertices[e[1]as usize],0.5))/vertex_edges[vi].len().max(1)as f32;(favg+ravg*2.0+p*(n-3.0))/n};
  out.vertices[vi]=next;
 }
 for (fi,f) in mesh.faces.iter().enumerate(){
  if f.vertices.len()<3{continue}let n=f.vertices.len();let center_uv=if f.uvs.len()==n{f.uvs.iter().fold([0.0,0.0],|a,u|[a[0]+u[0]/n as f32,a[1]+u[1]/n as f32])}else{[0.0,0.0]};
  for i in 0..n{let j=(i+1)%n;let prev=(i+n-1)%n;let a=f.vertices[i];let b=f.vertices[j];let e1=if a<b{[a,b]}else{[b,a]};let pa=f.vertices[prev];let e0=if pa<a{[pa,a]}else{[a,pa]};
   let mut q=Face::new(vec![a,edge_point_ids[&e1],face_point_ids[fi],edge_point_ids[&e0]]);
   q.material=f.material;q.smooth=f.smooth;
   if f.uvs.len()==n{let uv=f.uvs[i];let uv_next=f.uvs[j];let uv_prev=f.uvs[prev];q.uvs=vec![uv,[(uv[0]+uv_next[0])*0.5,(uv[1]+uv_next[1])*0.5],center_uv,[(uv[0]+uv_prev[0])*0.5,(uv[1]+uv_prev[1])*0.5]]}
   out.faces.push(q)
  }
 }
 for edge in &mesh.loose_edges{let key=if edge[0]<edge[1]{*edge}else{[edge[1],edge[0]]};if let Some(mid)=edge_point_ids.get(&key){out.loose_edges.push([edge[0],*mid]);out.loose_edges.push([*mid,edge[1]])}}
 out.compact();let r=out.report();if !r.valid{return Err("Catmull-Clark subdivision produced invalid mesh topology".into())}Ok(out)
}
fn bevel_cut(mesh:&Mesh,out:&mut Mesh,cache:&mut HashMap<(u32,u32),u32>,a:u32,b:u32,width:f32)->u32{
 if let Some(id)=cache.get(&(a,b)){return *id}let pa=mesh.vertices[a as usize];let pb=mesh.vertices[b as usize];let t=(width/pa.distance(pb).max(1e-6)).clamp(0.001,0.49);let id=out.add_vertex(pa.lerp(pb,t));cache.insert((a,b),id);id
}
pub fn bevel(mesh:&Mesh,width:f32)->Result<Mesh,String>{
 if width<=0.0{return Ok(mesh.clone())}if mesh.faces.is_empty(){return Err("Bevel requires polygon faces".into())}
 let width=width.clamp(0.0001,1000.0);let mut out=Mesh{name:mesh.name.clone(),..Mesh::default()};let mut cache=HashMap::<(u32,u32),u32>::new();let mut around=vec![HashSet::<u32>::new();mesh.vertices.len()];let mut vertex_material=vec![0u16;mesh.vertices.len()];let mut material_set=vec![false;mesh.vertices.len()];
 for f in &mesh.faces{
  if f.vertices.len()<3{continue}let mut q=Face::new(Vec::with_capacity(f.vertices.len()*2));q.uvs.clear();q.material=f.material;q.smooth=f.smooth;
  for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let a=f.vertices[i];let b=f.vertices[j];let pa=bevel_cut(mesh,&mut out,&mut cache,a,b,width);let pb=bevel_cut(mesh,&mut out,&mut cache,b,a,width);q.vertices.push(pa);q.vertices.push(pb);around[a as usize].insert(pa);around[b as usize].insert(pb);if !material_set[a as usize]{vertex_material[a as usize]=f.material;material_set[a as usize]=true}if !material_set[b as usize]{vertex_material[b as usize]=f.material;material_set[b as usize]=true}
   if f.uvs.len()==f.vertices.len(){let ua=f.uvs[i];let ub=f.uvs[j];q.uvs.push([ua[0]+(ub[0]-ua[0])*(width/mesh.vertices[a as usize].distance(mesh.vertices[b as usize]).max(1e-6)).clamp(0.001,0.49),ua[1]+(ub[1]-ua[1])*(width/mesh.vertices[a as usize].distance(mesh.vertices[b as usize]).max(1e-6)).clamp(0.001,0.49)]);let t=(width/mesh.vertices[a as usize].distance(mesh.vertices[b as usize]).max(1e-6)).clamp(0.001,0.49);q.uvs.push([ub[0]+(ua[0]-ub[0])*t,ub[1]+(ua[1]-ub[1])*t])}
  }out.faces.push(q)
 }
 let normals=mesh.vertex_normals();for(vi,ids)in around.iter().enumerate(){if ids.len()<3{continue}let n=normals[vi].normalized();let helper=if n.z().abs()<0.9{Vec3::new(0.0,0.0,1.0)}else{Vec3::new(1.0,0.0,0.0)};let tangent=n.cross(helper).normalized();let bitangent=n.cross(tangent).normalized();let origin=mesh.vertices[vi];let mut ordered:Vec<u32>=ids.iter().copied().collect();ordered.sort_by(|a,b|{let pa=out.vertices[*a as usize]-origin;let pb=out.vertices[*b as usize]-origin;let aa=pa.dot(bitangent).atan2(pa.dot(tangent));let ab=pb.dot(bitangent).atan2(pb.dot(tangent));aa.total_cmp(&ab)});let mut patch=Face::new(ordered);patch.material=vertex_material[vi];out.faces.push(patch)}
 out.compact();let report=out.report();if !report.valid{return Err("Bevel produced invalid mesh topology".into())}Ok(out)
}
fn edge_key(a:u32,b:u32)->[u32;2]{if a<b{[a,b]}else{[b,a]}}
fn edge_path(edge:[u32;2],from:u32,cuts:&HashMap<[u32;2],Vec<u32>>)->Vec<u32>{let mids=cuts.get(&edge).cloned().unwrap_or_default();if from==edge[0]{std::iter::once(edge[0]).chain(mids).chain(std::iter::once(edge[1])).collect()}else{std::iter::once(edge[1]).chain(mids.into_iter().rev()).chain(std::iter::once(edge[0])).collect()}}
pub fn loop_cut(mesh:&Mesh,edge:[u32;2],cuts_count:usize,slide:f32)->Result<Mesh,String>{
 if edge[0]as usize>=mesh.vertices.len()||edge[1]as usize>=mesh.vertices.len()||edge[0]==edge[1]{return Err("Loop cut edge is invalid".into())}
 let cuts_count=cuts_count.clamp(1,32);let adjacency=mesh.edges();let start=edge_key(edge[0],edge[1]);if !adjacency.contains_key(&start){return Err("Loop cut edge does not exist in the mesh".into())}
 let mut loop_edges=HashSet::new();let mut queue=vec![start];
 while let Some(current)=queue.pop(){if !loop_edges.insert(current){continue}if let Some(faces)=adjacency.get(&current){for fi in faces{let f=&mesh.faces[*fi];if f.vertices.len()!=4{continue}for i in 0..4{let a=f.vertices[i];let b=f.vertices[(i+1)%4];if edge_key(a,b)==current{let opposite=edge_key(f.vertices[(i+2)%4],f.vertices[(i+3)%4]);if !loop_edges.contains(&opposite){queue.push(opposite)}break}}}}}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:Vec::new()};let mut cut_points=HashMap::<[u32;2],Vec<u32>>::new();
 for e in &loop_edges{let a=mesh.vertices[e[0]as usize];let b=mesh.vertices[e[1]as usize];let mut mids=Vec::new();for i in 1..=cuts_count{let t=(i as f32/(cuts_count+1)as f32+slide.clamp(-1.0,1.0)*0.35/(cuts_count+1)as f32).clamp(0.001,0.999);mids.push(out.add_vertex(a.lerp(b,t)))}cut_points.insert(*e,mids);}
 for f in &mesh.faces{
  let n=f.vertices.len();if n<3{continue}
  let pair=(0..n).find(|i|n==4&&loop_edges.contains(&edge_key(f.vertices[*i],f.vertices[(*i+1)%n]))&&loop_edges.contains(&edge_key(f.vertices[(*i+2)%n],f.vertices[(*i+3)%n])));
  if let Some(i)=pair{let path1=edge_path(edge_key(f.vertices[i],f.vertices[(i+1)%4]),f.vertices[i],&cut_points);let path2=edge_path(edge_key(f.vertices[(i+2)%4],f.vertices[(i+3)%4]),f.vertices[(i+2)%4],&cut_points);let segments=cuts_count+1;
   let uv1:Vec<[f32;2]>=(0..=segments).map(|k|{let t=k as f32/segments as f32;let a=f.uvs.get(i).copied().unwrap_or([0.0,0.0]);let b=f.uvs.get((i+1)%4).copied().unwrap_or([0.0,0.0]);[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}).collect();
   let uv2:Vec<[f32;2]>=(0..=segments).map(|k|{let t=k as f32/segments as f32;let a=f.uvs.get((i+2)%4).copied().unwrap_or([0.0,0.0]);let b=f.uvs.get((i+3)%4).copied().unwrap_or([0.0,0.0]);[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}).collect();
   for k in 0..segments{let mut q=Face::new(vec![path1[k],path1[k+1],path2[segments-1-k],path2[segments-k]]);q.material=f.material;q.smooth=f.smooth;if f.uvs.len()==4{q.uvs=vec![uv1[k],uv1[k+1],uv2[segments-1-k],uv2[segments-k]]}out.faces.push(q)}
  }else{let mut q=Face::new(Vec::new());q.uvs.clear();q.material=f.material;q.smooth=f.smooth;for i in 0..n{let a=f.vertices[i];let b=f.vertices[(i+1)%n];q.vertices.push(a);if let Some(mids)=cut_points.get(&edge_key(a,b)){if a<b{q.vertices.extend(mids.iter().copied())}else{q.vertices.extend(mids.iter().rev().copied())}}if f.uvs.len()==n{let ua=f.uvs[i];let ub=f.uvs[(i+1)%n];q.uvs.push(ua);if cut_points.contains_key(&edge_key(a,b)){for k in 1..=cuts_count{let t=k as f32/(cuts_count+1)as f32;q.uvs.push([ua[0]+(ub[0]-ua[0])*t,ua[1]+(ub[1]-ua[1])*t])}}}}if f.uvs.len()!=n{q.uvs.clear()}out.faces.push(q)}
 }
 for e in &mesh.loose_edges{let key=edge_key(e[0],e[1]);if cut_points.contains_key(&key){let path=edge_path(key,e[0],&cut_points);for pair in path.windows(2){out.loose_edges.push([pair[0],pair[1]])}}else{out.loose_edges.push(*e)}}
 out.compact();if !out.report().valid{return Err("Loop cut generated invalid mesh topology".into())}Ok(out)
}
pub fn bisect_plane(mesh:&Mesh,point:Vec3,normal:Vec3,keep_positive:bool,fill:bool)->Result<Mesh,String>{
 let n=normal.normalized();if n.length()<1e-6{return Err("Bisect plane normal cannot be zero".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:Vec::new()};let mut cuts=HashMap::<[u32;2],u32>::new();let mut cut_segments=Vec::<[u32;2]>::new();
 for f in &mesh.faces{let count=f.vertices.len();if count<3{continue}let mut ids=Vec::new();let mut uvs=Vec::new();let mut intersections=Vec::new();
  for i in 0..count{let j=(i+1)%count;let a=f.vertices[i];let b=f.vertices[j];let pa=mesh.vertices[a as usize];let pb=mesh.vertices[b as usize];let mut da=(pa-point).dot(n);let mut db=(pb-point).dot(n);if !keep_positive{da=-da;db=-db}let inside_a=da>=-1e-6;let inside_b=db>=-1e-6;
   if inside_a{ids.push(a);if f.uvs.len()==count{uvs.push(f.uvs[i])}}
   if inside_a!=inside_b{let key=edge_key(a,b);let id=*cuts.entry(key).or_insert_with(||{let t=(da/(da-db)).clamp(0.0,1.0);out.add_vertex(pa.lerp(pb,t))});ids.push(id);if f.uvs.len()==count{let t=(da/(da-db)).clamp(0.0,1.0);let ua=f.uvs[i];let ub=f.uvs[j];uvs.push([ua[0]+(ub[0]-ua[0])*t,ua[1]+(ub[1]-ua[1])*t])}intersections.push(id)}
  }
  if intersections.len()==2&&intersections[0]!=intersections[1]{cut_segments.push([intersections[0],intersections[1]])}
  ids.dedup();if ids.len()>=3{let mut q=Face::new(ids);if f.uvs.len()==count{q.uvs=uvs}q.material=f.material;q.smooth=f.smooth;out.faces.push(q)}
 }
 if out.faces.is_empty(){return Err("Bisect plane removed the entire mesh".into())}
 for edge in &mesh.loose_edges{let a=mesh.vertices[edge[0]as usize];let b=mesh.vertices[edge[1]as usize];let da=(a-point).dot(n)*(if keep_positive{1.0}else{-1.0});let db=(b-point).dot(n)*(if keep_positive{1.0}else{-1.0});if da>=-1e-6&&db>=-1e-6{out.loose_edges.push(*edge)}else if (da>=-1e-6)!=(db>=-1e-6){let key=edge_key(edge[0],edge[1]);let id=*cuts.entry(key).or_insert_with(||out.add_vertex(a.lerp(b,(da/(da-db)).clamp(0.0,1.0))));let kept=if da>=-1e-6{edge[0]}else{edge[1]};out.loose_edges.push([kept,id])}}
 out.compact();if fill{let(capped,_)=fill_holes(&out)?;out=capped}
 if !out.report().valid{return Err("Bisect produced invalid mesh topology".into())}Ok(out)
}
pub fn recalculate_normals(mesh:&Mesh,inside:bool)->Result<Mesh,String>{
 let adjacency=mesh.edges();let mut links=vec![Vec::<(usize,bool)>::new();mesh.faces.len()];
 for(edge,faces)in &adjacency{if faces.len()!=2{continue}let direction=|fi:usize|{let f=&mesh.faces[fi];(0..f.vertices.len()).find_map(|i|{let a=f.vertices[i];let b=f.vertices[(i+1)%f.vertices.len()];if edge_key(a,b)==*edge{Some(a==edge[0])}else{None}}).unwrap_or(true)};let same=direction(faces[0])==direction(faces[1]);links[faces[0]].push((faces[1],same));links[faces[1]].push((faces[0],same))}
 let mut flips=vec![None;mesh.faces.len()];for start in 0..mesh.faces.len(){if flips[start].is_some(){continue}flips[start]=Some(false);let mut queue=vec![start];while let Some(fi)=queue.pop(){let base=flips[fi].unwrap_or(false);for(next,same)in &links[fi]{let wanted=base^*same;if flips[*next].is_none(){flips[*next]=Some(wanted);queue.push(*next)}}}}
 let mut out=mesh.clone();for(i,flip)in flips.iter().enumerate(){if flip.unwrap_or(false){out.faces[i].vertices.reverse();out.faces[i].uvs.reverse()}}
 let mut volume=0.0;for f in &out.faces{if f.vertices.len()<3{continue}let a=out.vertices[f.vertices[0]as usize];for i in 1..f.vertices.len()-1{let b=out.vertices[f.vertices[i]as usize];let c=out.vertices[f.vertices[i+1]as usize];volume+=a.dot(b.cross(c))/6.0}}
 if (volume<0.0&&!inside)||(volume>0.0&&inside){for f in &mut out.faces{f.vertices.reverse();f.uvs.reverse()}}
 if !out.report().valid{return Err("Normal recalculation produced invalid mesh data".into())}Ok(out)
}
pub fn fill_holes(mesh:&Mesh)->Result<(Mesh,usize),String>{
 let edges=mesh.edges();let mut next=HashMap::<u32,u32>::new();for(edge,faces)in &edges{if faces.len()!=1{continue}let f=&mesh.faces[faces[0]];for(a,b)in f.edges(){if edge_key(a,b)==*edge{next.insert(b,a);break}}}
 let mut out=mesh.clone();let mut filled=0;let mut visited=HashSet::new();
 for start in next.keys().copied().collect::<Vec<_>>(){if visited.contains(&start){continue}let mut ring=Vec::new();let mut current=start;for _ in 0..next.len().saturating_add(1){if visited.contains(&current){break}visited.insert(current);ring.push(current);let Some(n)=next.get(&current).copied()else{break};current=n;if current==start{break}}
  if current==start&&ring.len()>=3{let mut f=Face::new(ring);f.vertices.reverse();f.material=0;out.faces.push(f);filled+=1}
 }
 out.compact();if !out.report().valid{return Err("Hole filling produced invalid mesh data".into())}Ok((out,filled))
}
pub fn bridge_loops(mesh:&Mesh,a:&[u32],b:&[u32],twist:usize)->Result<Mesh,String>{
 if a.len()<3||b.len()<3||a.len()!=b.len(){return Err("Bridge requires two loops with the same number of at least three vertices".into())}
 if a.iter().chain(b.iter()).any(|i|*i as usize>=mesh.vertices.len()){return Err("Bridge loop contains an invalid vertex index".into())}
 let n=a.len();let best=twist%n;let mut out=mesh.clone();for i in 0..n{let j=(i+1)%n;let f=Face::new(vec![a[i],a[j],b[(j+best)%n],b[(i+best)%n]]);out.faces.push(f)}out.compact();if !out.report().valid{return Err("Bridge generated invalid mesh data".into())}Ok(out)
}
pub fn extrude_individual(mesh:&Mesh,face_ids:&[usize],distance:f32)->Result<Mesh,String>{
 let selected:HashSet<usize>=face_ids.iter().copied().collect();if selected.is_empty(){return Err("Select at least one face".into())}
 if selected.iter().any(|i|*i>=mesh.faces.len()){return Err("Face index is out of range".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 for(fi,f)in mesh.faces.iter().enumerate(){if !selected.contains(&fi){out.faces.push(f.clone());continue}if f.vertices.len()<3{continue}
  let n=mesh.face_normal(f);let mut top=Vec::new();for id in &f.vertices{top.push(out.add_vertex(mesh.vertices[*id as usize]+n*distance))}
  let mut cap=Face::new(top.clone());cap.material=f.material;cap.smooth=f.smooth;cap.uvs=f.uvs.clone();out.faces.push(cap);
  for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let mut side=Face::new(vec![f.vertices[i],f.vertices[j],top[j],top[i]]);side.material=f.material;side.uvs=vec![[0.,0.],[1.,0.],[1.,1.],[0.,1.]];out.faces.push(side)}
 }
 out.compact();if !out.report().valid{return Err("Individual extrusion produced invalid topology".into())}Ok(out)
}
pub fn inset_individual(mesh:&Mesh,face_ids:&[usize],amount:f32,depth:f32)->Result<Mesh,String>{
 let selected:HashSet<usize>=face_ids.iter().copied().collect();if selected.is_empty(){return Err("Select at least one face".into())}if selected.iter().any(|i|*i>=mesh.faces.len()){return Err("Face index is out of range".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};let k=amount.clamp(0.001,0.49);
 for(fi,f)in mesh.faces.iter().enumerate(){if !selected.contains(&fi)||f.vertices.len()<3{out.faces.push(f.clone());continue}
  let center=mesh.face_center(f);let normal=mesh.face_normal(f);let mut inner=Vec::new();for id in &f.vertices{let p=mesh.vertices[*id as usize];inner.push(out.add_vertex(center+(p-center)*(1.-2.*k)+normal*depth))}
  for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let mut side=Face::new(vec![f.vertices[i],f.vertices[j],inner[j],inner[i]]);side.material=f.material;out.faces.push(side)}
  let mut cap=Face::new(inner);cap.material=f.material;cap.smooth=f.smooth;cap.uvs=f.uvs.clone();out.faces.push(cap)
 }
 out.compact();if !out.report().valid{return Err("Individual inset produced invalid topology".into())}Ok(out)
}
pub fn poke_faces(mesh:&Mesh,face_ids:&[usize],offset:f32)->Result<Mesh,String>{
 let selected:HashSet<usize>=face_ids.iter().copied().collect();if selected.is_empty(){return Err("Select at least one face".into())}if selected.iter().any(|i|*i>=mesh.faces.len()){return Err("Face index is out of range".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 for(fi,f)in mesh.faces.iter().enumerate(){if !selected.contains(&fi)||f.vertices.len()<3{out.faces.push(f.clone());continue}let center=mesh.face_center(f)+mesh.face_normal(f)*offset;let id=out.add_vertex(center);for i in 0..f.vertices.len(){let j=(i+1)%f.vertices.len();let mut tri=Face::new(vec![f.vertices[i],f.vertices[j],id]);tri.material=f.material;tri.smooth=f.smooth;out.faces.push(tri)}}
 out.compact();if !out.report().valid{return Err("Poke faces produced invalid topology".into())}Ok(out)
}
pub fn triangulate(mesh:&Mesh)->Mesh{
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 for f in &mesh.faces{for tri in mesh.triangulate_face(f){let mut q=Face::new(tri.to_vec());q.material=f.material;q.smooth=f.smooth;if f.uvs.len()==f.vertices.len(){q.uvs=tri.iter().map(|id|f.vertices.iter().position(|v|v==id).map(|i|f.uvs[i]).unwrap_or([0.,0.])).collect()}out.faces.push(q)}}out
}
fn merge_face_pair(mesh:&Mesh,a_index:usize,b_index:usize,edge:[u32;2],cos_limit:f32,triangles_only:bool)->Option<Face>{
 let a=mesh.faces.get(a_index)?;let b=mesh.faces.get(b_index)?;
 if a.material!=b.material||triangles_only&&(a.vertices.len()!=3||b.vertices.len()!=3){return None}
 let na=mesh.face_normal(a);let nb=mesh.face_normal(b);
 if na.length()<1e-8||nb.length()<1e-8||na.dot(nb)<cos_limit{return None}
 let uv_at=|face:&Face,id:u32|face.vertices.iter().position(|v|*v==id).and_then(|i|face.uvs.get(i)).copied();
 for id in edge{let ua=uv_at(a,id)?;let ub=uv_at(b,id)?;if (ua[0]-ub[0]).abs()>1e-4||(ua[1]-ub[1]).abs()>1e-4{return None}}
 let same=|x:u32,y:u32|x==y;
 let mut boundary:Vec<(u32,u32,[f32;2])>=Vec::new();
 for face in [a,b]{if face.uvs.len()!=face.vertices.len(){return None}for i in 0..face.vertices.len(){let from=face.vertices[i];let to=face.vertices[(i+1)%face.vertices.len()];if (same(from,edge[0])&&same(to,edge[1]))||(same(from,edge[1])&&same(to,edge[0])){continue}boundary.push((from,to,face.uvs[i]));}}
 if boundary.len()<4{return None}
 // A valid polygon boundary is one directed cycle: exactly one incoming and
 // outgoing edge per vertex. Reject pinched, branched or self-touching joins.
 let mut outgoing:HashMap<u32,usize>=HashMap::new();let mut incoming:HashMap<u32,usize>=HashMap::new();
 for (i,(from,to,_)) in boundary.iter().enumerate(){if outgoing.insert(*from,i).is_some(){return None}*incoming.entry(*to).or_insert(0)+=1;}
 if outgoing.len()!=boundary.len()||incoming.len()!=boundary.len()||outgoing.keys().any(|v|incoming.get(v)!=Some(&1)){return None}
 let start=boundary[0].0;let mut vertices=Vec::with_capacity(boundary.len());let mut uvs=Vec::with_capacity(boundary.len());let mut used=HashSet::new();let mut current=start;
 loop{
  if !used.insert(current){return None}
  vertices.push(current);
  let index=*outgoing.get(&current)?;let(_,to,uv)=boundary[index];
  uvs.push(uv);current=to;
  if current==start{break}
  if vertices.len()>=boundary.len(){return None}
 }
 if used.len()!=boundary.len()||vertices.len()<4{return None}
 if triangles_only&&vertices.len()!=4{return None}
 let mut merged=Face::new(vertices);merged.uvs=uvs;merged.material=a.material;merged.smooth=a.smooth&&b.smooth;Some(merged)
}
pub fn tris_to_quads(mesh:&Mesh,angle_degrees:f32)->Mesh{
 let mut out=mesh.clone();let cos_limit=angle_degrees.clamp(0.0,180.0).to_radians().cos();
 let edges=out.edges();let mut pairs:Vec<_>=edges.into_iter().filter_map(|(edge,faces)|(faces.len()==2).then_some((edge,faces[0],faces[1]))).collect();
 pairs.sort_by_key(|(_,a,b)|(*a.min(b),*a.max(b)));
 let mut removed=HashSet::new();
 for(edge,a,b)in pairs{if removed.contains(&a)||removed.contains(&b){continue}if let Some(face)=merge_face_pair(&out,a,b,edge,cos_limit,true){out.faces[a]=face;removed.insert(b);}}
 out.faces=out.faces.into_iter().enumerate().filter_map(|(i,f)|(!removed.contains(&i)).then_some(f)).collect();out.compact();out
}
pub fn dissolve_flat(mesh:&Mesh,angle_degrees:f32)->Mesh{
 let cos_limit=angle_degrees.clamp(0.0,180.0).to_radians().cos();
 let normals:Vec<Vec3>=mesh.faces.iter().map(|f|mesh.face_normal(f)).collect();
 let mut adjacency=vec![Vec::<usize>::new();mesh.faces.len()];
 let mut internal=HashSet::<[u32;2]>::new();
 let mut edge_map=HashMap::<[u32;2],Vec<usize>>::new();
 for(edge,faces)in mesh.edges(){
  if faces.len()!=2{continue}let(a,b)=(faces[0],faces[1]);
  if mesh.faces[a].material!=mesh.faces[b].material||normals[a].dot(normals[b])<cos_limit{continue}
  let uv_at=|face:&Face,id:u32|face.vertices.iter().position(|v|*v==id).and_then(|i|face.uvs.get(i)).copied();
  let continuous=edge.iter().all(|id|match(uv_at(&mesh.faces[a],*id),uv_at(&mesh.faces[b],*id)){(Some(x),Some(y))=>(x[0]-y[0]).abs()<=1e-4&&(x[1]-y[1]).abs()<=1e-4,(None,None)=>true,_=>false});
  if continuous{adjacency[a].push(b);adjacency[b].push(a);internal.insert(edge);}
  edge_map.insert(edge,faces);
 }
 let mut seen=HashSet::<usize>::new();let mut replacements=HashMap::<usize,Face>::new();let mut removed=HashSet::<usize>::new();
 for seed in 0..mesh.faces.len(){
  if seen.contains(&seed){continue}
  let mut component=Vec::new();let mut stack=vec![seed];seen.insert(seed);
  while let Some(face)=stack.pop(){component.push(face);for next in &adjacency[face]{if seen.insert(*next){stack.push(*next)}}}
  if component.len()<2{continue}
  let members:HashSet<usize>=component.iter().copied().collect();
  let mut boundary:Vec<(u32,u32,[f32;2])>=Vec::new();
  for &face_id in &component{let face=&mesh.faces[face_id];if face.uvs.len()!=face.vertices.len(){boundary.clear();break}
   for i in 0..face.vertices.len(){let from=face.vertices[i];let to=face.vertices[(i+1)%face.vertices.len()];let key=edge_key(from,to);let is_internal=edge_map.get(&key).is_some_and(|adj|adj.iter().filter(|id|members.contains(id)).count()==2);if !is_internal{boundary.push((from,to,face.uvs[i]));}}
  }
  if boundary.len()<4{continue}
  let mut outgoing=HashMap::<u32,usize>::new();let mut incoming=HashMap::<u32,usize>::new();
  let mut valid=true;for(i,(from,to,_))in boundary.iter().enumerate(){if outgoing.insert(*from,i).is_some(){valid=false;break}*incoming.entry(*to).or_insert(0)+=1;}
  if !valid||outgoing.len()!=boundary.len()||incoming.len()!=boundary.len()||outgoing.keys().any(|v|incoming.get(v)!=Some(&1)){continue}
  let start=boundary[0].0;let mut vertices=Vec::with_capacity(boundary.len());let mut uvs=Vec::with_capacity(boundary.len());let mut used=HashSet::new();let mut current=start;
  loop{if !used.insert(current){valid=false;break}vertices.push(current);let Some(index)=outgoing.get(&current)else{valid=false;break};let(_,to,uv)=boundary[*index];uvs.push(uv);current=to;if current==start{break}if vertices.len()>=boundary.len(){valid=false;break}}
  if !valid||used.len()!=boundary.len()||vertices.len()<4{continue}
  let first=*component.iter().min().unwrap();let mut merged=Face::new(vertices);merged.uvs=uvs;merged.material=mesh.faces[first].material;merged.smooth=component.iter().all(|id|mesh.faces[*id].smooth);
  replacements.insert(first,merged);for id in component{if id!=first{removed.insert(id);}}
 }
 let mut out=mesh.clone();out.faces=mesh.faces.iter().enumerate().filter_map(|(i,f)|if removed.contains(&i){None}else{Some(replacements.remove(&i).unwrap_or_else(||f.clone()))}).collect();out.compact();out
}
pub fn connect_vertices(mesh:&Mesh,vertex_ids:&[u32])->Result<Mesh,String>{
 let selected:HashSet<u32>=vertex_ids.iter().copied().collect();
 if selected.len()!=2{return Err("Select exactly two different vertices to connect".into())}
 if selected.iter().any(|id|*id as usize>=mesh.vertices.len()){return Err("Vertex index is out of range".into())}
 let mut out=Mesh{name:mesh.name.clone(),vertices:mesh.vertices.clone(),faces:Vec::new(),loose_edges:mesh.loose_edges.clone()};
 let mut split_count=0usize;
 for face in &mesh.faces{
  let positions:Vec<usize>=face.vertices.iter().enumerate().filter_map(|(i,id)|selected.contains(id).then_some(i)).collect();
  if positions.len()!=2{out.faces.push(face.clone());continue}
  let a=positions[0];let b=positions[1];let n=face.vertices.len();
  if (a+1)%n==b||(b+1)%n==a{out.faces.push(face.clone());continue}
  let make_path=|start:usize,end:usize|{let mut ids=Vec::new();let mut uvs=Vec::new();let mut i=start;loop{ids.push(face.vertices[i]);uvs.push(face.uvs.get(i).copied().unwrap_or([0.0,0.0]));if i==end{break}i=(i+1)%n;}let mut result=Face::new(ids);result.uvs=uvs;result.material=face.material;result.smooth=face.smooth;result};
  let first=make_path(a,b);let second=make_path(b,a);
  if first.vertices.len()<3||second.vertices.len()<3{out.faces.push(face.clone());continue}
  out.faces.push(first);out.faces.push(second);split_count+=1;
 }
 if split_count==0{return Err("The selected vertices do not form a diagonal across a common polygon face".into())}
 out.compact();Ok(out)
}
pub fn smooth_mesh(mesh:&Mesh,factor:f32,iterations:usize)->Mesh{
 let neighbors=mesh.neighbors();let mut out=mesh.clone();let amount=factor.clamp(0.,1.);for _ in 0..iterations.clamp(1,100){let previous=out.vertices.clone();for(i,adj)in neighbors.iter().enumerate(){if adj.is_empty(){continue}let avg=adj.iter().fold(Vec3::ZERO,|a,j|a+previous[*j as usize])/(adj.len()as f32);out.vertices[i]=previous[i].lerp(avg,amount)}}out
}
pub fn shrink_fatten(mesh:&Mesh,distance:f32)->Mesh{let normals=mesh.vertex_normals();let mut out=mesh.clone();for(i,p)in out.vertices.iter_mut().enumerate(){*p=*p+normals[i]*distance}out}
pub fn to_sphere(mesh:&Mesh,ids:&[u32],factor:f32,radius:f32)->Result<Mesh,String>{
 let selected:HashSet<u32>=ids.iter().copied().collect();if selected.is_empty(){return Err("Select vertices before converting to sphere".into())}if selected.iter().any(|i|*i as usize>=mesh.vertices.len()){return Err("Vertex index is out of range".into())}
 let center=selected.iter().fold(Vec3::ZERO,|a,i|a+mesh.vertices[*i as usize])/(selected.len()as f32);let r=if radius>0.{radius}else{selected.iter().map(|i|mesh.vertices[*i as usize].distance(center)).sum::<f32>()/selected.len()as f32};let mut out=mesh.clone();for id in selected{let p=out.vertices[id as usize];let direction=(p-center).normalized();out.vertices[id as usize]=p.lerp(center+direction*r,factor.clamp(0.,1.))}Ok(out)
}
pub fn randomize(mesh:&Mesh,ids:&[u32],amount:f32,seed:u32)->Result<Mesh,String>{
 let selected:HashSet<u32>=ids.iter().copied().collect();if selected.iter().any(|i|*i as usize>=mesh.vertices.len()){return Err("Vertex index is out of range".into())}let mut out=mesh.clone();for id in selected{let i=id.wrapping_add(seed.wrapping_mul(7919));let r=|n:u32|{let mut x=i.wrapping_add(n.wrapping_mul(104729));x^=x<<13;x^=x>>17;x^=x<<5;x as f32/u32::MAX as f32*2.-1.};out.vertices[id as usize]=out.vertices[id as usize]+Vec3::new(r(1),r(2),r(3))*amount}Ok(out)
}
pub fn uv_plane(mesh:&Mesh,right:Vec3,up:Vec3)->Mesh{
 let mut out=mesh.clone();let r=right.normalized();let u=up.normalized();for f in &mut out.faces{f.uvs=f.vertices.iter().map(|id|{let p=mesh.vertices[*id as usize];[p.dot(r),p.dot(u)]}).collect()}out
}
pub fn uv_round(mesh:&Mesh,sphere:bool)->Mesh{
 let mut out=mesh.clone();let Some((lo,hi))=mesh.bounds()else{return out};let center=(lo+hi)*0.5;let size=hi-lo;
 for f in &mut out.faces{f.uvs=f.vertices.iter().map(|id|{let p=mesh.vertices[*id as usize]-center;let (u,v)=if sphere{let n=p.normalized();(0.5+n.z().atan2(n.x())/std::f32::consts::TAU,0.5-n.y().clamp(-1.,1.).asin()/std::f32::consts::PI)}else{(0.5+p.z().atan2(p.x())/std::f32::consts::TAU,0.5-p.y()/size.y().abs().max(1e-6))};[u,v]}).collect()}out
}
pub fn uv_box_project(mesh:&Mesh)->Mesh{
 let mut out=mesh.clone();let Some((lo,hi))=mesh.bounds()else{return out};
 for f in &mut out.faces{let n=mesh.face_normal(f);let axis=if n.x().abs()>n.y().abs()&&n.x().abs()>n.z().abs(){0}else if n.y().abs()>n.z().abs(){1}else{2};let(a,b)=match axis{0=>(1,2),1=>(0,2),_=>(0,1)};let span_a=(hi.0[a]-lo.0[a]).max(1e-6);let span_b=(hi.0[b]-lo.0[b]).max(1e-6);f.uvs=f.vertices.iter().map(|id|{let p=mesh.vertices[*id as usize];[(p.0[a]-lo.0[a])/span_a,(p.0[b]-lo.0[b])/span_b]}).collect()}out
}
pub fn uv_smart_project(mesh:&Mesh,margin:f32)->Mesh{
 let mut out=mesh.clone();let count=mesh.faces.len();if count==0{return out}let grid=(count as f32).sqrt().ceil()as usize;let gap=margin.clamp(0.0,0.2);let cell=1.0/grid as f32;let usable=(cell-2.0*gap).max(cell*0.1);
 for(fi,f)in out.faces.iter_mut().enumerate(){let n=mesh.face_normal(f);let axis=if n.x().abs()>n.y().abs()&&n.x().abs()>n.z().abs(){0}else if n.y().abs()>n.z().abs(){1}else{2};let(a,b)=match axis{0=>(1,2),1=>(0,2),_=>(0,1)};let mut min=[f32::INFINITY;2];let mut max=[f32::NEG_INFINITY;2];for id in &f.vertices{let p=mesh.vertices[*id as usize];for(k,ax)in [a,b].iter().enumerate(){min[k]=min[k].min(p.0[*ax]);max[k]=max[k].max(p.0[*ax])}}let span=[(max[0]-min[0]).max(1e-6),(max[1]-min[1]).max(1e-6)];let scale=usable/span[0].max(span[1]);let col=fi%grid;let row=fi/grid;f.uvs=f.vertices.iter().map(|id|{let p=mesh.vertices[*id as usize];[col as f32*cell+gap+(p.0[a]-min[0])*scale,row as f32*cell+gap+(p.0[b]-min[1])*scale]}).collect()}out
}

pub fn delete_faces(mesh:&Mesh,face_ids:&[usize])->Mesh{
 let ids:HashSet<usize>=face_ids.iter().copied().collect();let mut out=mesh.clone();out.faces=out.faces.into_iter().enumerate().filter_map(|(i,f)|(!ids.contains(&i)).then_some(f)).collect();out.compact();out
}
pub fn flip_normals(mesh:&Mesh,face_ids:Option<&[usize]>)->Mesh{
 let mut out=mesh.clone();for(i,f)in out.faces.iter_mut().enumerate(){if face_ids.is_none_or(|ids|ids.contains(&i)){f.vertices.reverse();f.uvs.reverse()}}out
}
pub fn merge_vertices(mesh:&Mesh,ids:&[u32])->Result<Mesh,String>{
 let unique:HashSet<u32>=ids.iter().copied().collect();if unique.len()<2{return Err("Select at least two vertices".into())}
 if unique.iter().any(|i|*i as usize>=mesh.vertices.len()){return Err("Vertex index is out of range".into())}
 let center=unique.iter().fold(Vec3::ZERO,|a,i|a+mesh.vertices[*i as usize])/(unique.len() as f32);let keep=*unique.iter().min().unwrap();
 let mut out=mesh.clone();out.vertices[keep as usize]=center;
 for f in &mut out.faces{for i in &mut f.vertices{if unique.contains(i){*i=keep}}}
 out.faces.retain(|f|{let s:HashSet<u32>=f.vertices.iter().copied().collect();s.len()==f.vertices.len()&&f.vertices.len()>=3});out.compact();Ok(out)
}
pub fn transform_selected(mesh:&Mesh,ids:&[u32],translation:Vec3,pivot:Vec3,scale:Vec3)->Result<Mesh,String>{
 let mut out=mesh.clone();let selected:HashSet<u32>=ids.iter().copied().collect();if selected.iter().any(|i|*i as usize>=out.vertices.len()){return Err("Vertex selection is out of range".into())}
 for i in selected{let p=out.vertices[i as usize]-pivot;out.vertices[i as usize]=pivot+p.component_mul(scale)+translation}Ok(out)
}
#[cfg(test)]mod tests{
 use super::*;
 #[cfg(test)]mod advanced_tests{
 use super::*;
 fn cube()->Mesh{let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,-1.),Vec3::new(1.,-1.,-1.),Vec3::new(1.,1.,-1.),Vec3::new(-1.,1.,-1.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];for f in [vec![0,3,2,1],vec![4,5,6,7],vec![0,1,5,4],vec![1,2,6,5],vec![2,3,7,6],vec![3,0,4,7]]{m.add_face(f);}m}
 #[test]fn bisect_clips_cube_and_caps_cut_surface(){let out=bisect_plane(&cube(),Vec3::ZERO,Vec3::new(1.,0.,0.),true,true).unwrap();assert!(out.report().valid);assert!(out.report().closed);assert!(out.vertices.iter().all(|p|p.x()>=-1e-5))}
 #[test]fn recalculate_normals_keeps_cube_closed(){let mut m=cube();m.faces[0].vertices.reverse();let out=recalculate_normals(&m,false).unwrap();assert!(out.report().valid);assert!(out.report().closed)}
 #[test]fn loop_cut_keeps_all_indices_valid(){let out=loop_cut(&cube(),[0,1],2,0.0).unwrap();assert!(out.report().valid);assert!(out.vertices.len()>8);assert!(out.faces.len()>=6)}
 #[test]fn hole_fill_caps_a_removed_cube_face(){let mut m=cube();m.faces.pop();let(out,count)=fill_holes(&m).unwrap();assert_eq!(count,1);assert!(out.report().valid);assert!(out.report().closed)}
 #[test]fn bridge_connects_equal_boundary_loops(){let mut m=Mesh::default();for z in [0.0,1.0]{for i in 0..4{let a=std::f32::consts::TAU*i as f32/4.0;m.add_vertex(Vec3::new(a.cos(),a.sin(),z));}}let out=bridge_loops(&m,&[0,1,2,3],&[4,5,6,7],0).unwrap();assert_eq!(out.faces.len(),4);assert!(out.report().valid)}
}
fn cube()->Mesh{let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,-1.),Vec3::new(1.,-1.,-1.),Vec3::new(1.,1.,-1.),Vec3::new(-1.,1.,-1.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];for f in [vec![0,3,2,1],vec![4,5,6,7],vec![0,1,5,4],vec![1,2,6,5],vec![2,3,7,6],vec![3,0,4,7]]{m.add_face(f);}m}
 #[test]fn extrude_entire_region_uses_shared_vertex_normal_average(){let m=cube();let ids:Vec<usize>=(0..m.faces.len()).collect();let out=extrude_faces(&m,&ids,0.1).unwrap();assert!(out.is_closed());assert!(out.volume()>m.volume());assert_eq!(out.faces.len(),m.faces.len())}
 #[test]fn extrude_one_cube_face_keeps_closed_solid(){let m=cube();let out=extrude_faces(&m,&[1],0.5).unwrap();assert!(out.is_closed());assert!(out.volume()>8.0)}
 #[test]fn inset_preserves_valid_faces(){let out=inset_face(&cube(),1,0.2).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),10)}
 #[test]fn subdivision_increases_polygon_resolution(){let out=subdivide(&cube()).unwrap();assert_eq!(out.faces.len(),24);assert!(out.report().valid);assert!(out.is_closed())}
 #[test]fn merge_selected_vertices_removes_degenerate_faces(){let mut m=cube();m.vertices.push(Vec3::new(1.,1.,1.));let out=merge_vertices(&m,&[6,8]).unwrap();assert!(out.report().valid);assert_eq!(out.vertices.len(),8)}
 #[test]fn loop_cut_splits_quad_ring_and_keeps_manifold(){let out=loop_cut(&cube(),[0,1],1,0.0).unwrap();assert_eq!(out.faces.len(),10);assert!(out.is_closed());assert!(out.report().valid)}
 #[test]fn fill_holes_caps_a_deleted_cube_face(){let m=delete_faces(&cube(),&[1]);let(out,count)=fill_holes(&m).unwrap();assert_eq!(count,1);assert!(out.is_closed());assert_eq!(out.faces.len(),6)}
 #[test]fn bridge_connects_matching_vertex_loops(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,0.),Vec3::new(1.,-1.,0.),Vec3::new(1.,1.,0.),Vec3::new(-1.,1.,0.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];let out=bridge_loops(&m,&[0,1,2,3],&[4,5,6,7],0).unwrap();assert_eq!(out.faces.len(),4);assert!(out.report().valid)}
 #[test]fn smart_uv_projection_creates_bounded_face_islands(){let m=cube();let out=uv_smart_project(&m,0.02);assert!(out.faces.iter().all(|f|f.uvs.len()==f.vertices.len()&&f.uvs.iter().flatten().all(|v|*v>=0.0&&*v<=1.0)))}
 #[test]fn box_uv_projection_assigns_each_corner(){let out=uv_box_project(&cube());assert!(out.faces.iter().all(|f|f.uvs.len()==f.vertices.len()))}
 #[test]fn individual_extrude_keeps_closed_mesh(){let out=extrude_individual(&cube(),&[1],0.5).unwrap();assert!(out.report().valid);assert!(out.is_closed());assert_eq!(out.faces.len(),10)}
 #[test]fn individual_inset_creates_independent_face_rings(){let out=inset_individual(&cube(),&[1],0.2,0.0).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),10)}
 #[test]fn poke_faces_replaces_face_with_fan_triangles(){let out=poke_faces(&cube(),&[1],0.0).unwrap();assert!(out.report().valid);assert_eq!(out.faces.len(),9)}
 #[test]fn tris_to_quads_rejoins_coplanar_cube_triangles(){let tri=triangulate(&cube());let out=tris_to_quads(&tri,1.0);assert_eq!(out.faces.len(),6);assert!(out.faces.iter().all(|f|f.vertices.len()==4));assert!(out.report().valid);assert!(out.is_closed())}
 #[test]fn dissolve_flat_rejoins_a_planar_grid_without_creating_self_touching_faces(){let grid=crate::engine::primitives::create("grid",6).unwrap();let out=dissolve_flat(&grid,1.0);assert_eq!(out.faces.len(),1);assert_eq!(out.faces[0].vertices.len(),24);assert!(out.report().valid)}
 #[test]fn connect_vertices_splits_a_quad_and_preserves_uv_corners(){let m=cube();let out=connect_vertices(&m,&[0,2]).unwrap();assert_eq!(out.faces.len(),7);assert_eq!(out.faces.iter().filter(|f|f.vertices.len()==3).count(),2);assert!(out.report().valid)}
 #[test]fn connect_vertices_rejects_adjacent_or_missing_pairs(){let m=cube();assert!(connect_vertices(&m,&[0,1]).is_err());assert!(connect_vertices(&m,&[0,99]).is_err())}
 #[test]fn triangulate_converts_all_cube_quads(){let out=triangulate(&cube());assert_eq!(out.faces.len(),12);assert!(out.report().valid)}
 #[test]fn sphere_fit_and_randomize_are_deterministic(){let m=cube();let a=randomize(&m,&[0,1,2],0.1,42).unwrap();let b=randomize(&m,&[0,1,2],0.1,42).unwrap();assert_eq!(a.vertices,b.vertices);let sphere=to_sphere(&m,&[0,1,2,3],1.0,1.0).unwrap();assert!(sphere.report().valid)}
 #[test]fn uv_planar_projection_assigns_corner_coordinates(){let out=uv_plane(&cube(),Vec3::new(1.0,0.0,0.0),Vec3::new(0.0,1.0,0.0));assert!(out.faces.iter().all(|f|f.uvs.len()==f.vertices.len()))}
}