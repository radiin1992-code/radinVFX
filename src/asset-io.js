import * as T from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const SUPPORTED = new Set(['obj','gltf','glb','fbx']);
const MAX_TRIANGLES = 200000;
const finite = n => Number.isFinite(Number(n)) ? Number(n) : 0;
const extension = name => String(name || '').split('.').pop().toLowerCase();
const basename = value => {
  try { return decodeURIComponent(String(value).split(/[?#]/)[0].split('/').pop() || '').toLowerCase(); }
  catch { return String(value).split('/').pop().toLowerCase(); }
};

export function validateImportedGeometry(positions, indices) {
  const errors = [];
  if (!Array.isArray(positions) || positions.length < 9 || positions.length % 3) errors.push('Mesh needs at least three XYZ vertices.');
  if (!Array.isArray(indices) || indices.length < 3 || indices.length % 3) errors.push('Mesh needs triangle indices.');
  if (!errors.length) {
    const count = positions.length / 3;
    if (positions.some(v => !Number.isFinite(Number(v)))) errors.push('Mesh contains non-finite vertex coordinates.');
    if (indices.some(v => !Number.isInteger(Number(v)) || v < 0 || v >= count)) errors.push('Mesh contains an out-of-range index.');
    if (indices.length / 3 > MAX_TRIANGLES) errors.push('Mesh exceeds the 200,000-triangle mobile import limit.');
  }
  return { valid: errors.length === 0, errors, vertices: Array.isArray(positions) ? positions.length / 3 : 0, triangles: Array.isArray(indices) ? Math.floor(indices.length / 3) : 0 };
}

function texturePixels(texture) {
  const image = texture?.image;
  if (!image || typeof document === 'undefined') return null;
  const w = Math.max(1, Math.min(512, Number(image.width || image.videoWidth) || 1));
  const h = Math.max(1, Math.min(512, Number(image.height || image.videoHeight) || 1));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, w, h);
    return { data: Array.from(ctx.getImageData(0, 0, w, h).data), width: w, height: h, dataUrl: canvas.toDataURL('image/png') };
  } catch { return null; }
}

function materialInfo(material) {
  const m = Array.isArray(material) ? material[0] : material;
  if (!m) return { color: '#9b83e8', properties: {} };
  const color = m.color?.getHexString ? '#' + m.color.getHexString() : '#9b83e8';
  const properties = {
    roughness: Number.isFinite(m.roughness) ? m.roughness : .72,
    metalness: Number.isFinite(m.metalness) ? m.metalness : 0,
    doubleSided: m.side === T.DoubleSide,
    emissiveColor: m.emissive?.getHexString ? '#' + m.emissive.getHexString() : '#000000',
    emissiveIntensity: Number.isFinite(m.emissiveIntensity) ? m.emissiveIntensity : 0
  };
  if (m.map) {
    const pixels = texturePixels(m.map);
    if (pixels) { properties.baseColorTexture = { data: pixels.data, width: pixels.width, height: pixels.height }; properties.textureData = pixels.dataUrl; }
  }
  return { color, properties };
}

export function sceneToRadinObjects(root, options = {}) {
  if (!root?.traverse || !root?.updateMatrixWorld) throw new Error('The imported file did not produce a 3D scene.');
  root.updateMatrixWorld(true);
  const output = [], warnings = [];
  root.traverse(node => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    const source = node.geometry;
    const geometry = source.index ? source.clone() : source.toNonIndexed();
    geometry.applyMatrix4(node.matrixWorld);
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const positions = Array.from(position.array, finite);
    const indices = index ? Array.from(index.array, Number) : Array.from({ length: position.count }, (_, i) => i);
    const check = validateImportedGeometry(positions, indices);
    if (!check.valid) { warnings.push((node.name || 'Mesh') + ': ' + check.errors.join(' ')); return; }
    geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new T.Vector3());
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] -= center.x; positions[i + 1] -= center.y; positions[i + 2] -= center.z;
    }
    const uvAttr = geometry.getAttribute('uv');
    const uvs = uvAttr ? Array.from(uvAttr.array, finite) : undefined;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    const faceColors = [];
    if (mats.length > 1 || geometry.groups.length > 0) {
      const groupForFace = face => geometry.groups.find(g => face * 3 >= g.start && face * 3 < g.start + g.count);
      for (let face = 0; face < indices.length / 3; face++) {
        const group = groupForFace(face);
        const mat = mats[group?.materialIndex || 0] || mats[0];
        faceColors.push(mat?.color?.getHexString ? '#' + mat.color.getHexString() : '#ffffff');
      }
    }
    const firstMaterial = mats[0];
    const info = materialInfo(firstMaterial);
    const customMeshData = { positions, indices, blockified: true, ...(uvs ? { uvs } : {}), ...(faceColors.length ? { faceColors } : {}) };
    const name = String(node.name || node.parent?.name || 'ImportedMesh').trim().slice(0, 96) || 'ImportedMesh';
    output.push({
      id: globalThis.crypto?.randomUUID?.() || 'import_' + Math.random().toString(36).slice(2),
      name, className: 'MeshPart', position: center.toArray(), rotation: [0, 0, 0], size: [1, 1, 1],
      color: info.color, transparency: Number.isFinite(firstMaterial?.opacity) ? 1 - firstMaterial.opacity : 0,
      properties: { proceduralType: 'ImportedMesh', customMeshData, ...info.properties, sourceFormat: options.format || '3d', sourceMeshName: node.name || name }
    });
    if (mats.length > 1 && mats.some(m => m?.map)) warnings.push(name + ': multiple material textures were reduced to per-face colors; only the first material texture was retained.');
  });
  if (!output.length) throw new Error(warnings[0] || 'No supported triangle meshes were found in this file.');
  const totalTriangles = output.reduce((n, o) => n + o.properties.customMeshData.indices.length / 3, 0);
  if (totalTriangles > 500000) throw new Error('The complete scene exceeds the 500,000-triangle mobile import limit.');
  return { objects: output, warnings, stats: { meshes: output.length, vertices: output.reduce((n, o) => n + o.properties.customMeshData.positions.length / 3, 0), triangles: output.reduce((n, o) => n + o.properties.customMeshData.indices.length / 3, 0) } };
}

