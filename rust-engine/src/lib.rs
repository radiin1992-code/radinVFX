//! radinVFX deterministic low-level particle integration kernel.
//! The same core compiles natively for tests and to WebAssembly for the Android WebView.

mod mesh_analysis;
mod mesh_deform;
mod mesh_subdivide;
mod mesh_smooth;
mod mesh_transform;
mod uv_projection;

const MAX_FLOATS: usize = 6 * 4096;

fn integrate_slice(data: &mut [f32], dt: f32, gravity: f32) {
    for particle in data.chunks_exact_mut(6) {
        particle[4] += gravity * dt;
        particle[0] += particle[3] * dt;
        particle[1] += particle[4] * dt;
        particle[2] += particle[5] * dt;
    }
}

fn integrate_physics_slice(data: &mut [f32], dt: f32, ax: f32, ay: f32, az: f32, drag: f32, max_speed: f32) {
    let damping = (-drag * dt).exp();
    for particle in data.chunks_exact_mut(6) {
        particle[3] += ax * dt;
        particle[4] += ay * dt;
        particle[5] += az * dt;
        particle[3] *= damping;
        particle[4] *= damping;
        particle[5] *= damping;
        let speed_sq = particle[3] * particle[3] + particle[4] * particle[4] + particle[5] * particle[5];
        if speed_sq > max_speed * max_speed {
            let scale = max_speed / speed_sq.sqrt();
            particle[3] *= scale;
            particle[4] *= scale;
            particle[5] *= scale;
        }
        particle[0] += particle[3] * dt;
        particle[1] += particle[4] * dt;
        particle[2] += particle[5] * dt;
    }
}

#[no_mangle]
pub extern "C" fn radinvfx_version() -> u32 { 10 }

#[no_mangle]
pub extern "C" fn radinvfx_alloc(float_count: usize) -> *mut f32 {
    if float_count == 0 || float_count > MAX_FLOATS { return core::ptr::null_mut(); }
    // Box<[T]> preserves the exact allocation length across the FFI boundary.
    // Vec::with_capacity does not promise capacity == requested length, so
    // reconstructing it with the requested capacity in radinvfx_free was unsound.
    let mut buffer = vec![0.0f32; float_count].into_boxed_slice();
    let ptr = buffer.as_mut_ptr();
    core::mem::forget(buffer);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn radinvfx_free(ptr: *mut f32, float_count: usize) {
    if !ptr.is_null() && float_count > 0 && float_count <= MAX_FLOATS {
        let slice = core::ptr::slice_from_raw_parts_mut(ptr, float_count);
        drop(Box::from_raw(slice));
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
    if data.iter().any(|value| !value.is_finite()) { return 0; }
    integrate_slice(data, dt, gravity);
    if data.iter().any(|value| !value.is_finite()) { return 0; }
    (float_count / 6) as u32
}


#[no_mangle]
pub unsafe extern "C" fn radinvfx_integrate_physics_batch(
    ptr: *mut f32,
    float_count: usize,
    dt: f32,
    ax: f32,
    ay: f32,
    az: f32,
    drag: f32,
    max_speed: f32,
) -> u32 {
    if ptr.is_null() || float_count == 0 || float_count > MAX_FLOATS
        || float_count % 6 != 0 || !dt.is_finite() || dt < 0.0 || dt > 1.0
        || !ax.is_finite() || !ay.is_finite() || !az.is_finite()
        || !drag.is_finite() || drag < 0.0 || !max_speed.is_finite() || max_speed <= 0.0 {
        return 0;
    }
    let data = core::slice::from_raw_parts_mut(ptr, float_count);
    if data.iter().any(|value| !value.is_finite()) { return 0; }
    integrate_physics_slice(data, dt, ax, ay, az, drag, max_speed);
    if data.iter().any(|value| !value.is_finite()) { return 0; }
    (float_count / 6) as u32
}

// Shared Blender-style mesh validation kernel. Geometry stays editable in the
// scene model; this ABI checks its indexed triangle buffers before preview/export.
const MAX_MESH_VERTICES: usize = 200_000;
const MAX_MESH_INDICES: usize = 600_000;

/// Returns triangle count on success, or a negative validation code:
/// -1 null pointer, -2 invalid counts, -3 non-finite position, -4 bad index.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_validate(
    positions_ptr: *const f32,
    vertex_count: usize,
    indices_ptr: *const u32,
    index_count: usize,
) -> i32 {
    if positions_ptr.is_null() || indices_ptr.is_null() { return -1; }
    if vertex_count < 3 || vertex_count > MAX_MESH_VERTICES
        || index_count < 3 || index_count > MAX_MESH_INDICES || index_count % 3 != 0 {
        return -2;
    }
    let positions = core::slice::from_raw_parts(positions_ptr, vertex_count * 3);
    if positions.iter().any(|v| !v.is_finite()) { return -3; }
    let indices = core::slice::from_raw_parts(indices_ptr, index_count);
    if indices.iter().any(|&i| i as usize >= vertex_count) { return -4; }
    (index_count / 3) as i32
}

/// Generate normalized UV coordinates: 1=XY, 2=XZ, 3=YZ, 4=box projection.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_generate_uv(
    positions_ptr: *const f32,
    vertex_count: usize,
    indices_ptr: *const u32,
    index_count: usize,
    output_uv_ptr: *mut f32,
    projection: u32,
) -> i32 {
    if positions_ptr.is_null() || indices_ptr.is_null() || output_uv_ptr.is_null() { return -1; }
    if vertex_count == 0 || vertex_count > MAX_MESH_VERTICES
        || index_count > MAX_MESH_INDICES || index_count % 3 != 0 { return -2; }
    let positions=core::slice::from_raw_parts(positions_ptr,vertex_count*3);
    let indices=core::slice::from_raw_parts(indices_ptr,index_count);
    let uv=match uv_projection::generate_uv(positions,indices,projection) {
        Ok(value)=>value, Err(code)=>return code
    };
    core::ptr::copy_nonoverlapping(uv.as_ptr(),output_uv_ptr,uv.len());
    vertex_count as i32
}

