// Smooth organic creature generation from one or more signed-distance shapes.
// Inspired by the workflow (not copied implementation) of RuForma's Forge engine.
const MAX_SHAPES = 80;
const MAX_GRID_SAMPLES = 250_000;
const MAX_TRIANGLES = 30_000;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const vec3 = (v, fallback, label) => {
  const out = Array.isArray(v) ? v.map(Number) : [...fallback];
  if (out.length !== 3 || out.some(n => !Number.isFinite(n))) {
    throw new Error(label + ' must contain three finite numbers');
  }
  return out;
};
const safeName = (value, fallback) => {
  const name = String(value || fallback).trim().replace(/[^\p{L}\p{N}_ -]+/gu, '').slice(0, 64);
  return name || fallback;
};
const smoothMin = (a, b, k) => {
  if (!(k > 1e-6)) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smoothMax = (a, b, k) => -smoothMin(-a, -b, k);
const length3 = v => Math.hypot(v[0], v[1], v[2]);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

function ellipsoidDistance(p, center, size) {
  const r = size.map(v => Math.max(1e-4, v * 0.5));
  const q = sub3(p, center).map((v, i) => Math.abs(v) / r[i]);
  const k0 = length3(q);
  const k1 = length3(q.map((v, i) => v / r[i]));
  return k1 > 1e-8 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
}
function roundedBoxDistance(p, center, size, round) {
  const q = sub3(p, center).map((v, i) => Math.abs(v) - size[i] * 0.5 + round);
  const outside = length3(q.map(v => Math.max(v, 0)));
  return outside + Math.min(Math.max(...q), 0) - round;
}
function capsuleDistance(p, a, b, ra, rb) {
  const ab = sub3(b, a), ap = sub3(p, a), denom = Math.max(1e-9, ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2);
  let t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / denom, 0, 1);
  const radial = sub3(ap, mul3(ab, t));
  t = clamp(t + length3(radial) * (rb - ra) / denom, 0, 1);
  return length3(sub3(p, add3(a, mul3(ab, t)))) - (ra + (rb - ra) * t);
}
function normalizeShapes(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_SHAPES) {
    throw new Error('Provide between 1 and ' + MAX_SHAPES + ' creature shapes');
  }
  const shapes = [];
  for (let index = 0; index < input.length; index++) {
    const raw = input[index] || {};
    const form = String(raw.form || 'Ball');
    const how = String(raw.how || 'Add');
    if (!['Ball', 'Limb', 'Box'].includes(form)) throw new Error('Shape ' + index + ' has unsupported form ' + form);
    if (!['Add', 'Cut', 'Keep'].includes(how)) throw new Error('Shape ' + index + ' has unsupported operation ' + how);
    const at = vec3(raw.at, [0, 0, 0], 'Shape ' + index + ' at');
    const size = vec3(raw.size, [1, 1, 1], 'Shape ' + index + ' size');
    if (size.some(v => v <= 0 || v > 100)) throw new Error('Shape ' + index + ' size must be in (0, 100]');
    const to = raw.to == null ? null : vec3(raw.to, [0, 0, 0], 'Shape ' + index + ' to');
    const radius = clamp(finite(raw.radius, Math.min(...size) * 0.25), 0.005, 50);
    const endRadius = clamp(finite(raw.end_radius, radius), 0.005, 50);
    if (form === 'Limb' && !to) throw new Error('Limb shape ' + index + ' needs a "to" endpoint');
    const blend = clamp(finite(raw.blend, 0.18), 0, 5);
    const round = clamp(finite(raw.round, 0.08), 0, Math.min(...size) * 0.5);
    const mirror = raw.mirror === true;
    const copies = mirror && Math.abs(at[0]) > 1e-5 ? [1, -1] : [1];
    for (const side of copies) {
      const mirroredAt = [at[0] * side, at[1], at[2]];
      const mirroredTo = to ? [to[0] * side, to[1], to[2]] : null;
      shapes.push({ form, how, at: mirroredAt, to: mirroredTo, size, radius, endRadius, blend, round });
    }
  }
  if (!shapes.some(s => s.how === 'Add')) throw new Error('At least one shape must use how="Add"');
  return shapes;
}
function shapeBounds(shape) {
  if (shape.form === 'Limb') {
    const r = Math.max(shape.radius, shape.endRadius);
    return {
      min: shape.at.map((v, i) => Math.min(v, shape.to[i]) - r),
      max: shape.at.map((v, i) => Math.max(v, shape.to[i]) + r)
    };
  }
  const r = shape.form === 'Box' ? shape.size.map(v => v * 0.5) : shape.size.map(v => v * 0.5);
  return { min: shape.at.map((v, i) => v - r[i]), max: shape.at.map((v, i) => v + r[i]) };
}
function distance(shape, p) {
  if (shape.form === 'Limb') return capsuleDistance(p, shape.at, shape.to, shape.radius, shape.endRadius);
  if (shape.form === 'Box') return roundedBoxDistance(p, shape.at, shape.size, shape.round);
  return ellipsoidDistance(p, shape.at, shape.size);
}
function fieldAt(shapes, p, defaultBlend) {
  let value = Infinity;
  for (const shape of shapes) {
    const d = distance(shape, p), k = shape.blend ?? defaultBlend;
    if (shape.how === 'Add') value = smoothMin(value, d, k);
    else if (shape.how === 'Cut' && Number.isFinite(value)) value = smoothMax(value, -d, k);
    else if (shape.how === 'Keep' && Number.isFinite(value)) value = smoothMax(value, d, k);
  }
  return value;
}
const TETS = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];
const EDGES = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const CUBE = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];

