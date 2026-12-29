const encoder = new TextEncoder();
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function asBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return encoder.encode(String(value ?? ''));
}
function safePath(value) {
  let path = String(value || '').split(String.fromCharCode(92)).join('/');
  while (path.startsWith('/')) path = path.slice(1);
  const rawSegments = path.split('/');
  if (rawSegments.some(segment => segment === '..')) throw new Error('ZIP entry needs a safe relative path');
  const segments = rawSegments.filter(segment => segment && segment !== '.');
  if (!segments.length) throw new Error('ZIP entry needs a safe relative path');
  return segments.join('/');
}
function u16(view, offset, value) { view.setUint16(offset, value, true); }
function u32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

export function createStoredZip(inputFiles) {
  if (!Array.isArray(inputFiles) || !inputFiles.length) throw new Error('At least one ZIP file is required');
  if (inputFiles.length > 1024) throw new Error('ZIP package contains too many files');
  const files = inputFiles.map(file => {
    const name = safePath(file?.name);
    const nameBytes = encoder.encode(name);
    const data = asBytes(file?.data);
    if (nameBytes.length > 65535 || data.length > 0xffffffff) throw new Error('ZIP entry exceeds supported size');
    return { name, nameBytes, data, crc: crc32(data) };
  });
  const localParts = [], centralParts = [];
  let localOffset = 0, centralSize = 0;
  for (const file of files) {
    const local = new Uint8Array(30 + file.nameBytes.length + file.data.length);
    const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800);
    u16(lv, 8, 0); u16(lv, 10, 0); u16(lv, 12, 33);
    u32(lv, 14, file.crc); u32(lv, 18, file.data.length); u32(lv, 22, file.data.length);
    u16(lv, 26, file.nameBytes.length); u16(lv, 28, 0);
    local.set(file.nameBytes, 30); local.set(file.data, 30 + file.nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + file.nameBytes.length);
    const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800);
    u16(cv, 10, 0); u16(cv, 12, 0); u16(cv, 14, 33);
    u32(cv, 16, file.crc); u32(cv, 20, file.data.length); u32(cv, 24, file.data.length);
    u16(cv, 28, file.nameBytes.length); u16(cv, 30, 0); u16(cv, 32, 0);
    u16(cv, 34, 0); u16(cv, 36, 0); u32(cv, 38, 0); u32(cv, 42, localOffset);
    central.set(file.nameBytes, 46); centralParts.push(central);
    localOffset += local.length; centralSize += central.length;
  }
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0);
  u16(ev, 8, files.length); u16(ev, 10, files.length);
  u32(ev, 12, centralSize); u32(ev, 16, localOffset); u16(ev, 20, 0);
  const total = localOffset + centralSize + end.length;
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of localParts) { output.set(part, offset); offset += part.length; }
  for (const part of centralParts) { output.set(part, offset); offset += part.length; }
  output.set(end, offset);
  return output;
}


// Package a real RBXM together with source OBJ files for custom meshes that
// Roblox cannot embed as MeshPart geometry without a published asset ID.
// The RBXM retains its native Part/WedgePart fallback; the companion ZIP
// preserves editable source geometry for Import 3D in Roblox Studio.
export function createRobloxAssetBundle({ modelBytes, meshes = [], projectName = 'radinVFX' } = {}) {
  const binary = asBytes(modelBytes);
  const signature = new TextDecoder().decode(binary.slice(0, 8));
  if (binary.length < 32 || signature !== '<roblox!') throw new Error('A valid binary RBXM model is required');
  if (!Array.isArray(meshes)) throw new Error('Mesh assets must be an array');
  if (meshes.length > 256) throw new Error('Roblox asset bundle supports at most 256 custom meshes');
  const clean = value => String(value || 'Mesh').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'Mesh';
  const used = new Set();
  const files = [{ name: 'model.rbxm', data: binary }];
  const assets = [];
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i] || {};
    const source = asBytes(mesh.data);
    if (!source.length) throw new Error('Mesh asset ' + (i + 1) + ' has no OBJ data');
    const base = String(i + 1).padStart(3, '0') + '-' + clean(mesh.name);
    let filename = base + '.obj', suffix = 2;
    while (used.has(filename.toLowerCase())) filename = base + '-' + suffix++ + '.obj';
    used.add(filename.toLowerCase());
    const path = 'assets/' + filename;
    files.push({ name: path, data: source });
    assets.push({
      objectId: mesh.objectId == null ? null : String(mesh.objectId),
      objectName: String(mesh.name || 'Mesh'),
      file: path,
      triangles: Number.isFinite(Number(mesh.triangles)) ? Number(mesh.triangles) : null,
      transform: mesh.transform && typeof mesh.transform === 'object' ? mesh.transform : null,
      requiresRobloxAssetUpload: true,
      reason: 'RBXM cannot embed arbitrary MeshPart vertex buffers as a valid Roblox MeshId.'
    });
  }
  const manifest = {
    format: 'radinVFX-roblox-asset-bundle',
    version: 1,
    projectName: String(projectName || 'radinVFX'),
    modelFile: 'model.rbxm',
    meshAssets: assets,
    workflow: [
      'Open model.rbxm in Roblox Studio. It contains Roblox-native geometry fallbacks and supported effects.',
      'For each OBJ in assets/, use Roblox Studio Import 3D to create a MeshPart.',
      'Publish each imported mesh and assign its real MeshId to the matching object listed in manifest.json.',
      'Replace the matching fallback geometry with the uploaded MeshPart when you need the original high-detail surface.'
    ],
    limitations: [
      'The RBXM file itself does not contain uploaded Roblox asset IDs.',
      'OBJ files preserve source mesh vertices and UV coordinates where available; texture images are separate dependencies.',
      'No MeshId is fabricated and no asset is uploaded automatically.'
    ]
  };
  files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });
  files.push({ name: 'README.txt', data: [
    'radinVFX Roblox Asset Bundle',
    '',
    'Open model.rbxm in Roblox Studio for the native model and supported effects.',
    'Custom OBJ meshes are included under assets/. Import them with Studio Import 3D, publish them,',
    'then assign the real MeshId values to the matching objects listed in manifest.json.',
    '',
    'This package never invents asset IDs or claims that local OBJ geometry is already a Roblox MeshPart.'
  ].join('\\n') + '\\n' });
  return { bytes: createStoredZip(files), manifest, fileCount: files.length, meshCount: assets.length };
}