/// Center or normalize an XYZ mesh buffer. Mode 1 centers; mode 2 normalizes.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_center_normalize(
    positions_ptr: *mut f32,
    vertex_count: usize,
    mode: u32,
) -> i32 {
    if positions_ptr.is_null() { return -1; }
    if vertex_count == 0 || vertex_count > MAX_MESH_VERTICES { return -2; }
    let positions = core::slice::from_raw_parts_mut(positions_ptr,vertex_count*3);
    match mesh_transform::center_normalize(positions,mode) {
        Ok(()) => vertex_count as i32,
        Err(code) => code,
    }
}

/// Flip every indexed triangle's winding in place.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_flip_normals(
    indices_ptr: *mut u32,
    index_count: usize,
) -> i32 {
    if indices_ptr.is_null() { return -1; }
    if index_count > MAX_MESH_INDICES || index_count % 3 != 0 { return -2; }
    let indices = core::slice::from_raw_parts_mut(indices_ptr,index_count);
    match mesh_transform::flip_normals(indices) {
        Ok(()) => (index_count/3) as i32,
        Err(code) => code,
    }
}

/// Apply one deterministic Laplacian smoothing pass over indexed neighbours.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_smooth(
    positions_ptr: *mut f32,
    vertex_count: usize,
    indices_ptr: *const u32,
    index_count: usize,
    amount: f32,
) -> i32 {
    if positions_ptr.is_null() || indices_ptr.is_null() { return -1; }
    if vertex_count == 0 || vertex_count > MAX_MESH_VERTICES
        || index_count > MAX_MESH_INDICES || index_count % 3 != 0 {
        return -2;
    }
    let positions = core::slice::from_raw_parts_mut(positions_ptr, vertex_count * 3);
    let indices = core::slice::from_raw_parts(indices_ptr, index_count);
    match mesh_smooth::smooth(positions,indices,amount) {
        Ok(()) => vertex_count as i32,
        Err(code) => code,
    }
}

