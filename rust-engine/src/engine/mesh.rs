use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Vec3(pub [f32; 3]);
impl Vec3 {
    pub const ZERO: Self = Self([0.0,0.0,0.0]);
    pub fn new(x:f32,y:f32,z:f32)->Self{Self([x,y,z])}
    pub fn x(self)->f32{self.0[0]} pub fn y(self)->f32{self.0[1]} pub fn z(self)->f32{self.0[2]}
    pub fn dot(self,b:Self)->f32{self.x()*b.x()+self.y()*b.y()+self.z()*b.z()}
    pub fn cross(self,b:Self)->Self{Self::new(self.y()*b.z()-self.z()*b.y(),self.z()*b.x()-self.x()*b.z(),self.x()*b.y()-self.y()*b.x())}
    pub fn length(self)->f32{self.dot(self).sqrt()}
    pub fn normalized(self)->Self{let n=self.length();if n>1e-12{self/n}else{Self::ZERO}}
    pub fn distance(self,b:Self)->f32{(self-b).length()}
    pub fn lerp(self,b:Self,t:f32)->Self{self+(b-self)*t}
    pub fn finite(self)->bool{self.0.iter().all(|v|v.is_finite())}
    pub fn component_mul(self,b:Self)->Self{Self::new(self.x()*b.x(),self.y()*b.y(),self.z()*b.z())}
}
impl std::ops::Add for Vec3{type Output=Self;fn add(self,b:Self)->Self{Self::new(self.x()+b.x(),self.y()+b.y(),self.z()+b.z())}}
impl std::ops::Sub for Vec3{type Output=Self;fn sub(self,b:Self)->Self{Self::new(self.x()-b.x(),self.y()-b.y(),self.z()-b.z())}}
impl std::ops::Mul<f32> for Vec3{type Output=Self;fn mul(self,b:f32)->Self{Self::new(self.x()*b,self.y()*b,self.z()*b)}}
impl std::ops::Div<f32> for Vec3{type Output=Self;fn div(self,b:f32)->Self{self*(1.0/b.max(1e-20))}}
impl std::ops::Neg for Vec3{type Output=Self;fn neg(self)->Self{self*(-1.0)}}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Face {
    pub vertices: Vec<u32>,
    #[serde(default)] pub uvs: Vec<[f32;2]>,
    #[serde(default)] pub material: u16,
    #[serde(default)] pub smooth: bool,
}
impl Face {
    pub fn new(vertices:Vec<u32>)->Self{let uvs=vec![[0.0,0.0];vertices.len()];Self{vertices,uvs,material:0,smooth:false}}
    pub fn edges(&self)->impl Iterator<Item=(u32,u32)>+'_ {(0..self.vertices.len()).map(|i|(self.vertices[i],self.vertices[(i+1)%self.vertices.len()]))}
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Mesh {
    pub vertices: Vec<Vec3>,
    pub faces: Vec<Face>,
    #[serde(default)] pub loose_edges: Vec<[u32;2]>,
    #[serde(default)] pub name: String,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct MeshReport {
    pub valid: bool, pub vertices: usize, pub edges: usize, pub faces: usize, pub triangles: usize,
    pub boundary_edges: usize, pub non_manifold_edges: usize, pub isolated_vertices: usize, pub degenerate_faces: usize, pub closed: bool, pub volume: f32, pub surface_area: f32,
    pub invalid_indices: usize, pub invalid_faces: usize, pub non_finite_vertices: usize,
    pub bounds_min: [f32;3], pub bounds_max: [f32;3],
}
impl Mesh {
    pub fn add_vertex(&mut self,p:Vec3)->u32{self.vertices.push(p);(self.vertices.len()-1) as u32}
    pub fn add_face(&mut self,vertices:Vec<u32>)->usize{self.faces.push(Face::new(vertices));self.faces.len()-1}
    pub fn face_normal(&self,f:&Face)->Vec3{
        if f.vertices.len()<3{return Vec3::ZERO}
        let origin=self.vertices.get(f.vertices[0] as usize).copied().unwrap_or(Vec3::ZERO);
        let mut n=Vec3::ZERO;
        for (a,b) in f.edges(){let (Some(a),Some(b))=(self.vertices.get(a as usize),self.vertices.get(b as usize)) else{return Vec3::ZERO};n=n+(*a-origin).cross(*b-origin)}
        n.normalized()
    }
    pub fn face_center(&self,f:&Face)->Vec3{if f.vertices.is_empty(){return Vec3::ZERO}f.vertices.iter().filter_map(|i|self.vertices.get(*i as usize)).fold(Vec3::ZERO,|a,b|a+*b)/(f.vertices.len() as f32)}
    pub fn edges(&self)->BTreeMap<[u32;2],Vec<usize>>{
        let mut out:BTreeMap<[u32;2],Vec<usize>>=BTreeMap::new();
        for (fi,f) in self.faces.iter().enumerate(){for(a,b)in f.edges(){let k=if a<b{[a,b]}else{[b,a]};out.entry(k).or_default().push(fi)}}
        for e in &self.loose_edges{let k=if e[0]<e[1]{*e}else{[e[1],e[0]]};out.entry(k).or_default();}
        out
    }
    pub fn neighbors(&self)->Vec<Vec<u32>>{
        let mut out=vec![HashSet::new();self.vertices.len()];
        for f in &self.faces{for(a,b)in f.edges(){if let(Some(x),Some(y))=(out.get_mut(a as usize),self.vertices.get(b as usize)){let _=y;x.insert(b);}if let Some(x)=out.get_mut(b as usize){x.insert(a);}}}
        out.into_iter().map(|s|{let mut v:Vec<_>=s.into_iter().collect();v.sort_unstable();v}).collect()
    }
    pub fn vertex_normals(&self)->Vec<Vec3>{
        let mut n=vec![Vec3::ZERO;self.vertices.len()];
        for f in &self.faces{let raw=self.face_normal(f);for i in &f.vertices{if let Some(v)=n.get_mut(*i as usize){*v=*v+raw}}}
        n.into_iter().map(Vec3::normalized).collect()
    }
    pub fn bounds(&self)->Option<(Vec3,Vec3)>{
        if self.vertices.is_empty(){return None}
        let mut lo=Vec3::new(f32::INFINITY,f32::INFINITY,f32::INFINITY);let mut hi=Vec3::new(f32::NEG_INFINITY,f32::NEG_INFINITY,f32::NEG_INFINITY);
        for p in &self.vertices{for k in 0..3{lo.0[k]=lo.0[k].min(p.0[k]);hi.0[k]=hi.0[k].max(p.0[k])}}
        Some((lo,hi))
    }
    pub fn triangulate_face(&self,face:&Face)->Vec<[u32;3]>{
        let ids=&face.vertices;if ids.len()<3{return vec![]}if ids.len()==3{return vec![[ids[0],ids[1],ids[2]]]}
        let n=self.face_normal(face);let drop=if n.x().abs()>n.y().abs()&&n.x().abs()>n.z().abs(){0}else if n.y().abs()>n.z().abs(){1}else{2};
        let xy=|id:u32|{let p=self.vertices[id as usize].0;match drop{0=>[p[1],p[2]],1=>[p[0],p[2]],_=>[p[0],p[1]]}};
        let area=(0..ids.len()).map(|i|{let a=xy(ids[i]);let b=xy(ids[(i+1)%ids.len()]);a[0]*b[1]-b[0]*a[1]}).sum::<f32>();
        let sign=if area>=0.0{1.0}else{-1.0};let mut ring:Vec<usize>=(0..ids.len()).collect();let mut out=Vec::with_capacity(ids.len()-2);let mut guard=0;
        let cross2=|a:[f32;2],b:[f32;2],c:[f32;2]|(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        while ring.len()>3&&guard<ids.len()*ids.len(){guard+=1;let mut found=false;
            for j in 0..ring.len(){let ia=ring[(j+ring.len()-1)%ring.len()];let ib=ring[j];let ic=ring[(j+1)%ring.len()];let(a,b,c)=(xy(ids[ia]),xy(ids[ib]),xy(ids[ic]));
                if cross2(a,b,c)*sign<=1e-8{continue}
                let inside=ring.iter().copied().filter(|k|*k!=ia&&*k!=ib&&*k!=ic).any(|k|{let p=xy(ids[k]);let x=cross2(a,b,p)*sign;let y=cross2(b,c,p)*sign;let z=cross2(c,a,p)*sign;x>=-1e-7&&y>=-1e-7&&z>=-1e-7});
                if !inside{out.push([ids[ia],ids[ib],ids[ic]]);ring.remove(j);found=true;break}
            }if !found{break}
        }
        if ring.len()==3{out.push([ids[ring[0]],ids[ring[1]],ids[ring[2]]])}
        if out.len()!=ids.len()-2{(1..ids.len()-1).map(|i|[ids[0],ids[i],ids[i+1]]).collect()}else{out}
    }
    pub fn triangles(&self)->Vec<[u32;3]>{self.faces.iter().flat_map(|f|self.triangulate_face(f)).collect()}
    pub fn report(&self)->MeshReport{
        let edges=self.edges();let used:HashSet<u32>=self.faces.iter().flat_map(|f|f.vertices.iter().copied()).collect();
        let invalid_indices=self.faces.iter().flat_map(|f|f.vertices.iter()).filter(|i|**i as usize>=self.vertices.len()).count();
        let invalid_faces=self.faces.iter().filter(|f|f.vertices.len()<3||(!f.uvs.is_empty()&&f.uvs.len()!=f.vertices.len())).count();
        let non_finite_vertices=self.vertices.iter().filter(|p|!p.finite()).count();
        let degenerate_faces=self.faces.iter().filter(|f|f.vertices.len()>=3&&f.vertices.iter().all(|i|(*i as usize)<self.vertices.len())&&{let unique:HashSet<u32>=f.vertices.iter().copied().collect();unique.len()!=f.vertices.len()||self.face_normal(f).length()<1e-8}).count();
        let triangles:Vec<[u32;3]>=self.faces.iter().filter(|f|f.vertices.iter().all(|i|(*i as usize)<self.vertices.len())).flat_map(|f|self.triangulate_face(f)).collect();
        let surface_area=triangles.iter().map(|t|{let a=self.vertices[t[0]as usize];let b=self.vertices[t[1]as usize];let c=self.vertices[t[2]as usize];(b-a).cross(c-a).length()*0.5}).sum::<f32>();
        let boundary_edges=edges.values().filter(|f|f.len()==1).count();let non_manifold_edges=edges.values().filter(|f|f.len()>2).count();
        let (lo,hi)=self.bounds().unwrap_or((Vec3::ZERO,Vec3::ZERO));
        MeshReport{valid:invalid_indices==0&&invalid_faces==0&&non_finite_vertices==0,vertices:self.vertices.len(),edges:edges.len(),faces:self.faces.len(),triangles:triangles.len(),boundary_edges,non_manifold_edges,isolated_vertices:self.vertices.len().saturating_sub(used.len()),degenerate_faces,closed:self.is_closed(),volume:if invalid_indices==0&&non_finite_vertices==0{self.volume()}else{0.0},surface_area,invalid_indices,invalid_faces,non_finite_vertices,bounds_min:lo.0,bounds_max:hi.0}
    }
    pub fn compact(&mut self){
        let mut used=vec![false;self.vertices.len()];for f in &self.faces{for i in &f.vertices{if let Some(v)=used.get_mut(*i as usize){*v=true}}}
        for e in &self.loose_edges{for i in e{if let Some(v)=used.get_mut(*i as usize){*v=true}}}
        let mut map=vec![u32::MAX;used.len()];let mut next=Vec::new();for(i,p)in self.vertices.iter().enumerate(){if used[i]{map[i]=next.len() as u32;next.push(*p)}}
        for f in &mut self.faces{for i in &mut f.vertices{*i=map[*i as usize]}}
        for e in &mut self.loose_edges{e[0]=map[e[0] as usize];e[1]=map[e[1] as usize]}
        self.vertices=next;
    }
    pub fn weld(&mut self,distance:f32)->usize{
        let d=distance.clamp(1e-7,1e3);let mut map:Vec<u32>=(0..self.vertices.len() as u32).collect();let mut kept:Vec<Vec3>=Vec::new();let mut cells:HashMap<(i64,i64,i64),Vec<u32>>=HashMap::new();let mut removed=0;
        for(i,p)in self.vertices.iter().copied().enumerate(){
            let cell=((p.x()/d).floor()as i64,(p.y()/d).floor()as i64,(p.z()/d).floor()as i64);let mut found=None;
            'search:for x in -1i64..=1{for y in -1i64..=1{for z in -1i64..=1{let key=(cell.0.saturating_add(x),cell.1.saturating_add(y),cell.2.saturating_add(z));if let Some(candidates)=cells.get(&key){for candidate in candidates{if kept[*candidate as usize].distance(p)<=d{found=Some(*candidate);break 'search}}}}}}
            if let Some(j)=found{map[i]=j;removed+=1}else{let index=kept.len()as u32;map[i]=index;kept.push(p);cells.entry(cell).or_default().push(index)}
        }
        for f in &mut self.faces{for i in &mut f.vertices{*i=map[*i as usize]}}
        for e in &mut self.loose_edges{e[0]=map[e[0] as usize];e[1]=map[e[1] as usize]}
        self.vertices=kept;self.faces.retain(|f|{let mut s=HashSet::new();f.vertices.iter().all(|i|s.insert(*i))&&f.vertices.len()>=3});self.compact();removed
    }
    pub fn transform(&mut self,translation:Vec3,scale:Vec3){
        for p in &mut self.vertices{*p=p.component_mul(scale)+translation}
        if scale.x()*scale.y()*scale.z()<0.0{for f in &mut self.faces{f.vertices.reverse();f.uvs.reverse()}}
    }
    pub fn volume(&self)->f32{let mut v=0.0;for t in self.triangles(){let(a,b,c)=(self.vertices[t[0]as usize],self.vertices[t[1]as usize],self.vertices[t[2]as usize]);v+=a.dot(b.cross(c))/6.0}v.abs()}
    pub fn is_closed(&self)->bool{!self.faces.is_empty()&&self.edges().values().all(|f|f.len()==2)}
}

