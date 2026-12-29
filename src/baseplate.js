export const DEFAULT_BASEPLATE = Object.freeze({
  name: 'Baseplate',
  className: 'Part',
  position: [0, -0.5, 0],
  rotation: [0, 0, 0],
  size: [512, 1, 512],
  color: '#38864A',
  transparency: 0,
  properties: {
    anchored: true,
    canCollide: true,
    canTouch: true,
    canQuery: true,
    robloxMaterial: 'Grass',
    roughness: 0.92,
    topSurface: 'Studs',
    bottomSurface: 'Inlet',
    radinBaseplate: true
  }
});

export function createBaseplateObject(id = globalThis.crypto?.randomUUID?.() || 'radin-baseplate') {
  return {
    id,
    name: DEFAULT_BASEPLATE.name,
    className: DEFAULT_BASEPLATE.className,
    position: [...DEFAULT_BASEPLATE.position],
    rotation: [...DEFAULT_BASEPLATE.rotation],
    size: [...DEFAULT_BASEPLATE.size],
    color: DEFAULT_BASEPLATE.color,
    transparency: DEFAULT_BASEPLATE.transparency,
    properties: { ...DEFAULT_BASEPLATE.properties }
  };
}

export function isBaseplateObject(object) {
  return object?.className === 'Part' && object?.properties?.radinBaseplate === true;
}

export function groundHeightAt(objects, x, z, fallback = 0) {
  let top = Number.isFinite(fallback) ? fallback : -Infinity;
  for (const object of Array.isArray(objects) ? objects : []) {
    if (!object || object.visible === false || object.className !== 'Part') continue;
    const props = object.properties || {};
    if (props.canCollide === false || Number(object.transparency) >= 1) continue;
    const p = object.position || [0, 0, 0], size = object.size || [1, 1, 1];
    const halfX = Math.abs(Number(size[0]) || 1) * 0.5;
    const halfZ = Math.abs(Number(size[2]) || 1) * 0.5;
    if (x < Number(p[0] || 0) - halfX || x > Number(p[0] || 0) + halfX) continue;
    if (z < Number(p[2] || 0) - halfZ || z > Number(p[2] || 0) + halfZ) continue;
    const candidate = Number(p[1] || 0) + Math.abs(Number(size[1]) || 1) * 0.5 + 0.25;
    if (Number.isFinite(candidate)) top = Math.max(top, candidate);
  }
  return Number.isFinite(top) ? top : 0;
}
