//! Common topology-preserving mesh transform kernels.
pub const CENTER: u32 = 1;
pub const NORMALIZE: u32 = 2;
const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;

pub fn center_normalize(positions: &mut [f32], mode: u32) -> Result<(), i32> {
    if positions.len() % 3 != 0 || positions.is_empty() || positions.len()/3 > MAX_VERTICES {
        return Err(-2);
    }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-3); }
    if mode != CENTER && mode != NORMALIZE { return Err(-5); }
    let mut min = [f32::INFINITY;3];
    let mut max = [f32::NEG_INFINITY;3];
    for point in positions.chunks_exact(3) {
        for axis in 0..3 {
            min[axis] = min[axis].min(point[axis]);
            max[axis] = max[axis].max(point[axis]);
        }
    }
    let center = [(min[0]+max[0])*0.5,(min[1]+max[1])*0.5,(min[2]+max[2])*0.5];
    let span = (max[0]-min[0]).max(max[1]-min[1]).max(max[2]-min[2]).max(1.0e-8);
    let scale = if mode == NORMALIZE { 1.0/span } else { 1.0 };
    for point in positions.chunks_exact_mut(3) {
        for axis in 0..3 { point[axis] = (point[axis]-center[axis])*scale; }
    }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-6); }
    Ok(())
}

pub fn flip_normals(indices: &mut [u32]) -> Result<(), i32> {
    if indices.len() % 3 != 0 || indices.len() > MAX_INDICES { return Err(-2); }
    for triangle in indices.chunks_exact_mut(3) {
        triangle.swap(1,2);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{center_normalize,flip_normals,CENTER,NORMALIZE};

    #[test]
    fn centers_and_normalizes_against_the_largest_axis_span() {
        let mut points = [1.0f32,2.0,3.0, 5.0,6.0,7.0];
        center_normalize(&mut points,CENTER).unwrap();
        assert_eq!(points,[-2.0,-2.0,-2.0, 2.0,2.0,2.0]);
        center_normalize(&mut points,NORMALIZE).unwrap();
        assert_eq!(points,[-0.5,-0.5,-0.5, 0.5,0.5,0.5]);
    }

    #[test]
    fn flips_triangle_winding_without_changing_vertex_references() {
        let mut indices = [0u32,1,2, 4,5,6];
        flip_normals(&mut indices).unwrap();
        assert_eq!(indices,[0,2,1,4,6,5]);
    }
}