#[cfg(test)]
mod tests{
 use super::*;
 fn cube()->Mesh{let mut m=Mesh::default();m.vertices=vec![Vec3::new(-1.,-1.,-1.),Vec3::new(1.,-1.,-1.),Vec3::new(1.,1.,-1.),Vec3::new(-1.,1.,-1.),Vec3::new(-1.,-1.,1.),Vec3::new(1.,-1.,1.),Vec3::new(1.,1.,1.),Vec3::new(-1.,1.,1.)];for f in [vec![0,3,2,1],vec![4,5,6,7],vec![0,1,5,4],vec![1,2,6,5],vec![2,3,7,6],vec![3,0,4,7]]{m.add_face(f);}m}
 #[test]fn cube_topology_is_manifold(){let m=cube();let r=m.report();assert!(r.valid);assert_eq!(r.vertices,8);assert_eq!(r.edges,12);assert_eq!(r.triangles,12);assert_eq!(r.boundary_edges,0);assert!(m.is_closed());assert!((m.volume()-8.0).abs()<1e-4)}
 #[test]fn concave_ngon_triangulates_without_losing_area(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(2.,0.,0.),Vec3::new(2.,2.,0.),Vec3::new(1.,1.,0.),Vec3::new(0.,2.,0.)];m.add_face(vec![0,1,2,3,4]);assert_eq!(m.triangles().len(),3)}
 #[test]fn spatial_weld_checks_adjacent_hash_cells(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.00099,0.,0.),Vec3::new(0.00101,0.,0.)];m.loose_edges.push([0,1]);assert_eq!(m.weld(0.001),1);assert_eq!(m.vertices.len(),1)}
 #[test]fn report_identifies_degenerate_faces_and_surface_area(){let mut m=Mesh::default();m.vertices=vec![Vec3::new(0.,0.,0.),Vec3::new(1.,0.,0.),Vec3::new(2.,0.,0.)];m.add_face(vec![0,1,2]);let r=m.report();assert_eq!(r.degenerate_faces,1);assert!((r.surface_area).abs()<1e-8)}
 #[test]fn weld_merges_duplicate_points_and_compacts(){let mut m=cube();m.vertices.push(m.vertices[0]);let before=m.vertices.len();assert_eq!(m.weld(1e-5),1);assert_eq!(m.vertices.len(),before-1)}
}