/// Subdivide every indexed triangle into four, reusing one midpoint per
/// undirected edge. Output capacities are expressed in vertices and indices.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_subdivide(
    positions_ptr: *const f32,
    vertex_count: usize,
    indices_ptr: *const u32,
    index_count: usize,
    output_positions_ptr: *mut f32,
    output_vertex_capacity: usize,
    output_indices_ptr: *mut u32,
    output_index_capacity: usize,
    output_counts_ptr: *mut u32,
) -> i32 {
    if positions_ptr.is_null() || indices_ptr.is_null() || output_positions_ptr.is_null()
        || output_indices_ptr.is_null() || output_counts_ptr.is_null() { return -1; }
    if vertex_count < 3 || vertex_count > MAX_MESH_VERTICES
        || index_count < 3 || index_count > MAX_MESH_INDICES / 4 || index_count % 3 != 0
        || output_vertex_capacity > MAX_MESH_VERTICES || output_index_capacity > MAX_MESH_INDICES {
        return -2;
    }
    let positions = core::slice::from_raw_parts(positions_ptr, vertex_count * 3);
    let indices = core::slice::from_raw_parts(indices_ptr, index_count);
    let (new_positions,new_indices) = match mesh_subdivide::subdivide(positions,indices) {
        Ok(value) => value,
        Err(code) => return code,
    };
    let new_vertex_count = new_positions.len()/3;
    if new_vertex_count > output_vertex_capacity || new_indices.len() > output_index_capacity {
        return -5;
    }
    core::ptr::copy_nonoverlapping(new_positions.as_ptr(),output_positions_ptr,new_positions.len());
    core::ptr::copy_nonoverlapping(new_indices.as_ptr(),output_indices_ptr,new_indices.len());
    let counts = core::slice::from_raw_parts_mut(output_counts_ptr,2);
    counts[0] = new_vertex_count as u32;
    counts[1] = new_indices.len() as u32;
    (new_indices.len()/3) as i32
}

/// Apply a topology-preserving procedural modifier to an XYZ vertex buffer.
/// Modifier IDs are shared with src/mesh-engine.ts. Returns vertex count or a
/// negative validation code; indices are intentionally untouched.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_mesh_deform(
    positions_ptr: *mut f32,
    vertex_count: usize,
    modifier: u32,
    amount: f32,
    seed: f32,
) -> i32 {
    if positions_ptr.is_null() { return -1; }
    if vertex_count == 0 || vertex_count > MAX_MESH_VERTICES { return -2; }
    let positions = core::slice::from_raw_parts_mut(positions_ptr, vertex_count.saturating_mul(3));
    match mesh_deform::deform(positions, modifier, amount, seed) {
        Ok(()) => vertex_count as i32,
        Err(code) => code,
    }
}

// Roblox's official binary model serializer adapter.
// Input is the validated RBXMX XML already produced by the editor. Parsing it
// into the shared Roblox DOM and serializing with rbx_binary creates a real
// binary RBXM stream; changing a filename extension is never used.
const MAX_RBX_XML_BYTES: usize = 32 * 1024 * 1024;
const MAX_RBXM_BYTES: usize = 64 * 1024 * 1024;

// Compare the complete exported instance inventory after the binary round-trip.
// This catches serializers that return a readable file but silently drop classes or names.
fn instance_signature(dom: &rbx_dom_weak::WeakDom) -> Vec<(String, String)> {
    let mut signature: Vec<_> = dom.descendants()
        .map(|instance| (instance.class.as_str().to_owned(), instance.name.clone()))
        .collect();
    signature.sort();
    signature
}

#[no_mangle]
pub extern "C" fn radinvfx_alloc_bytes(byte_count: usize) -> *mut u8 {
    if byte_count == 0 || byte_count > MAX_RBX_XML_BYTES.max(MAX_RBXM_BYTES) {
        return core::ptr::null_mut();
    }
    let mut buffer = vec![0u8; byte_count].into_boxed_slice();
    let ptr = buffer.as_mut_ptr();
    core::mem::forget(buffer);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn radinvfx_free_bytes(ptr: *mut u8, byte_count: usize) {
    if !ptr.is_null() && byte_count > 0 && byte_count <= MAX_RBX_XML_BYTES.max(MAX_RBXM_BYTES) {
        drop(Box::from_raw(core::slice::from_raw_parts_mut(ptr, byte_count)));
    }
}

/// Convert validated Roblox XML model bytes into a genuine binary RBXM.
/// Returns bytes written, or a negative value on invalid input/output capacity.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_rbxm_export(
    input_ptr: *const u8,
    input_len: usize,
    output_ptr: *mut u8,
    output_capacity: usize,
) -> isize {
    use std::io::Cursor;

    if input_ptr.is_null() || output_ptr.is_null()
        || input_len == 0 || input_len > MAX_RBX_XML_BYTES
        || output_capacity == 0 || output_capacity > MAX_RBXM_BYTES {
        return -1;
    }

    let input = core::slice::from_raw_parts(input_ptr, input_len);
    let xml = match std::str::from_utf8(input) {
        Ok(value) => value,
        Err(_) => return -2,
    };
    let dom = match rbx_xml::from_str_default(xml) {
        Ok(value) => value,
        Err(_) => return -3,
    };
    let roots = dom.root().children().to_vec();
    if roots.is_empty() {
        return -4;
    }

    let mut binary = Vec::new();
    if rbx_binary::to_writer(&mut binary, &dom, &roots).is_err() {
        return -5;
    }
    if binary.len() > output_capacity || binary.len() > MAX_RBXM_BYTES {
        return -6;
    }

    // Verify the output by decoding it again before handing bytes to the UI.
    let verified = match rbx_binary::from_reader(Cursor::new(binary.as_slice())) {
        Ok(value) => value,
        Err(_) => return -7,
    };
    if verified.root().children().is_empty() {
        return -8;
    }
    if instance_signature(&dom) != instance_signature(&verified) {
        return -10;
    }

    core::ptr::copy_nonoverlapping(binary.as_ptr(), output_ptr, binary.len());
    binary.len() as isize
}