function buildGeometry(shapes, detail, defaultBlend) {
  const additive = shapes.filter(s => s.how === 'Add');
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const shape of additive) {
    const b = shapeBounds(shape), pad = Math.max(defaultBlend, shape.blend) * 0.35;
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.min[k] - pad); hi[k] = Math.max(hi[k], b.max[k] + pad); }
  }
  const longest = Math.max(...hi.map((v, i) => v - lo[i]));
  if (!(longest > 1e-4 && Number.isFinite(longest))) throw new Error('Creature bounds are empty');
  const step = longest / detail;
  lo = lo.map(v => v - step * 1.5);
  hi = hi.map(v => v + step * 1.5);
  const dims = hi.map((v, i) => Math.ceil((v - lo[i]) / step) + 1);
  const sampleCount = dims[0] * dims[1] * dims[2];
  if (sampleCount > MAX_GRID_SAMPLES) throw new Error('Creature grid is too large; lower detail');
  const values = new Float32Array(sampleCount);
  const indexOf = (x, y, z) => (z * dims[1] + y) * dims[0] + x;
  const pointAt = (x, y, z) => [lo[0] + x * step, lo[1] + y * step, lo[2] + z * step];
  for (let z = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++) {
    values[indexOf(x, y, z)] = fieldAt(shapes, pointAt(x, y, z), defaultBlend);
  }
  const positions = [], indices = [], uvs = [], faceColors = [];
  const center = lo.map((v, i) => (v + hi[i]) * 0.5);
  const spans = hi.map((v, i) => Math.max(1e-6, v - lo[i]));
  const interp = (a, b, va, vb) => {
    const t = clamp(va / (va - vb), 0, 1);
    return add3(a, mul3(sub3(b, a), t));
  };
  const emit = (a, b, c) => {
    const ab = sub3(b, a), ac = sub3(c, a);
    let n = [ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0]];
    const nl = length3(n);
    if (nl < 1e-9) return;
    const centroid = mul3(add3(add3(a, b), c), 1 / 3), eps = step * 0.12;
    const gx = fieldAt(shapes, [centroid[0] + eps, centroid[1], centroid[2]], defaultBlend) - fieldAt(shapes, [centroid[0] - eps, centroid[1], centroid[2]], defaultBlend);
    const gy = fieldAt(shapes, [centroid[0], centroid[1] + eps, centroid[2]], defaultBlend) - fieldAt(shapes, [centroid[0], centroid[1] - eps, centroid[2]], defaultBlend);
    const gz = fieldAt(shapes, [centroid[0], centroid[1], centroid[2] + eps], defaultBlend) - fieldAt(shapes, [centroid[0], centroid[1], centroid[2] - eps], defaultBlend);
    if (n[0]*gx + n[1]*gy + n[2]*gz < 0) [b, c] = [c, b];
    if (indices.length / 3 >= MAX_TRIANGLES) throw new Error('Creature exceeded the 30,000 triangle safety limit; lower detail');
    const base = positions.length / 3;
    for (const p of [a, b, c]) {
      const local = sub3(p, center);
      positions.push(...local);
      uvs.push(clamp((p[0] - lo[0]) / spans[0], 0, 1), clamp((p[2] - lo[2]) / spans[2], 0, 1));
    }
    indices.push(base, base + 1, base + 2);
    faceColors.push(null);
  };
  const cubeOffsets = CUBE.map(([x, y, z]) => [x, y, z]);
  for (let z = 0; z < dims[2] - 1; z++) for (let y = 0; y < dims[1] - 1; y++) for (let x = 0; x < dims[0] - 1; x++) {
    const pts = cubeOffsets.map(([dx, dy, dz]) => pointAt(x + dx, y + dy, z + dz));
    const vals = cubeOffsets.map(([dx, dy, dz]) => values[indexOf(x + dx, y + dy, z + dz)]);
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    if (minV > 0 || maxV < 0) continue;
    for (const tet of TETS) {
      const inside = tet.filter(i => vals[i] < 0), outside = tet.filter(i => vals[i] >= 0);
      if (!inside.length || !outside.length) continue;
      const cross = (i, j) => interp(pts[i], pts[j], vals[i], vals[j]);
      if (inside.length === 1) {
        const a = cross(inside[0], outside[0]), b = cross(inside[0], outside[1]), c = cross(inside[0], outside[2]);
        emit(a, b, c);
      } else if (inside.length === 3) {
        const a = cross(outside[0], inside[0]), b = cross(outside[0], inside[1]), c = cross(outside[0], inside[2]);
        emit(a, b, c);
      } else {
        const a = cross(inside[0], outside[0]), b = cross(inside[0], outside[1]);
        const c = cross(inside[1], outside[0]), d = cross(inside[1], outside[1]);
        emit(a, b, d); emit(a, d, c);
      }
    }
  }
  if (!indices.length) throw new Error('No surface was generated; check shape positions and sizes');
  return { positions, indices, uvs, faceColors: undefined, vertexCount: positions.length / 3, triangleCount: indices.length / 3, bounds: { min: lo.map((v,i)=>v-center[i]), max: hi.map((v,i)=>v-center[i]) }, center };
}

