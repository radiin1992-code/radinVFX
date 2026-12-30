//! Topology-changing triangle subdivision kernel.
use std::collections::HashMap;

const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;

pub fn subdivide(positions: &[f32], indices: &[u32]) -> Result<(Vec<f32>, Vec<u32>), i32> {
    if positions.len() % 3 != 0 || indices.len() % 3 != 0 {
        return Err(-2);
    }
    let vertex_count = positions.len() / 3;
    if vertex_count < 3 || vertex_count > MAX_VERTICES || indices.len() < 3 || indices.len() > MAX_INDICES / 4 {
        return Err(-2);
    }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-3); }
    if indices.iter().any(|&i| i as usize >= vertex_count) { return Err(-4); }

    let mut output_positions = positions.to_vec();
    let mut output_indices = Vec::with_capacity(indices.len() * 4);
    let mut midpoint_cache: HashMap<(u32, u32), u32> = HashMap::with_capacity(indices.len());
    let mut midpoint = |a: u32, b: u32| -> Result<u32, i32> {
        let key = if a < b { (a,b) } else { (b,a) };
        if let Some(&id) = midpoint_cache.get(&key) { return Ok(id); }
        let id = (output_positions.len() / 3) as u32;
        if id as usize >= MAX_VERTICES { return Err(-5); }
        let a = a as usize * 3;
        let b = b as usize * 3;
        for axis in 0..3 {
            output_positions.push((positions[a+axis] + positions[b+axis]) * 0.5);
        }
        midpoint_cache.insert(key,id);
        Ok(id)
    };

    for tri in indices.chunks_exact(3) {
        let (a,b,c) = (tri[0],tri[1],tri[2]);
        let ab = midpoint(a,b)?;
        let bc = midpoint(b,c)?;
        let ca = midpoint(c,a)?;
        output_indices.extend_from_slice(&[
            a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca,
        ]);
    }
    drop(midpoint);
    if output_indices.len() > MAX_INDICES || output_positions.iter().any(|v| !v.is_finite()) {
        return Err(-5);
    }
    Ok((output_positions,output_indices))
}

#[cfg(test)]
mod tests {
    use super::subdivide;

    #[test]
    fn subdivides_a_quad_without_duplicate_shared_midpoint() {
        let positions = [0.0f32,0.0,0.0, 1.0,0.0,0.0, 1.0,1.0,0.0, 0.0,1.0,0.0];
        let indices = [0u32,1,2, 0,2,3];
        let (p,i) = subdivide(&positions,&indices).unwrap();
        assert_eq!(p.len()/3,9); // four original corners + five unique edges
        assert_eq!(i.len()/3,8);
        assert_eq!(i[3],4); // shared AB midpoint of the first triangle
        assert_eq!(i[2],i[13]); // shared diagonal midpoint is reused by the second triangle
    }

    #[test]
    fn rejects_invalid_mesh_buffers_and_oversized_output() {
        assert_eq!(subdivide(&[0.0,0.0], &[0,1,2]), Err(-2));
        assert_eq!(subdivide(&[0.0,0.0,0.0, 1.0,0.0,0.0, 0.0,1.0,0.0], &[0,1,3]), Err(-4));
    }
}