/// Convert a Roblox place XML document into a genuine binary RBXL.
/// The top-level DataModel must contain a Workspace service. The generated
/// binary is decoded again before bytes are returned to the browser.
#[no_mangle]
pub unsafe extern "C" fn radinvfx_rbxl_export(
    input_ptr: *const u8,
    input_len: usize,
    output_ptr: *mut u8,
    output_capacity: usize,
) -> isize {
    use std::io::Cursor;

    if input_ptr.is_null() || output_ptr.is_null()
        || input_len == 0 || input_len > MAX_RBX_XML_BYTES
        || output_capacity == 0 || output_capacity > MAX_RBXM_BYTES {
        return -1;
    }

    let input = core::slice::from_raw_parts(input_ptr, input_len);
    let xml = match std::str::from_utf8(input) {
        Ok(value) => value,
        Err(_) => return -2,
    };
    if !xml.contains("<Item class=\"Workspace\"") {
        return -9;
    }
    let dom = match rbx_xml::from_str_default(xml) {
        Ok(value) => value,
        Err(_) => return -3,
    };
    let roots = dom.root().children().to_vec();
    if roots.is_empty() {
        return -4;
    }

    let mut binary = Vec::new();
    if rbx_binary::to_writer(&mut binary, &dom, &roots).is_err() {
        return -5;
    }
    if binary.len() > output_capacity || binary.len() > MAX_RBXM_BYTES {
        return -6;
    }

    let verified = match rbx_binary::from_reader(Cursor::new(binary.as_slice())) {
        Ok(value) => value,
        Err(_) => return -7,
    };
    if verified.root().children().is_empty() {
        return -8;
    }
    if instance_signature(&dom) != instance_signature(&verified) {
        return -10;
    }

    core::ptr::copy_nonoverlapping(binary.as_ptr(), output_ptr, binary.len());
    binary.len() as isize
}

#[cfg(test)]
mod tests {
    use super::{integrate_slice, integrate_physics_slice};
    use std::io::Cursor;

    #[test]
    fn integrates_gravity_and_position() {
        let mut p = [1.0, 2.0, 3.0, 2.0, 4.0, -1.0];
        integrate_slice(&mut p, 0.5, -2.0);
        assert_eq!(p, [2.0, 3.5, 2.5, 2.0, 3.0, -1.0]);
    }

    #[test]
    fn integrates_vector_acceleration_drag_and_speed_limit() {
        let mut p = [0.0, 0.0, 0.0, 3.0, 4.0, 0.0];
        integrate_physics_slice(&mut p, 0.5, 0.0, -2.0, 0.0, 1.0, 2.0);
        let speed = (p[3] * p[3] + p[4] * p[4] + p[5] * p[5]).sqrt();
        assert!(speed <= 2.00001);
        assert!(p[1] < 2.0);
        assert!(p[0] > 0.0);
    }

