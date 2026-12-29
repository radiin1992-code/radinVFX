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
export function createRobloxAssetBundle({
  modelBytes, meshes = [], projectName = 'radinVFX', modelExtension = 'rbxm',
  modelXml = '', projectData = null, sounds = []
} = {}) {
  const binary = asBytes(modelBytes);
  if (binary.length < 32 || new TextDecoder().decode(binary.slice(0, 8)) !== '<roblox!') {
    throw new Error('A verified Roblox binary model or place is required');
  }
  const extension = String(modelExtension).toLowerCase().replace(/^\./, '');
  if (!['rbxm', 'rbxl'].includes(extension)) throw new Error('Model extension must be RBXM or RBXL');
  if (!Array.isArray(meshes)) throw new Error('Mesh assets must be an array');
  if (!Array.isArray(sounds)) throw new Error('Audio assets must be an array');
  if (sounds.length > 128) throw new Error('Roblox export package supports at most 128 audio assets');
  if (meshes.length > 256) throw new Error('Roblox asset bundle supports at most 256 custom meshes');
  const clean = value => String(value || 'Mesh').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'Mesh';
  const modelFile = 'model.' + extension;
  const sourceXmlFile = extension === 'rbxl' ? 'source/place.rbxlx' : 'source/model.rbxmx';
  const files = [{ name: modelFile, data: binary }];
  const assets = [];
  if (modelXml) files.push({ name: sourceXmlFile, data: String(modelXml) });
  if (projectData && typeof projectData === 'object') {
    const json = JSON.stringify(projectData);
    if (json.length > 64 * 1024 * 1024) throw new Error('Source project JSON exceeds the 64 MiB package safety limit');
    files.push({ name: 'source/radinVFX-project.json', data: JSON.stringify(projectData, null, 2) });
  }
  const audioAssets = [];
  for (let i = 0; i < sounds.length; i++) {
    const sound = sounds[i] || {}, source = asBytes(sound.data);
    if (source.length < 44 || new TextDecoder().decode(source.slice(0,4)) !== 'RIFF' || new TextDecoder().decode(source.slice(8,12)) !== 'WAVE') throw new Error('Audio asset ' + (i + 1) + ' is not a valid WAV file');
    const path = 'audio/' + String(i + 1).padStart(3, '0') + '-' + clean(sound.name) + '.wav';
    files.push({ name: path, data: source });
    audioAssets.push({ objectId: sound.objectId == null ? null : String(sound.objectId), objectName: String(sound.name || 'Sound'), file: path, duration: Number.isFinite(Number(sound.duration)) ? Number(sound.duration) : null, requiresRobloxAudioUpload: true });
  }
  const used = new Set();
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
      reason: 'Roblox requires a published asset ID for arbitrary MeshPart geometry.'
    });
  }
  const manifest = {
    format: 'radinVFX-roblox-asset-bundle',
    version: 2,
    projectName: String(projectName || 'radinVFX'),
    modelFile,
    modelFormat: extension.toUpperCase(),
    sourceXmlFile: modelXml ? sourceXmlFile : null,
    sourceProjectFile: projectData ? 'source/radinVFX-project.json' : null,
    meshAssets: assets,
    audioAssets,
    workflow: [
      'Open ' + modelFile + ' in Roblox Studio. The file contains the Roblox-native parts and supported effects.',
      'The source/ folder preserves the editable radinVFX project JSON and readable Roblox XML.',
      'For each OBJ in assets/, use Roblox Studio Import 3D to create a MeshPart.',
      'For each WAV in audio/, upload the audio to Roblox and assign its returned asset ID to the matching Sound instance in the model.',
      'Publish each imported mesh and assign its real MeshId to the matching object listed in manifest.json.',
      'Replace the matching fallback geometry with the uploaded MeshPart when you need the original high-detail surface.'
    ],
    limitations: [
      'Arbitrary editor vertex buffers cannot be assigned as a Roblox MeshPart without a Roblox-published asset ID.',
      'The native model uses Parts and WedgeParts as an editable visual fallback for custom meshes.',
      'OBJ files preserve source vertices and UV coordinates where available; source project JSON preserves editor-specific data.',
      'No MeshId or SoundId is fabricated and no asset is uploaded automatically.'
    ]
  };
  files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });
  files.push({ name: 'README.txt', data: [
    'radinVFX Roblox export package',
    '',
    'Open ' + modelFile + ' in Roblox Studio.',
    'The source/ folder contains the editable radinVFX project JSON and readable Roblox XML.',
    'Custom OBJ meshes are included under assets/. Import them with Studio Import 3D, publish them,',
    'and upload WAV files under audio/ to Roblox. Assign the returned MeshId and SoundId values to the matching instances.',
    'then assign the real MeshId values to the matching objects listed in manifest.json.',
    '',
    'The binary Roblox file contains native fallback geometry and supported Roblox instances.',
    'The source project retains the original editable geometry, animation tracks and VFX authoring data.',
    'MeshIds and SoundIds are never fabricated and no assets are uploaded automatically.'
  ].join('\n') + '\n' });
  return { bytes: createStoredZip(files), manifest, fileCount: files.length, meshCount: assets.length };
}
