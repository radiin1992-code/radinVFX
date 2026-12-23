// radinVFX WGSL billboard particle shader.
// Six vertices form a camera-facing quad for each particle. This is valid
// WebGPU-style geometry (WGSL has no point_size / point_coord built-ins).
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
  @location(1) uv: vec2<f32>,
};

fn quad_corner(i: u32) -> vec2<f32> {
  switch i {
    case 0u: { return vec2<f32>(-1.0, -1.0); }
    case 1u: { return vec2<f32>( 1.0, -1.0); }
    case 2u: { return vec2<f32>( 1.0,  1.0); }
    case 3u: { return vec2<f32>(-1.0, -1.0); }
    case 4u: { return vec2<f32>( 1.0,  1.0); }
    default: { return vec2<f32>(-1.0,  1.0); }
  }
}

@vertex
fn vs_main(@builtin(vertex_index) vertex_index: u32) -> VertexOut {
  let particle_index = vertex_index / 6u;
  let corner_index = vertex_index % 6u;
  let particle = particles[particle_index];
  let corner = quad_corner(corner_index);
  let clip = camera.view_projection * vec4<f32>(particle.position, 1.0);
  let pixel_offset = corner * particle.size * 2.0 / max(camera.viewport, vec2<f32>(1.0));
  var out: VertexOut;
  out.clip_position = vec4<f32>(clip.xy + pixel_offset * clip.w, clip.z, clip.w);
  out.color = particle.color;
  out.uv = corner * 0.5 + vec2<f32>(0.5);
  return out;
}

@fragment
fn fs_main(input: VertexOut) -> @location(0) vec4<f32> {
  let distance_from_center = distance(input.uv, vec2<f32>(0.5));
  let alpha = 1.0 - smoothstep(0.35, 0.5, distance_from_center);
  return vec4<f32>(input.color.rgb, input.color.a * alpha);
}
