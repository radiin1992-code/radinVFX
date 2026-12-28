import * as T from 'three';
import { meshToObj } from './roblox/roblox-mesh-converter.js';
import { createStoredZip } from './roblox/roblox-package.js';

const safeName = value => String(value || 'Mesh').replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'Mesh';
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function decodeDataUrl(value) {
  const match = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/=]+)$/i.exec(String(value || ''));
  if (!match) return null;
  const encoded = match[2];
  if (typeof atob === 'function') {
    const raw = atob(encoded), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return { bytes, extension: match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase() };
  }
  if (typeof Buffer !== 'undefined') return { bytes: new Uint8Array(Buffer.from(encoded, 'base64')), extension: match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase() };
  return null;
}

function bakeTransform(object, mesh) {
  const root = new T.Matrix4().compose(
    new T.Vector3(...(object.position || [0, 0, 0])),
    new T.Quaternion().setFromEuler(new T.Euler(...(object.rotation || [0, 0, 0]), 'XYZ')),
    new T.Vector3(...(object.size || [1, 1, 1]))
  );
  const local = object.className === 'SpecialMesh'
    ? new T.Matrix4().compose(new T.Vector3(...(object.properties?.offset || [0, 0, 0])), new T.Quaternion(), new T.Vector3(...(object.properties?.scale || [1, 1, 1])))
    : new T.Matrix4();
  const matrix = root.multiply(local), positions = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const point = new T.Vector3(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]).applyMatrix4(matrix);
    positions.push(point.x, point.y, point.z);
  }
  const indices = [...mesh.indices];
  if (matrix.determinant() < 0) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  return { ...mesh, positions, indices };
}

export function buildObjPackage(objects, { meshResolver = null } = {}) {
  if (!Array.isArray(objects)) throw new Error('Scene objects must be an array.');
  const objLines = ['# radinVFX combined OBJ export', 'mtllib scene.mtl'];
  const mtlLines = ['# radinVFX material library'];
  const textureEntries = [], manifest = [], usedNames = new Set();
  let vertexOffset = 0, uvOffset = 0, normalOffset = 0, meshCount = 0, triangles = 0;
  for (const object of objects) {
    if (!['Part', 'MeshPart', 'SpecialMesh'].includes(object?.className)) continue;
    const mesh = object.properties?.customMeshData || object.meshData || meshResolver?.(object);
    if (!mesh?.positions || !mesh?.indices) continue;
    const base = safeName(object.name);
    let name = base, suffix = 2;
    while (usedNames.has(name.toLowerCase())) name = base + '_' + suffix++;
    usedNames.add(name.toLowerCase());
    const baked = bakeTransform(object, mesh);
    const source = meshToObj(baked, name).split('\n');
    let localVertices = 0, localUvs = 0, localNormals = 0;
    for (const line of source) {
      if (!line || line.startsWith('#')) continue;
      if (line.startsWith('o ')) { objLines.push('o ' + name, 'usemtl Material_' + meshCount); continue; }
      if (line.startsWith('v ')) { localVertices++; objLines.push(line); continue; }
      if (line.startsWith('vt ')) { localUvs++; objLines.push(line); continue; }
      if (line.startsWith('vn ')) { localNormals++; objLines.push(line); continue; }
      if (line.startsWith('f ')) {
        const tokens = line.slice(2).trim().split(/\s+/).map(token => token.split('/').map((part, index) => part ? String(Number(part) + (index === 0 ? vertexOffset : index === 1 ? uvOffset : normalOffset)) : '').join('/'));
        objLines.push('f ' + tokens.join(' '));
      } else objLines.push(line);
    }
    vertexOffset += localVertices; uvOffset += localUvs; normalOffset += localNormals;
    meshCount++; triangles += mesh.indices.length / 3;
    const color = new T.Color(object.color || '#9b83e8');
    const opacity = 1 - Math.max(0, Math.min(1, finite(object.transparency)));
    const roughness = Math.max(.04, Math.min(1, finite(object.properties?.roughness, .72)));
    const metalness = Math.max(0, Math.min(1, finite(object.properties?.metalness, 0)));
    mtlLines.push('newmtl Material_' + (meshCount - 1), 'Kd ' + color.r.toFixed(5) + ' ' + color.g.toFixed(5) + ' ' + color.b.toFixed(5), 'd ' + opacity.toFixed(5), 'Ns ' + Math.max(0, Math.min(1000, (1 - roughness) * 1000)).toFixed(2), 'Pr ' + roughness.toFixed(5), 'Pm ' + metalness.toFixed(5));
    const texture = decodeDataUrl(object.properties?.textureData);
    if (texture) {
      const filename = 'texture_' + (meshCount - 1) + '.' + texture.extension;
      textureEntries.push({ name: filename, data: texture.bytes });
      mtlLines.push('map_Kd ' + filename);
    }
    mtlLines.push('');
    manifest.push({ name: object.name, className: object.className, position: object.position, rotation: object.rotation, size: object.size, color: object.color, properties: { roughness: object.properties?.roughness, metalness: object.properties?.metalness, transparency: object.transparency } });
  }
  if (!meshCount) throw new Error('There are no locally available mesh objects to export.');
  const entries = [
    { name: 'scene.obj', data: objLines.join('\n') + '\n' },
    { name: 'scene.mtl', data: mtlLines.join('\n') + '\n' },
    ...textureEntries,
    { name: 'radinvfx-manifest.json', data: JSON.stringify({ format: 'radinVFX-obj-package', version: 1, objects: manifest }, null, 2) }
  ];
  return { bytes: createStoredZip(entries), stats: { meshes: meshCount, triangles, textures: textureEntries.length, files: entries.length }, manifest };
}
