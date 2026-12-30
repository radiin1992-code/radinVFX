//! Rust-side indexed triangle mesh diagnostics shared by native tests and WebAssembly.
use std::collections::HashMap;

const MAX_VERTICES: usize = 200_000;
const MAX_INDICES: usize = 600_000;
const REPORT_FLOATS: usize = 13;

/// Report layout:
/// [vertices, triangles, unique_edges, boundary_edges, non_manifold_edges,
///  degenerate_triangles, surface_area, min_x, min_y, min_z, max_x, max_y, max_z]
fn analyze(positions: &[f32], indices: &[u32]) -> Result<[f32; REPORT_FLOATS], i32> {
    if positions.len() % 3 != 0 || indices.len() % 3 != 0 {
        return Err(-2);
    }
    let vertices = positions.len() / 3;
    if vertices < 3 || vertices > MAX_VERTICES || indices.len() < 3 || indices.len() > MAX_INDICES {
        return Err(-2);
    }
    if positions.iter().any(|v| !v.is_finite()) {
        return Err(-3);
    }
    if indices.iter().any(|&i| i as usize >= vertices) {
        return Err(-4);
    }

    let mut min = [f32::INFINITY; 3];
    let mut max = [f32::NEG_INFINITY; 3];
    for point in positions.chunks_exact(3) {
        for axis in 0..3 {
            min[axis] = min[axis].min(point[axis]);
            max[axis] = max[axis].max(point[axis]);
        }
    }

    let point = |index: u32| -> [f32; 3] {
        let start = index as usize * 3;
        [positions[start], positions[start + 1], positions[start + 2]]
    };
    let mut edges: HashMap<(u32, u32), u32> = HashMap::with_capacity(indices.len());
    let mut degenerate = 0usize;
    let mut area = 0.0f64;

    for tri in indices.chunks_exact(3) {
        let (a, b, c) = (point(tri[0]), point(tri[1]), point(tri[2]));
        let ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let cross = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0],
        ];
        let twice_area = ((cross[0] as f64).powi(2)
            + (cross[1] as f64).powi(2)
            + (cross[2] as f64).powi(2)).sqrt();
        if twice_area <= 1.0e-10 {
            degenerate += 1;
        } else {
            area += twice_area * 0.5;
        }

        let triangle_edges = [
            (tri[0].min(tri[1]), tri[0].max(tri[1])),
            (tri[1].min(tri[2]), tri[1].max(tri[2])),
            (tri[2].min(tri[0]), tri[2].max(tri[0])),
        ];
        for edge_index in 0..3 {
            let key = triangle_edges[edge_index];
            // A degenerate triangle can mention the same undirected edge twice.
            // Count incidence once per face, not once per repeated corner pair.
            if !triangle_edges[..edge_index].contains(&key) {
                *edges.entry(key).or_insert(0) += 1;
            }
        }
    }

    let boundary = edges.values().filter(|&&count| count == 1).count();
    let non_manifold = edges.values().filter(|&&count| count > 2).count();
    Ok([
        vertices as f32,
        (indices.len() / 3) as f32,
        edges.len() as f32,
        boundary as f32,
        non_manifold as f32,
        degenerate as f32,
        area as f32,
        min[0], min[1], min[2],
        max[0], max[1], max[2],
    ])
}

/// Analyze a validated indexed triangle mesh. Returns triangle count or a negative
/// validation code. Output must point to at least 13 float32 values.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_analyze(
    positions_ptr: *const f32,
    vertex_count: usize,
    indices_ptr: *const u32,
    index_count: usize,
    output_ptr: *mut f32,
    output_len: usize,
) -> i32 {
    if positions_ptr.is_null() || indices_ptr.is_null() || output_ptr.is_null() {
        return -1;
    }
    if output_len < REPORT_FLOATS || vertex_count > MAX_VERTICES || index_count > MAX_INDICES {
        return -2;
    }
    let positions = core::slice::from_raw_parts(positions_ptr, vertex_count.saturating_mul(3));
    let indices = core::slice::from_raw_parts(indices_ptr, index_count);
    let report = match analyze(positions, indices) {
        Ok(value) => value,
        Err(code) => return code,
    };
    core::ptr::copy_nonoverlapping(report.as_ptr(), output_ptr, REPORT_FLOATS);
    (index_count / 3) as i32
}

#[cfg(test)]
mod tests {
    use super::analyze;

    #[test]
    fn reports_topology_area_and_bounds_for_two_triangles() {
        let positions = [
            0.0, 0.0, 0.0,
            1.0, 0.0, 0.0,
            1.0, 1.0, 0.0,
            0.0, 1.0, 0.0,
        ];
        let indices = [0, 1, 2, 0, 2, 3];
        let r = analyze(&positions, &indices).unwrap();
        assert_eq!(&r[0..6], &[4.0, 2.0, 5.0, 4.0, 0.0, 0.0]);
        assert!((r[6] - 1.0).abs() < 1.0e-6);
        assert_eq!(&r[7..10], &[0.0, 0.0, 0.0]);
        assert_eq!(&r[10..13], &[1.0, 1.0, 0.0]);
    }

    #[test]
    fn identifies_non_manifold_edges_and_degenerate_triangles() {
        let positions = [
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0,
            0.0, -1.0, 0.0, 0.0, 0.0, 1.0,
        ];
        let indices = [0, 1, 2, 1, 0, 3, 0, 1, 4, 0, 0, 2];
        let r = analyze(&positions, &indices).unwrap();
        assert_eq!(r[1], 4.0);
        assert_eq!(r[4], 1.0);
        assert_eq!(r[5], 1.0);
    }

    #[test]
    fn rejects_non_finite_positions_and_out_of_range_indices() {
        assert_eq!(analyze(&[0.0, 0.0, f32::NAN, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0], &[0, 1, 2]), Err(-3));
        assert_eq!(analyze(&[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0], &[0, 1, 3]), Err(-4));
    }
}
