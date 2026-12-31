//! CPU-side indexed-mesh deformation kernels used by the procedural modifier stack.
const MAX_VERTICES: usize = 200_000;

/// Stable modifier IDs shared with the browser adapter.
pub const SPHERIZE: u32 = 1;
pub const FLATTEN: u32 = 2;
pub const DISPLACE: u32 = 3;
pub const TWIST_X: u32 = 4;
pub const TWIST_Z: u32 = 5;
pub const INFLATE: u32 = 6;
pub const TWIST_Y: u32 = 7;
pub const BEND: u32 = 8;
pub const TAPER: u32 = 9;
pub const WAVE: u32 = 10;
pub const NOISE: u32 = 11;

pub fn deform(positions: &mut [f32], modifier: u32, amount: f32, seed: f32) -> Result<(), i32> {
    if positions.len() % 3 != 0 || positions.len() / 3 == 0 || positions.len() / 3 > MAX_VERTICES {
        return Err(-2);
    }
    if !amount.is_finite() || !seed.is_finite() || positions.iter().any(|v| !v.is_finite()) {
        return Err(-3);
    }
    if !(SPHERIZE..=NOISE).contains(&modifier) {
        return Err(-5);
    }

    for (index, point) in positions.chunks_exact_mut(3).enumerate() {
        let (x, y, z) = (point[0], point[1], point[2]);
        let radius = (x*x + y*y + z*z).sqrt().max(1.0e-12);
        match modifier {
            SPHERIZE => {
                let f = amount.clamp(0.0, 1.0);
                point[0] = x * (1.0 - f) + x / radius * f;
                point[1] = y * (1.0 - f) + y / radius * f;
                point[2] = z * (1.0 - f) + z / radius * f;
            }
            FLATTEN => point[1] = y * (1.0 - amount.abs().clamp(0.0, 1.0)),
            DISPLACE => {
                let value = (x*12.9898 + y*78.233 + z*37.719 + seed).sin() * 43758.5453;
                point[1] = y + (value - value.floor()) * 2.0 * amount;
            }
            TWIST_X => {
                let angle = x * amount;
                let (s, c) = angle.sin_cos();
                point[1] = y*c - z*s;
                point[2] = y*s + z*c;
            }
            TWIST_Z => {
                let angle = z * amount;
                let (s, c) = angle.sin_cos();
                point[0] = x*c - y*s;
                point[1] = x*s + y*c;
            }
            INFLATE => {
                point[0] = x + x/radius*amount;
                point[1] = y + y/radius*amount;
                point[2] = z + z/radius*amount;
            }
            TWIST_Y => {
                let angle = y * amount;
                let (s, c) = angle.sin_cos();
                point[0] = x*c - z*s;
                point[2] = x*s + z*c;
            }
            BEND => {
                let angle = x * amount;
                let (s, c) = angle.sin_cos();
                point[1] = y*c - z*s;
                point[2] = y*s + z*c;
            }
            TAPER => {
                let factor = (1.0 + y*amount).clamp(0.08, 4.0);
                point[0] = x*factor;
                point[2] = z*factor;
            }
            WAVE => point[1] = y + (x*5.0 + z*4.0).sin()*amount,
            NOISE => {
                let n = index as f32 * 3.0 + seed;
                let q = (n*12.9898).sin()*43758.5453;
                point[0] = x + ((q-q.floor())*2.0 - 1.0)*amount;
                point[1] = y + (n*78.233).sin()*amount;
                point[2] = z + (n*31.71).cos()*amount;
            }
            _ => unreachable!(),
        }
    }
    if positions.iter().any(|v| !v.is_finite()) { return Err(-6); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wave_matches_browser_modifier_formula() {
        let mut points = [0.0f32, 0.0, 0.0, 1.0, 2.0, 0.0];
        deform(&mut points, WAVE, 0.5, 13.0).unwrap();
        assert!((points[1] - 0.0).abs() < 1e-6);
        assert!((points[4] - (2.0 + 5.0f32.sin()*0.5)).abs() < 1e-6);
    }

    #[test]
    fn flatten_and_spherize_are_bounded() {
        let mut points = [1.0f32, 2.0, 0.0];
        deform(&mut points, FLATTEN, 1.0, 0.0).unwrap();
        assert_eq!(points[1], 0.0);
        deform(&mut points, SPHERIZE, 1.0, 0.0).unwrap();
        assert!((points[0] - 1.0).abs() < 1e-6);
        assert_eq!(points[1], 0.0);
    }

    #[test]
    fn seeded_noise_matches_browser_vertex_offset_formula() {
        let mut points = [0.25f32, 0.5, -0.75];
        let (x, y, z) = (points[0], points[1], points[2]);
        let seed = 7.0f32;
        let q = ((0.0 + seed) * 12.9898).sin() * 43758.5453;
        let expected_x = x + ((q - q.floor()) * 2.0 - 1.0) * 0.2;
        deform(&mut points, NOISE, 0.2, seed).unwrap();
        assert!((points[0] - expected_x).abs() < 1e-5);
        assert!((points[1] - (y + (seed*78.233).sin()*0.2)).abs() < 1e-5);
        assert!((points[2] - (z + (seed*31.71).cos()*0.2)).abs() < 1e-5);
    }

    #[test]
    fn rejects_invalid_buffers_and_unknown_modifiers() {
        assert_eq!(deform(&mut [0.0, 1.0], WAVE, 1.0, 0.0), Err(-2));
        assert_eq!(deform(&mut [f32::NAN, 0.0, 0.0], WAVE, 1.0, 0.0), Err(-3));
        assert_eq!(deform(&mut [0.0, 0.0, 0.0], 99, 1.0, 0.0), Err(-5));
    }
}
