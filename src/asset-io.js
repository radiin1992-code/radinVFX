import * as T from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { parseRobloxMesh } from './roblox-mesh-parser.js';

const SUPPORTED = new Set(['obj','gltf','glb','fbx','zip','mesh']);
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
  const sourceWidth = Math.max(1, Number(image.width || image.videoWidth) || 1), sourceHeight = Math.max(1, Number(image.height || image.videoHeight) || 1);
  const scale = Math.min(1, 256 / Math.max(sourceWidth, sourceHeight));
  const w = Math.max(1, Math.round(sourceWidth * scale)), h = Math.max(1, Math.round(sourceHeight * scale));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, w, h);
    return { dataUrl: canvas.toDataURL('image/png') };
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
    if (pixels) properties.textureData = pixels.dataUrl;
  }
  return { color, properties };
}

function importedSkinRig(node, positions, center) {
  const skeleton = node?.isSkinnedMesh ? node.skeleton : null;
  const source = node?.geometry;
  const skinIndex = source?.getAttribute?.('skinIndex');
  const skinWeight = source?.getAttribute?.('skinWeight');
  if (!skeleton?.bones?.length || !skinIndex || !skinWeight || skinIndex.count !== positions.length / 3 || skinWeight.count !== skinIndex.count) return null;
  if (skeleton.bones.length > 256) return { warning: 'The source skeleton has more than 256 bones; skin data was not imported.' };
  node.updateMatrixWorld(true);
  const bones = skeleton.bones;
  const boneIndex = new Map(bones.map((bone, index) => [bone, index]));
  const bindWorld = bones.map((bone, index) => {
    const inverse = skeleton.boneInverses?.[index];
    return inverse?.isMatrix4 ? inverse.clone().invert() : bone.matrixWorld.clone();
  });
  const ids = bones.map((bone, index) => 'skin_' + index + '_' + String(bone.name || 'bone').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40));
  const rigBones = bones.map((bone, index) => {
    let parent = bone.parent;
    while (parent && !boneIndex.has(parent)) parent = parent.parent;
    const parentIndex = parent ? boneIndex.get(parent) : -1;
    const local = parentIndex >= 0 ? bindWorld[parentIndex].clone().invert().multiply(bindWorld[index]) : bindWorld[index].clone();
    const p = new T.Vector3(), q = new T.Quaternion(), scale = new T.Vector3();
    local.decompose(p, q, scale);
    if (parentIndex < 0) p.sub(new T.Vector3(...center));
    return {
      id: ids[index],
      name: String(bone.name || 'Bone ' + index).slice(0, 80),
      parent: parentIndex >= 0 ? ids[parentIndex] : null,
      position: p.toArray(),
      rotation: [q.x, q.y, q.z, q.w]
    };
  });
  const component = (attribute, vertex, lane) => lane === 0 ? attribute.getX(vertex) : lane === 1 ? attribute.getY(vertex) : lane === 2 ? attribute.getZ(vertex) : attribute.getW(vertex);
  const weights = Array.from({ length: skinIndex.count }, (_, vertex) => {
    const row = [];
    for (let lane = 0; lane < Math.min(4, skinIndex.itemSize, skinWeight.itemSize); lane++) {
      const index = Math.trunc(component(skinIndex, vertex, lane));
      const weight = Number(component(skinWeight, vertex, lane));
      if (index >= 0 && index < ids.length && Number.isFinite(weight) && weight > 0) row.push({ boneId: ids[index], weight });
    }
    const total = row.reduce((sum, item) => sum + item.weight, 0);
    return total > 1e-8 ? row.map(item => ({ ...item, weight: item.weight / total })) : [{ boneId: ids[0], weight: 1 }];
  });
  return { rigData: { bones: rigBones, weights, restPositions: positions.slice() }, rigPose: {} };
}

