//! Deterministic UV projection kernels for indexed triangle meshes.
const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;

fn normalize(value: f32, min: f32, max: f32) -> f32 {
    let span = max - min;
    if span.abs() < 1.0e-8 { 0.5 } else { (value - min) / span }
}

pub fn generate_uv(positions: &[f32], indices: &[u32], mode: u32) -> Result<Vec<f32>, i32> {
    if positions.len() % 3 != 0 || positions.is_empty()
        || positions.len()/3 > MAX_VERTICES || indices.len() % 3 != 0
        || indices.len() > MAX_INDICES {
        return Err(-2);
    }
    if mode < 1 || mode > 4 { return Err(-5); }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-3); }
    let count = positions.len()/3;
    if indices.iter().any(|&i| i as usize >= count) { return Err(-4); }

    let mut min = [f32::INFINITY;3];
    let mut max = [f32::NEG_INFINITY;3];
    for p in positions.chunks_exact(3) {
        for axis in 0..3 {
            min[axis] = min[axis].min(p[axis]);
            max[axis] = max[axis].max(p[axis]);
        }
    }

    let mut normals = vec![[0.0f32;3]; count];
    if mode == 4 {
        for tri in indices.chunks_exact(3) {
            let a=tri[0] as usize; let b=tri[1] as usize; let c=tri[2] as usize;
            let p=&positions;
            let ab=[p[b*3]-p[a*3],p[b*3+1]-p[a*3+1],p[b*3+2]-p[a*3+2]];
            let ac=[p[c*3]-p[a*3],p[c*3+1]-p[a*3+1],p[c*3+2]-p[a*3+2]];
            let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
            for id in [a,b,c] { for axis in 0..3 { normals[id][axis]+=n[axis]; } }
        }
    }

    let mut uv=Vec::with_capacity(count*2);
    for (id,p) in positions.chunks_exact(3).enumerate() {
        let (u_axis,v_axis)=if mode==4 {
            let n=normals[id];
            let ax=n[0].abs(); let ay=n[1].abs(); let az=n[2].abs();
            if ax>=ay && ax>=az { (2,1) } else if ay>=az { (0,2) } else { (0,1) }
        } else {
            match mode { 1=>(0,1), 2=>(0,2), 3=>(1,2), _=>(0,1) }
        };
        uv.push(normalize(p[u_axis],min[u_axis],max[u_axis]));
        uv.push(normalize(p[v_axis],min[v_axis],max[v_axis]));
    }
    Ok(uv)
}

#[cfg(test)]
mod tests {
    use super::generate_uv;

    #[test]
    fn planar_xy_projection_is_normalized_to_mesh_bounds() {
        let p=[-2.0f32,1.0,0.0, 2.0,1.0,0.0, -2.0,5.0,0.0];
        let uv=generate_uv(&p,&[0,1,2],1).unwrap();
        assert_eq!(uv,[0.0,0.0,1.0,0.0,0.0,1.0]);
    }

    #[test]
    fn planar_xz_projection_uses_x_and_z() {
        let p=[0.0f32,50.0,-2.0, 4.0,50.0,2.0, 2.0,-50.0,0.0];
        let uv=generate_uv(&p,&[0,1,2],2).unwrap();
        assert_eq!(uv,[0.0,0.0,1.0,1.0,0.5,0.5]);
    }

    #[test]
    fn box_projection_returns_finite_uvs_for_each_vertex() {
        let p=[0.0f32,0.0,0.0, 1.0,0.0,0.0, 0.0,1.0,0.0];
        let uv=generate_uv(&p,&[0,1,2],4).unwrap();
        assert_eq!(uv.len(),6);
        assert!(uv.iter().all(|v|v.is_finite()&&*v>=0.0&&*v<=1.0));
    }

    #[test]
    fn rejects_bad_indices_and_unknown_projection_modes() {
        let p=[0.0f32,0.0,0.0, 1.0,0.0,0.0, 0.0,1.0,0.0];
        assert_eq!(generate_uv(&p,&[0,1,3],1),Err(-4));
        assert_eq!(generate_uv(&p,&[0,1,2],9),Err(-5));
    }
}
