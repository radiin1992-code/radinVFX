//! Blood SDF kernel adapter. Native builds call the repository's compiled
//! Blood shared library; tests and developer builds without that library use
//! the matching deterministic Rust preview implementation.
pub const BLOOD_KERNEL_SOURCE: &str = include_str!("../../blood-engine/root.blood");

#[cfg(feature = "blood-native")]
#[link(name = "radinvfx_blood")]
extern "C" {
    fn radinvfx_blood_version() -> u32;
    fn radinvfx_blood_ellipsoid_distance(x:f32,y:f32,z:f32,rx:f32,ry:f32,rz:f32)->f32;
    fn radinvfx_blood_smooth_min(a:f32,b:f32,k:f32)->f32;
    fn radinvfx_blood_capsule_distance(x:f32,y:f32,z:f32,ax:f32,ay:f32,az:f32,bx:f32,by:f32,bz:f32,r:f32)->f32;
    fn radinvfx_blood_rounded_box_distance(x:f32,y:f32,z:f32,hx:f32,hy:f32,hz:f32,r:f32)->f32;
    fn radinvfx_blood_torus_distance(x:f32,y:f32,z:f32,major:f32,minor:f32)->f32;
}

#[derive(Clone,Debug,PartialEq)]
pub enum Shape {
    Ellipsoid{radius:[f32;3]},
    Capsule{a:[f32;3],b:[f32;3],radius:f32},
    RoundedBox{half:[f32;3],radius:f32},
    Torus{major:f32,minor:f32},
    Translated{shape:Box<Shape>,offset:[f32;3]},
    Union{parts:Vec<Shape>,smoothness:f32},
}
fn dot(a:[f32;3],b:[f32;3])->f32{a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
fn sub(a:[f32;3],b:[f32;3])->[f32;3]{[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
fn len(v:[f32;3])->f32{dot(v,v).sqrt()}

pub fn smooth_min(a:f32,b:f32,k:f32)->f32{
 #[cfg(feature="blood-native")] unsafe { return radinvfx_blood_smooth_min(a,b,k); }
 #[cfg(not(feature="blood-native"))] {
  if k<=0.000001{return a.min(b)}let h=((k-(a-b).abs())/k).max(0.0);a.min(b)-h*h*k*0.25
 }
}
pub fn distance(s:&Shape,p:[f32;3])->f32{
 #[cfg(feature="blood-native")] unsafe {
  match s {
   Shape::Ellipsoid{radius:r}=>return radinvfx_blood_ellipsoid_distance(p[0],p[1],p[2],r[0],r[1],r[2]),
   Shape::Capsule{a,b,radius}=>return radinvfx_blood_capsule_distance(p[0],p[1],p[2],a[0],a[1],a[2],b[0],b[1],b[2],*radius),
   Shape::RoundedBox{half,radius}=>return radinvfx_blood_rounded_box_distance(p[0],p[1],p[2],half[0],half[1],half[2],*radius),
   Shape::Torus{major,minor}=>return radinvfx_blood_torus_distance(p[0],p[1],p[2],*major,*minor),
   Shape::Translated{shape,offset}=>return distance(shape,[p[0]-offset[0],p[1]-offset[1],p[2]-offset[2]]),
   Shape::Union{parts,smoothness}=>{
    let mut it=parts.iter();
    let Some(first)=it.next() else{return f32::INFINITY};
    let mut d=distance(first,p);
    for part in it{d=smooth_min(d,distance(part,p),*smoothness);}
    return d;
   }
  }
 }
 #[cfg(not(feature="blood-native"))]
 match s{
  Shape::Ellipsoid{radius:r}=>{let r=[r[0].max(1e-5),r[1].max(1e-5),r[2].max(1e-5)];let k0=len([p[0]/r[0],p[1]/r[1],p[2]/r[2]]);let k1=len([p[0]/(r[0]*r[0]),p[1]/(r[1]*r[1]),p[2]/(r[2]*r[2])]);if k1<=1e-6{-r[0].min(r[1]).min(r[2])}else{k0*(k0-1.0)/k1}},
  Shape::Capsule{a,b,radius}=>{let pa=sub(p,*a);let ba=sub(*b,*a);let h=(dot(pa,ba)/dot(ba,ba).max(1e-8)).clamp(0.0,1.0);len(sub(pa,[ba[0]*h,ba[1]*h,ba[2]*h]))-radius.max(0.0)},
  Shape::RoundedBox{half,radius}=>{let r=radius.max(0.0);let q=[p[0].abs()-half[0]+r,p[1].abs()-half[1]+r,p[2].abs()-half[2]+r];len([q[0].max(0.0),q[1].max(0.0),q[2].max(0.0)])+q[0].max(q[1]).max(q[2]).min(0.0)-r},
  Shape::Torus{major,minor}=>{let x=(p[0]*p[0]+p[2]*p[2]).sqrt()-major.max(0.0);(x*x+p[1]*p[1]).sqrt()-minor.max(0.0)},
  Shape::Translated{shape,offset}=>distance(shape,[p[0]-offset[0],p[1]-offset[1],p[2]-offset[2]]),
  Shape::Union{parts,smoothness}=>{let mut it=parts.iter();let Some(first)=it.next() else{return f32::INFINITY};let mut d=distance(first,p);for part in it{d=smooth_min(d,distance(part,p),*smoothness);}d}
 }
}



pub fn creature_shape() -> Shape {
    let ellipsoid = |radius| Shape::Ellipsoid { radius };
    let capsule = |a,b,radius| Shape::Capsule { a,b,radius };
    Shape::Union {
        smoothness: 0.16,
        parts: vec![
            Shape::Translated { shape: Box::new(ellipsoid([0.58,0.78,0.43])), offset:[0.0,0.0,0.0] },
            Shape::Translated { shape: Box::new(ellipsoid([0.40,0.42,0.36])), offset:[0.0,0.88,0.02] },
            capsule([-0.42,0.42,0.0],[-0.88,-0.16,0.0],0.22),
            capsule([0.42,0.42,0.0],[0.88,-0.16,0.0],0.22),
            capsule([-0.25,-0.52,0.0],[-0.32,-1.10,0.0],0.25),
            capsule([0.25,-0.52,0.0],[0.32,-1.10,0.0],0.25),
            capsule([-0.22,1.12,0.0],[-0.30,1.46,0.0],0.105),
            capsule([0.22,1.12,0.0],[0.30,1.46,0.0],0.105),
        ],
    }
}

/// Polygonise a signed-distance field into a watertight indexed triangle mesh.
/// A conforming six-tetrahedra decomposition and a global lattice-edge cache
/// ensure neighbouring cells reuse identical surface vertices.
pub fn mesh_from_shape(shape: &Shape, resolution: usize) -> Result<crate::mesh::MeshData, String> {
    use std::collections::HashMap;
    let n = resolution.clamp(12, 64);
    let bounds = 1.7_f32;
    let step = (2.0 * bounds) / n as f32;
    let side = n + 1;
    let count = side * side * side;
    let mut field = vec![0.0_f32; count];
    let mut positions = vec![[0.0_f32; 3]; count];
    let index = |x: usize, y: usize, z: usize| (z * side + y) * side + x;
    for z in 0..=n {
        for y in 0..=n {
            for x in 0..=n {
                let p = [-bounds + x as f32 * step, -bounds + y as f32 * step, -bounds + z as f32 * step];
                let i = index(x, y, z);
                positions[i] = p;
                field[i] = distance(shape, p);
            }
        }
    }

    let mut mesh = crate::mesh::MeshData::default();
    let mut edge_cache: HashMap<(usize, usize), u32> = HashMap::new();
    let mut vertex_on_edge = |a: usize, b: usize, mesh: &mut crate::mesh::MeshData| -> u32 {
        let key = if a < b { (a, b) } else { (b, a) };
        if let Some(&v) = edge_cache.get(&key) { return v; }
        let da = field[a];
        let db = field[b];
        let denom = da - db;
        let t = if denom.abs() < 1.0e-8 { 0.5 } else { (da / denom).clamp(0.0, 1.0) };
        let pa = positions[a];
        let pb = positions[b];
        let p = [
            pa[0] + (pb[0] - pa[0]) * t,
            pa[1] + (pb[1] - pa[1]) * t,
            pa[2] + (pb[2] - pa[2]) * t,
        ];
        let id = mesh.vertices.len() as u32;
        mesh.vertices.push(p);
        edge_cache.insert(key, id);
        id
    };

    let tetrahedra = [
        [0usize, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6],
        [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6],
    ];
    let corners = [
        [0usize, 0usize, 0usize], [1, 0, 0], [1, 1, 0], [0, 1, 0],
        [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
    ];
    for z in 0..n {
        for y in 0..n {
            for x in 0..n {
                let mut ids = [0usize; 8];
                for c in 0..8 {
                    ids[c] = index(x + corners[c][0], y + corners[c][1], z + corners[c][2]);
                }
                for tet in tetrahedra {
                    let inside: Vec<usize> = tet.iter().copied().filter(|&c| field[ids[c]] < 0.0).collect();
                    let outside: Vec<usize> = tet.iter().copied().filter(|&c| field[ids[c]] >= 0.0).collect();
                    if inside.is_empty() || outside.is_empty() { continue; }
                    if inside.len() == 1 || outside.len() == 1 {
                        let (pivot, others) = if inside.len() == 1 { (inside[0], outside.as_slice()) } else { (outside[0], inside.as_slice()) };
                        let tri = [
                            vertex_on_edge(ids[pivot], ids[others[0]], &mut mesh),
                            vertex_on_edge(ids[pivot], ids[others[1]], &mut mesh),
                            vertex_on_edge(ids[pivot], ids[others[2]], &mut mesh),
                        ];
                        mesh.indices.extend(tri);
                    } else {
                        let a = inside[0]; let b = inside[1];
                        let c = outside[0]; let d = outside[1];
                        let ac = vertex_on_edge(ids[a], ids[c], &mut mesh);
                        let ad = vertex_on_edge(ids[a], ids[d], &mut mesh);
                        let bc = vertex_on_edge(ids[b], ids[c], &mut mesh);
                        let bd = vertex_on_edge(ids[b], ids[d], &mut mesh);
                        mesh.indices.extend([ac, ad, bc, ad, bd, bc]);
                    }
                }
            }
        }
    }
    if mesh.vertices.is_empty() || mesh.indices.is_empty() {
        return Err("SDF did not cross the sampling volume; increase bounds or inspect the shape".into());
    }

    // Orient every face so its normal points toward increasing SDF values.
    for tri in mesh.indices.chunks_exact_mut(3) {
        let a = mesh.vertices[tri[0] as usize];
        let b = mesh.vertices[tri[1] as usize];
        let c = mesh.vertices[tri[2] as usize];
        let u = sub(b, a);
        let v = sub(c, a);
        let normal = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
        ];
        let center = [
            (a[0] + b[0] + c[0]) / 3.0,
            (a[1] + b[1] + c[1]) / 3.0,
            (a[2] + b[2] + c[2]) / 3.0,
        ];
        let normal_len = len(normal).max(1.0e-8);
        let offset = [
            normal[0] / normal_len * step * 0.15,
            normal[1] / normal_len * step * 0.15,
            normal[2] / normal_len * step * 0.15,
        ];
        let plus = [center[0] + offset[0], center[1] + offset[1], center[2] + offset[2]];
        let minus = [center[0] - offset[0], center[1] - offset[1], center[2] - offset[2]];
        if distance(shape, plus) < distance(shape, minus) { tri.swap(1, 2); }
    }
    crate::mesh::recalculate_normals(&mut mesh);
    let stats = crate::mesh::topology_stats(&mesh);
    if stats.boundary_edges != 0 || stats.non_manifold_edges != 0 {
        return Err(format!("SDF topology validation failed: {} boundary, {} non-manifold edges", stats.boundary_edges, stats.non_manifold_edges));
    }
    Ok(mesh)
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn source_is_embedded(){assert!(BLOOD_KERNEL_SOURCE.contains("namespace radinvfx.blood"));assert!(BLOOD_KERNEL_SOURCE.contains("radinvfx_blood_smooth_min"));}
 #[test]fn sdf_signs_are_consistent(){let s=Shape::Ellipsoid{radius:[1.0;3]};assert!(distance(&s,[0.0;3])<0.0);assert!(distance(&s,[2.0,0.0,0.0])>0.0);let creature=creature_shape();assert!(distance(&creature,[0.0,0.0,0.0])<0.0);assert!(distance(&creature,[0.0,0.0,1.5])>0.0);}
 #[test]fn sdf_mesh_is_closed(){let m=mesh_from_shape(&Shape::Ellipsoid{radius:[0.7,0.8,0.6]},20).unwrap();let s=crate::mesh::topology_stats(&m);assert_eq!(s.boundary_edges,0);assert_eq!(s.non_manifold_edges,0);assert!(s.triangles>100);}
 #[test]fn composite_creature_generates_closed_mesh(){let m=mesh_from_shape(&creature_shape(),24).unwrap();let stats=crate::mesh::topology_stats(&m);assert_eq!(stats.boundary_edges,0);assert_eq!(stats.non_manifold_edges,0);assert!(stats.triangles>500);}
 #[cfg(feature="blood-native")]#[test]fn native_blood_abi_is_linked(){unsafe{assert_eq!(radinvfx_blood_version(),1);}}
}