const quatNormalize=q=>{const a=Array.isArray(q)&&q.length===4?q:[0,0,0,1],n=Math.hypot(...a)||1;return a.map(v=>v/n)};
const quatMultiply=(a,b)=>{const[x,y,z,w]=a,[X,Y,Z,W]=b;return quatNormalize([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z])};
const quatInverse=q=>{const a=quatNormalize(q);return[-a[0],-a[1],-a[2],a[3]]};
export function retargetSourceAnimations(objects, clips) {
  const timelineTracks = {}, warnings = [];
  let retargeted = 0, selectedClip = '';
  for (const object of objects || []) {
    const rig = object?.properties?.rigData;
    if (!rig?.bones?.length) continue;
    const byName = new Map(rig.bones.map(bone => [String(bone.name || '').toLowerCase(), bone]));
    let chosen = null;
    for (const clip of Array.isArray(clips) ? clips : []) {
      const mapped = [];
      for (const track of clip?.tracks || []) {
        const match = /(?:^|\.)(?:bones\[([^\]]+)\]|([^.\[\]]+))\.(quaternion|position|scale)$/.exec(String(track.name || ''));
        if (!match || match[3] === 'scale') continue;
        const bone = byName.get(String(match[1] || match[2]).toLowerCase());
        if (!bone || typeof track.createInterpolant !== 'function' || !track.times?.length) continue;
        mapped.push({ bone, channel: match[3], track, sample: track.createInterpolant() });
      }
      if (mapped.length) { chosen = { clip, mapped }; break; }
    }
    if (!chosen) continue;
    const duration = Math.max(0, finite(chosen.clip.duration, Math.max(...chosen.mapped.flatMap(item => Array.from(item.track.times || [])))));
    if (duration > 120) warnings.push(object.name + ': source animation exceeds the 120-second editor clip limit and was truncated.');
    const end = Math.min(120, duration), times = new Set([0, end]);
    for (const item of chosen.mapped) for (const time of Array.from(item.track.times || [])) if (Number.isFinite(time) && time >= 0 && time <= end) times.add(Number(time));
    let samples = [...times].sort((a,b)=>a-b);
    if (samples.length > 3600) {
      const source = samples;
      samples = Array.from({length:3600},(_,i)=>source[Math.round(i*(source.length-1)/3599)]);
      warnings.push(object.name + ': animation keys were reduced to 3,600 samples for mobile timeline safety.');
    }
    const baseValues = new Map();
    for (const item of chosen.mapped) {
      const size = item.track.getValueSize?.() || (item.channel === 'quaternion' ? 4 : 3);
      baseValues.set(item, Array.from(item.sample.evaluate(0)).slice(0,size));
    }
    const keys = samples.map(time => {
      const rigPose = {};
      for (const item of chosen.mapped) {
        const value = Array.from(item.sample.evaluate(time));
        const pose = rigPose[item.bone.id] ||= {};
        if (item.channel === 'quaternion') {
          const rest = quatNormalize(item.bone.rotation), animated = quatNormalize(value.slice(0,4));
          pose.rotation = quatMultiply(quatInverse(rest), animated);
        } else {
          const base = baseValues.get(item);
          pose.translation = value.slice(0,3).map((v,i)=>finite(v)-finite(base[i]));
        }
      }
      return { t: time, rigPose, easing: 'linear' };
    });
    if (keys.length) {
      timelineTracks[object.id] = keys;
      retargeted++;
      selectedClip ||= String(chosen.clip.name || 'Imported animation');
    }
  }
  if (Array.isArray(clips) && clips.length > 1 && retargeted) warnings.push('Only the first compatible source animation clip was imported into the timeline; other clip names remain available in source metadata.');
  return { timelineTracks, retargeted, duration: Math.max(0,...Object.values(timelineTracks).flatMap(keys=>keys.map(key=>key.t))), clipName: selectedClip, warnings };
}