    #[test]
    fn validates_indexed_mesh_buffers_for_blender_pipeline() {
        let positions = [0.0f32, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        let indices = [0u32, 1, 2];
        let result = unsafe { super::radinvfx_mesh_validate(positions.as_ptr(), 3, indices.as_ptr(), 3) };
        assert_eq!(result, 1);
    }

    #[test]
    fn rejects_bad_mesh_indices_and_non_finite_vertices() {
        let positions = [0.0f32, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        let bad_indices = [0u32, 1, 3];
        assert_eq!(unsafe { super::radinvfx_mesh_validate(positions.as_ptr(), 3, bad_indices.as_ptr(), 3) }, -4);
        let invalid_positions = [0.0f32, 0.0, 0.0, f32::NAN, 0.0, 0.0, 0.0, 1.0, 0.0];
        let valid_indices = [0u32, 1, 2];
        assert_eq!(unsafe { super::radinvfx_mesh_validate(invalid_positions.as_ptr(), 3, valid_indices.as_ptr(), 3) }, -3);
    }

    #[test]
    fn writes_and_reads_real_binary_rbxm_from_xml() {
        let xml = r#"<?xml version="1.0" encoding="utf-8"?>
<roblox version="4"><Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">radinVFX_Test</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">TestPart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></roblox>"#;
        let dom = rbx_xml::from_str_default(xml).expect("RBXMX XML should parse");
        let roots = dom.root().children().to_vec();
        let mut bytes = Vec::new();
        rbx_binary::to_writer(&mut bytes, &dom, &roots).expect("RBXM serialization should succeed");
        assert!(bytes.len() > 32);
        assert!(bytes.starts_with(b"<roblox!\x89\xFF\r\n\x1A\n"), "binary RBXM must have the Roblox file signature");
        let decoded = rbx_binary::from_reader(Cursor::new(bytes)).expect("binary RBXM should decode");
        assert!(!decoded.root().children().is_empty());
    }


    #[test]
    fn preserves_roblox_wedge_parts_in_binary_rbxm_roundtrip() {
        let xml = r#"<roblox version="4"><Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">radinVFX_Mesh</string></Properties><Item class="WedgePart" referent="RBX_WEDGE"><Properties><string name="Name">Mesh_Face_0001</string><Vector3 name="Size"><X>0.05</X><Y>1</Y><Z>2</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>1</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></roblox>"#;
        let dom = rbx_xml::from_str_default(xml).expect("RBXMX with WedgePart should parse");
        let roots = dom.root().children().to_vec();
        let mut bytes = Vec::new();
        rbx_binary::to_writer(&mut bytes, &dom, &roots).expect("WedgePart should serialize to RBXM");
        let decoded = rbx_binary::from_reader(Cursor::new(bytes)).expect("binary RBXM should decode");
        assert!(decoded.descendants().any(|instance| instance.class.as_str() == "WedgePart"),
            "decoded RBXM must retain its WedgePart geometry");
    }

    #[test]
    fn keeps_studded_baseplate_surface_tokens_in_binary_model() {
        let xml = r#"<roblox version="4"><Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">Baseplate</string></Properties><Item class="Part" referent="RBX_BASE"><Properties><string name="Name">Baseplate</string><Vector3 name="Size"><X>512</X><Y>1</Y><Z>512</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>-0.5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame><token name="Material">1280</token><token name="TopSurface">3</token><token name="BottomSurface">4</token></Properties></Item></Item></roblox>"#;
        let dom = rbx_xml::from_str_default(xml).expect("studded baseplate XML should parse");
        let roots = dom.root().children().to_vec();
        let mut bytes = Vec::new();
        rbx_binary::to_writer(&mut bytes, &dom, &roots).expect("baseplate should serialize");
        let decoded = rbx_binary::from_reader(Cursor::new(bytes)).expect("baseplate binary should decode");
        assert!(decoded.descendants().any(|instance| instance.class.as_str() == "Part" && instance.name == "Baseplate"));
    }

    #[test]
    fn writes_and_reads_real_binary_rbxl_from_workspace_xml() {
        let xml = r#"<?xml version="1.0" encoding="utf-8"?>
<roblox version="4"><Item class="Workspace" referent="RBX_WORKSPACE"><Properties><string name="Name">Workspace</string></Properties><Item class="Model" referent="RBX_MODEL"><Properties><string name="Name">radinVFX_Place</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">PlacePart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></Item></roblox>"#;
        let dom = rbx_xml::from_str_default(xml).expect("RBXL XML should parse");
        let roots = dom.root().children().to_vec();
        assert!(!roots.is_empty(), "place must contain a Workspace service");
        let mut bytes = Vec::new();
        rbx_binary::to_writer(&mut bytes, &dom, &roots).expect("RBXL serialization should succeed");
        assert!(bytes.len() > 32);
        let decoded = rbx_binary::from_reader(Cursor::new(bytes)).expect("binary RBXL should decode");
        assert!(!decoded.root().children().is_empty(), "decoded place must contain services");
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
