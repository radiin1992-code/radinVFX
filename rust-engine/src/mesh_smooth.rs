//! Indexed-neighbour smoothing kernel shared by the browser mesh modifier stack.
use std::collections::HashSet;

const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;

pub fn smooth(positions: &mut [f32], indices: &[u32], amount: f32) -> Result<(), i32> {
    if positions.len() % 3 != 0 || indices.len() % 3 != 0 {
        return Err(-2);
    }
    let vertex_count = positions.len() / 3;
    if vertex_count == 0 || vertex_count > MAX_VERTICES || indices.len() > MAX_INDICES {
        return Err(-2);
    }
    if !amount.is_finite() || amount.abs() > 4.0 || positions.iter().any(|v| !v.is_finite()) {
        return Err(-3);
    }
    if indices.iter().any(|&i| i as usize >= vertex_count) {
        return Err(-4);
    }

    let mut adjacency: Vec<HashSet<usize>> = (0..vertex_count).map(|_| HashSet::new()).collect();
    for triangle in indices.chunks_exact(3) {
        let (a,b,c) = (triangle[0] as usize, triangle[1] as usize, triangle[2] as usize);
        adjacency[a].extend([b,c]);
        adjacency[b].extend([a,c]);
        adjacency[c].extend([a,b]);
    }
    let original = positions.to_vec();
    for (vertex, neighbors) in adjacency.iter_mut().enumerate() {
        if neighbors.is_empty() { continue; }
        let mut ordered: Vec<usize> = neighbors.drain().collect();
        ordered.sort_unstable();
        let count = ordered.len() as f32;
        for axis in 0..3 {
            let sum: f32 = ordered.iter().map(|&neighbor| original[neighbor*3+axis]).sum();
            let index = vertex*3+axis;
            positions[index] = original[index]*(1.0-amount) + (sum/count)*amount;
        }
    }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-5); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::smooth;

    #[test]
    fn averages_unique_indexed_neighbours_like_browser_relax_modifier() {
        let mut positions = [0.0f32,0.0,0.0, 2.0,0.0,0.0, 0.0,2.0,0.0, 2.0,2.0,0.0];
        let indices = [0u32,1,2, 1,3,2];
        smooth(&mut positions,&indices,0.5).unwrap();
        assert!((positions[0]-0.5).abs()<1e-6);
        assert!((positions[3]-(4.0/3.0)).abs()<1e-6);
        assert!((positions[6]-(2.0/3.0)).abs()<1e-6);
        assert!((positions[9]-1.5).abs()<1e-6);
    }

    #[test]
    fn rejects_invalid_indices_and_non_finite_strength() {
        let mut positions = [0.0f32,0.0,0.0, 1.0,0.0,0.0, 0.0,1.0,0.0];
        assert_eq!(smooth(&mut positions,&[0,1,3],0.5),Err(-4));
        assert_eq!(smooth(&mut positions,&[0,1,2],f32::NAN),Err(-3));
    }
}