export function sceneToRadinObjects(root, options = {}) {
  if (!root?.traverse || !root?.updateMatrixWorld) throw new Error('The imported file did not produce a 3D scene.');
  root.updateMatrixWorld(true);
  const output = [], warnings = [];
  root.traverse(node => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    const source = node.geometry;
    const geometry = source.clone();
    const mirrored = node.matrixWorld.determinant() < 0;
    geometry.applyMatrix4(node.matrixWorld);
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const positions = Array.from(position.array, finite);
    const indices = index ? Array.from(index.array, Number) : Array.from({ length: position.count }, (_, i) => i);
    if (mirrored) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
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
    const importedRig = importedSkinRig(node, positions, center);
    if (importedRig?.warning) warnings.push((node.name || 'Mesh') + ': ' + importedRig.warning);
    const name = String(node.name || node.parent?.name || 'ImportedMesh').trim().slice(0, 96) || 'ImportedMesh';
    output.push({
      id: globalThis.crypto?.randomUUID?.() || 'import_' + Math.random().toString(36).slice(2),
      name, className: 'MeshPart', position: center.toArray(), rotation: [0, 0, 0], size: [1, 1, 1],
      color: info.color, transparency: Number.isFinite(firstMaterial?.opacity) ? 1 - firstMaterial.opacity : 0,
      properties: { proceduralType: 'ImportedMesh', customMeshData, ...info.properties, ...(importedRig?.rigData ? importedRig : {}), sourceFormat: options.format || '3d', sourceMeshName: node.name || name }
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

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function extractZipModelFiles(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 256 * 1024 * 1024) throw new Error('ZIP archive exceeds the 256 MB mobile import limit.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const min = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let p = bytes.length - 22; p >= min; p--) if (view.getUint32(p, true) === 0x06054b50) { eocd = p; break; }
  if (eocd < 0) throw new Error('ZIP central directory was not found.');
  const count = view.getUint16(eocd + 10, true), centralSize = view.getUint32(eocd + 12, true), centralOffset = view.getUint32(eocd + 16, true);
  if (count > 512 || count === 0xffff || centralOffset === 0xffffffff || centralSize === 0xffffffff) throw new Error('ZIP has too many entries or uses unsupported ZIP64 metadata.');
  if (centralOffset + centralSize > eocd) throw new Error('ZIP central directory range is invalid.');
  const decoder = new TextDecoder(), extracted = [], names = new Set();
  let cursor = centralOffset, total = 0;
  for (let entry = 0; entry < count; entry++) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) throw new Error('ZIP central directory entry is malformed.');
    const flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true), compressedSize = view.getUint32(cursor + 20, true), size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true), localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength)).replace(/\\/g, '/');
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!name || name.endsWith('/')) continue;
    if (name.startsWith('/') || name.split('/').some(part => part === '..' || part === '.') || name.includes('\0')) throw new Error('ZIP contains an unsafe path: ' + name);
    if (names.has(name.toLowerCase())) throw new Error('ZIP contains duplicate file paths: ' + name);
    names.add(name.toLowerCase());
    if (flags & 1) throw new Error('Encrypted ZIP entries are not supported: ' + name);
    if (![0, 8].includes(method)) throw new Error('Unsupported ZIP compression method for ' + name);
    if (size > 128 * 1024 * 1024 || compressedSize > 128 * 1024 * 1024) throw new Error('ZIP entry is too large: ' + name);
    total += size;
    if (total > 256 * 1024 * 1024) throw new Error('Expanded ZIP contents exceed 256 MB.');
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('ZIP local header is invalid: ' + name);
    const localName = view.getUint16(localOffset + 26, true), localExtra = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localName + localExtra, end = start + compressedSize;
    if (end > bytes.length) throw new Error('ZIP entry data is truncated: ' + name);
    const compressed = bytes.subarray(start, end);
    let content;
    if (method === 0) content = compressed.slice();
    else {
      if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot decompress deflated ZIP files. Try a stored ZIP or a self-contained .glb.');
      try {
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        content = new Uint8Array(await new Response(stream).arrayBuffer());
      } catch (error) { throw new Error('Could not decompress ZIP entry ' + name + ': ' + (error?.message || String(error))); }
    }
    if (content.length !== size || crc32(content) !== crc) throw new Error('ZIP entry failed size / CRC verification: ' + name);
    extracted.push(new File([content], name, { type: 'application/octet-stream' }));
  }
  if (!extracted.length) throw new Error('ZIP archive contains no files.');
  return extracted;
}

