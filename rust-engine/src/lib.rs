//! radinVFX deterministic low-level particle integration kernel.
//! The same core compiles natively for tests and to WebAssembly for the Android WebView.

const MAX_FLOATS: usize = 6 * 4096;

fn integrate_slice(data: &mut [f32], dt: f32, gravity: f32) {
    for particle in data.chunks_exact_mut(6) {
        // Layout: position xyz, velocity xyz.
        particle[4] += gravity * dt;
        particle[0] += particle[3] * dt;
        particle[1] += particle[4] * dt;
        particle[2] += particle[5] * dt;
    }
}

#[no_mangle]
pub extern "C" fn radinvfx_version() -> u32 { 1 }

#[no_mangle]
pub extern "C" fn radinvfx_alloc(float_count: usize) -> *mut f32 {
    if float_count == 0 || float_count > MAX_FLOATS { return core::ptr::null_mut(); }
    let mut buffer = Vec::<f32>::with_capacity(float_count);
    let ptr = buffer.as_mut_ptr();
    core::mem::forget(buffer);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn radinvfx_free(ptr: *mut f32, float_count: usize) {
    if !ptr.is_null() && float_count > 0 && float_count <= MAX_FLOATS {
        drop(Vec::from_raw_parts(ptr, 0, float_count));
    }
}

#[no_mangle]
pub unsafe extern "C" fn radinvfx_integrate_batch(
    ptr: *mut f32,
    float_count: usize,
    dt: f32,
    gravity: f32,
) -> u32 {
    if ptr.is_null() || float_count == 0 || float_count > MAX_FLOATS
        || float_count % 6 != 0 || !dt.is_finite() || !gravity.is_finite()
        || dt < 0.0 || dt > 1.0 {
        return 0;
    }
    let data = core::slice::from_raw_parts_mut(ptr, float_count);
    integrate_slice(data, dt, gravity);
    (float_count / 6) as u32
}

#[cfg(test)]
mod tests {
    use super::integrate_slice;

    #[test]
    fn integrates_gravity_and_position() {
        let mut p = [1.0, 2.0, 3.0, 2.0, 4.0, -1.0];
        integrate_slice(&mut p, 0.5, -2.0);
        assert_eq!(p, [2.0, 3.5, 2.5, 2.0, 3.0, -1.0]);
    }

    #[test]
    fn handles_multiple_particles() {
        let mut p = [0.0; 12];
        p[3] = 1.0;
        p[9] = -2.0;
        integrate_slice(&mut p, 1.0, 0.0);
        assert_eq!(p[0], 1.0);
        assert_eq!(p[6], -2.0);
    }
}