function parseWith(loader, data, path = '') {
  return new Promise((resolve, reject) => loader.parse(data, path, resolve, error => reject(error instanceof Error ? error : new Error(String(error || '3D parser failed')))));
}

export async function import3DAssetFiles(fileList) {
  const files = Array.from(fileList || []).filter(file => file && typeof file.name === 'string');
  if (!files.length) throw new Error('Choose a 3D model file first.');
  if (files.length > 64) throw new Error('Choose no more than 64 model and companion files at once.');
  const totalBytes = files.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  if (totalBytes > 200 * 1024 * 1024) throw new Error('The selected import set exceeds the 200 MB mobile safety limit.');
  const primary = files.find(file => SUPPORTED.has(extension(file.name)));
  if (!primary) throw new Error('Supported model formats: .glb, .gltf, .obj and .fbx.');
  const ext = extension(primary.name);
  const urls = new Map(), manager = new T.LoadingManager();
  for (const file of files) urls.set(file.name.toLowerCase(), URL.createObjectURL(file));
  manager.setURLModifier(url => {
    const key = basename(url);
    const match = [...urls].find(([name]) => name === key || basename(name) === key);
    return match?.[1] || url;
  });
  try {
    let root;
    if (ext === 'obj') {
      const mtl = files.find(file => extension(file.name) === 'mtl');
      const objLoader = new OBJLoader(manager);
      if (mtl) {
        const materials = new MTLLoader(manager).parse(await mtl.text(), '');
        materials.preload();
        objLoader.setMaterials(materials);
      }
      root = objLoader.parse(await primary.text());
    } else if (ext === 'gltf' || ext === 'glb') {
      const loader = new GLTFLoader(manager);
      const data = ext === 'gltf' ? await primary.text() : await primary.arrayBuffer();
      const gltf = await parseWith(loader, data, '');
      root = gltf.scene || gltf.scenes?.[0];
    } else {
      root = new FBXLoader(manager).parse(await primary.arrayBuffer(), '');
    }
    const result = sceneToRadinObjects(root, { format: ext });
    if (files.length === 1 && ext === 'gltf') {
      const text = await primary.text();
      if (/"uri"\s*:\s*"(?!data:)/.test(text)) result.warnings.push('This glTF references external files. Select its .bin and texture files together, or use a self-contained .glb.');
    }
    return { ...result, source: primary.name, format: ext };
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}