export async function import3DAssetFiles(fileList) {
  const files = Array.from(fileList || []).filter(file => file && typeof file.name === 'string');
  if (!files.length) throw new Error('Choose a 3D model file first.');
  if (files.length > 64) throw new Error('Choose no more than 64 model and companion files at once.');
  const totalBytes = files.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  if (totalBytes > 200 * 1024 * 1024) throw new Error('The selected import set exceeds the 200 MB mobile safety limit.');
  const primary = files.find(file => SUPPORTED.has(extension(file.name)));
  if (!primary) throw new Error('Supported model formats: .glb, .gltf, .fbx, .obj, Roblox .mesh and ZIP bundles.');
  const ext = extension(primary.name);
  if (ext === 'zip') return import3DAssetFiles(await extractZipModelFiles(primary));
  if (ext === 'mesh') {
    const decoded = await parseRobloxMesh(await primary.arrayBuffer());
    const check = validateImportedGeometry(decoded.positions, decoded.indices);
    if (!check.valid) throw new Error('Roblox mesh geometry is invalid: '+check.errors.join(' '));
    const rigData = decoded.rigData ? { bones: decoded.rigData.bones, weights: decoded.rigData.weights.map(row => { const valid=row.filter(item=>Number.isFinite(item.weight)&&item.weight>0),sum=valid.reduce((n,item)=>n+item.weight,0);return sum>1e-8?valid.map(item=>({...item,weight:item.weight/sum})):(decoded.rigData.bones[0]?[{boneId:decoded.rigData.bones[0].id,weight:1}]:[]) }), restPositions: decoded.positions.slice() } : null;
    const object = { id: globalThis.crypto?.randomUUID?.() || 'roblox_mesh_'+Math.random().toString(36).slice(2), name: primary.name.replace(/\\.mesh$/i,''), className:'MeshPart', position:[0,0,0], rotation:[0,0,0], size:[1,1,1], color:'#ffffff', transparency:0, properties:{proceduralType:'ImportedMesh',customMeshData:{positions:decoded.positions,indices:decoded.indices,blockified:true,...(decoded.uvs?.length?{uvs:decoded.uvs}:{}),...(decoded.faceColors?.length?{faceColors:decoded.faceColors}:{})},sourceFormat:'roblox-mesh',sourceMeshName:primary.name,...(rigData?{rigData}:{})} };
    return {objects:[object],warnings:decoded.warnings||[],stats:{meshes:1,vertices:decoded.positions.length/3,triangles:decoded.indices.length/3},source:primary.name,format:'mesh',meshVersion:decoded.version};
  }
  const urls = new Map(), manager = new T.LoadingManager();
  let assetLoadStarted = false, finishAssetLoads;
  const assetLoadsDone = new Promise(resolve => { finishAssetLoads = resolve; });
  manager.onStart = () => { assetLoadStarted = true; };
  manager.onLoad = () => finishAssetLoads();
  for (const file of files) {
    const relative = String(file.webkitRelativePath || file.name).replace(/\\\\/g, '/').toLowerCase();
    urls.set(relative, URL.createObjectURL(file));
  }
  manager.setURLModifier(url => {
    if (/^(data:|blob:)/i.test(url)) return url;
    const decoded = (() => { try { return decodeURIComponent(String(url).split(/[?#]/)[0]).replace(/\\\\/g, '/').toLowerCase(); } catch { return String(url).toLowerCase(); } })();
    const exact = [...urls].find(([name]) => name === decoded || decoded.endsWith('/' + name));
    if (exact) return exact[1];
    const key = basename(url);
    const byName = [...urls].find(([name]) => basename(name) === key);
    if (byName) return byName[1];
    throw new Error('Missing companion asset: ' + key + '. Select the model with its .bin / texture / .mtl files, or import the complete ZIP bundle.');
  });
  try {
    let root, sourceAnimations = [];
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
      sourceAnimations = Array.isArray(gltf.animations) ? gltf.animations : [];
    } else {
      root = new FBXLoader(manager).parse(await primary.arrayBuffer(), '');
      sourceAnimations = Array.isArray(root?.animations) ? root.animations : [];
    }
    if (assetLoadStarted) await Promise.race([assetLoadsDone, new Promise(resolve => setTimeout(resolve, 15000))]);
    const result = sceneToRadinObjects(root, { format: ext });
    let skinnedMeshes = 0;
    root?.traverse?.(node => { if (node.isSkinnedMesh) skinnedMeshes++; });
    if (sourceAnimations.length || skinnedMeshes) {
      const importedRigs = result.objects.filter(object => object.properties?.rigData).length;
      if (skinnedMeshes > importedRigs) result.warnings.push('This asset contains '+skinnedMeshes+' skinned mesh(es); '+importedRigs+' mesh rig(s) were imported. One or more source skin layouts could not be represented by the editor rig format.');
      if (sourceAnimations.length) {
        const retargeted = retargetSourceAnimations(result.objects, sourceAnimations);
        result.timelineTracks = retargeted.timelineTracks; result.animationDuration = retargeted.duration; result.animationClipName = retargeted.clipName;
        result.warnings.push(...retargeted.warnings);
        result.warnings.push('This asset contains '+sourceAnimations.length+' animation clip(s); '+retargeted.retargeted+' rigged mesh(es) received imported rotation/translation tracks. Scale channels and incompatible bone tracks are not retargeted.');
      }
      result.sourceAnimationInfo = sourceAnimations.map(clip => ({ name: clip.name || 'Animation', duration: Number(clip.duration) || 0, tracks: Array.isArray(clip.tracks) ? clip.tracks.length : 0 }));
    }
    if (files.length === 1 && ext === 'gltf') {
      const text = await primary.text();
      if (/"uri"\s*:\s*"(?!data:)/.test(text)) result.warnings.push('This glTF references external files. Select its .bin and texture files together, or use a self-contained .glb.');
    }
    return { ...result, source: primary.name, format: ext };
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}

function robloxMeshAssetId(value){
 const raw=String(value||'').trim();if(/^\\d{1,20}$/.test(raw)&&!/^0+$/.test(raw))return raw;
 const match=raw.match(/(?:rbxassetid:\\/\\/|[?&]id=)(\\d{1,20})/i);return match&&!/^0+$/.test(match[1])?match[1]:null;
}
export async function resolveRobloxMeshAssets(objects,{endpoint='/api/roblox-mesh',fetchImpl=globalThis.fetch,maxAssets=16,maxAssetBytes=32*1024*1024,maxTotalBytes=64*1024*1024}={}){
 const warnings=[],resolvedObjectNames=[],cache=new Map(),targets=[];
 for(const object of objects||[]){
  const props=object?.properties||{},id=robloxMeshAssetId(props.meshId);
  if(!id||!['MeshPart','SpecialMesh'].includes(object.className))continue;
  if(object.className==='SpecialMesh'&&props.meshType&&props.meshType!=='FileMesh')continue;
  targets.push({object,id});
 }
 const unique=[...new Set(targets.map(item=>item.id))];
 if(unique.length>maxAssets)warnings.push('Only the first '+maxAssets+' unique Roblox mesh assets are resolved per import to protect mobile memory and bandwidth.');
 let totalBytes=0;
 for(const id of unique.slice(0,maxAssets)){
  try{
   const url=new URL(endpoint,globalThis.location?.href||'https://localhost/');url.searchParams.set('id',id);
   const response=await fetchImpl(url.toString(),{method:'GET',cache:'force-cache',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(20000):undefined});
   if(!response.ok)throw Error('Asset resolver returned HTTP '+response.status);
   const declared=Number(response.headers.get('content-length')||0);if(declared>maxAssetBytes)throw Error('Roblox mesh asset exceeds the 32 MB per-asset limit');
   const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>maxAssetBytes)throw Error('Roblox mesh asset exceeds the 32 MB per-asset limit');
   totalBytes+=bytes.length;if(totalBytes>maxTotalBytes)throw Error('Roblox mesh downloads exceed the 64 MB per-import limit');
   cache.set(id,await parseRobloxMesh(bytes));
  }catch(error){cache.set(id,{error:error?.message||String(error)});}
 }
 for(const {object,id} of targets){
  const decoded=cache.get(id);if(!decoded||decoded.error){warnings.push((object.name||object.className)+': MeshId '+id+' could not be resolved: '+(decoded?.error||'download limit reached'));continue}
  try{
   const props=object.properties||{},isSpecial=object.className==='SpecialMesh';
   const factor=isSpecial?(Array.isArray(props.scale)?props.scale:[1,1,1]):[0,1,2].map(i=>{const meshSize=Number(props.meshSize?.[i]),partSize=Number(object.size?.[i]);return Number.isFinite(meshSize)&&Math.abs(meshSize)>1e-8&&Number.isFinite(partSize)?partSize/meshSize:1});
   const positions=decoded.positions.map((value,index)=>finite(value)*finite(factor[index%3],1));
   const rigData=decoded.rigData?{bones:decoded.rigData.bones.map(bone=>({...bone,position:(bone.position||[0,0,0]).map((value,i)=>finite(value)*finite(factor[i],1))})),weights:decoded.rigData.weights.map(row=>{const valid=row.filter(item=>Number.isFinite(item.weight)&&item.weight>0),sum=valid.reduce((n,item)=>n+item.weight,0);return sum>1e-8?valid.map(item=>({...item,weight:item.weight/sum})):(decoded.rigData.bones[0]?[{boneId:decoded.rigData.bones[0].id,weight:1}]:[])}),restPositions:positions.slice()}:null;
   props.customMeshData={positions,indices:decoded.indices,blockified:true,...(decoded.uvs?.length?{uvs:decoded.uvs}:{}),...(decoded.faceColors?.length?{faceColors:decoded.faceColors}:{})};
   props.proceduralType='ImportedMesh';props.sourceMeshName='Roblox MeshId '+id;props.sourceFormat='roblox-mesh';
   if(rigData)props.rigData=rigData;
   if(isSpecial){const offset=Array.isArray(props.offset)?props.offset:[0,0,0];object.position=(object.position||[0,0,0]).map((v,i)=>finite(v)+finite(offset[i]));object.size=[1,1,1]}
   else object.size=[1,1,1];
   resolvedObjectNames.push(String(object.name||object.className));
  }catch(error){warnings.push((object.name||object.className)+': MeshId '+id+' geometry could not be attached: '+(error?.message||String(error)))}
 }
 return{resolved:resolvedObjectNames.length,resolvedObjectNames,warnings,bytes:totalBytes,uniqueAssets:unique.length};
}