export function buildCreature(scene, input, idFactory = () => globalThis.crypto.randomUUID()) {
  if (!Array.isArray(scene)) throw new Error('Scene storage is unavailable');
  if (scene.length >= 2000) throw new Error('Scene has reached its 2,000 object limit');
  if (!input || typeof input !== 'object') throw new Error('Creature specification is required');
  const shapes = normalizeShapes(input.shapes);
  const detail = Math.round(clamp(finite(input.detail, 22), 12, 40));
  const blend = clamp(finite(input.blend, 0.18), 0, 5);
  const geometry = buildGeometry(shapes, detail, blend);
  const color = /^#[0-9a-f]{6}$/i.test(String(input.color || '')) ? String(input.color).toLowerCase() : '#9b83e8';
  const position = vec3(input.position, [0, 2, 0], 'Creature position');
  const name = safeName(input.name, 'Creature');
  const object = {
    id: idFactory(), name, className: 'MeshPart', position, rotation: [0, 0, 0], size: [1, 1, 1], color, transparency: 0,
    properties: {
      anchored: input.anchored !== false, canCollide: input.canCollide !== false, canTouch: true, canQuery: true,
      proceduralType: 'CreatureSDF', meshDetail: detail, meshModifiers: [], blockified: false,
      customMeshData: geometry, material: input.material || 'standard',
      roughness: clamp(finite(input.roughness, 0.7), 0, 1), metalness: clamp(finite(input.metalness, 0), 0, 1),
      emissiveColor: input.emissiveColor || '#000000', emissiveIntensity: clamp(finite(input.emissiveIntensity, 0), 0, 5),
      creatureShapeCount: shapes.length, creatureGenerator: 'signed-distance-field-marching-tetrahedra'
    }
  };
  scene.push(object);
  return { id: object.id, name, className: object.className, shapeCount: shapes.length, vertexCount: geometry.vertexCount,
    triangleCount: geometry.triangleCount, detail, boundsCenter: geometry.center, object };
}
