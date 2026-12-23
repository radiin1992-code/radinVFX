// radinVFX point-sprite shader reference for GPU-capable render backends.
// Current editor preview uses Three.js WebGL PointsMaterial; this shader is
// the WGSL equivalent for a future WebGPU renderer.
struct Particle {
  position: vec3<f32>,
  size: f32,
  color: vec4<f32>,
};

struct Camera {
  view_projection: mat4x4<f32>,
  viewport: vec2<f32>,
  _padding: vec2<f32>,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;

struct VertexOut {
  @builtin(position) clip_position: vec4<f32>,
  @location(0) color: vec4<f32>,
  @builtin(point_size) point_size: f32,
};

@vertex
fn vs_main(@builtin(vertex_index) vertex_index: u32) -> VertexOut {
  let p = particles[vertex_index];
  var out: VertexOut;
  out.clip_position = camera.view_projection * vec4<f32>(p.position, 1.0);
  out.color = p.color;
  out.point_size = clamp(p.size * camera.viewport.y, 1.0, 96.0);
  return out;
}

@fragment
fn fs_main(@location(0) color: vec4<f32>, @builtin(point_coord) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let d = distance(uv, vec2<f32>(0.5));
  let alpha = 1.0 - smoothstep(0.35, 0.5, d);
  return vec4<f32>(color.rgb, color.a * alpha);
}
