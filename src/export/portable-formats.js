import { buildPortableGltf } from './roblox/portable-gltf.js';

function decodeEmbeddedBuffer(gltf) {
  const uri = gltf?.buffers?.[0]?.uri;
  if (typeof uri !== 'string' || !uri.startsWith('data:application/octet-stream;base64,')) throw new Error('Portable glTF does not contain its embedded binary buffer.');
  const encoded = uri.slice(uri.indexOf(',') + 1);
  if (typeof atob === 'function') {
    const raw = atob(encoded), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(encoded, 'base64'));
  throw new Error('No base64 decoder is available.');
}

export function packGlb(gltf) {
  if (gltf?.asset?.version !== '2.0' || !Array.isArray(gltf.buffers) || !gltf.buffers.length) throw new Error('A valid glTF 2.0 document is required.');
  const binary = decodeEmbeddedBuffer(gltf);
  const json = { ...gltf, buffers: [{ byteLength: binary.length }] };
  const encoder = new TextEncoder();
  const jsonRaw = encoder.encode(JSON.stringify(json));
  const jsonLength = (jsonRaw.length + 3) & ~3;
  const binLength = (binary.length + 3) & ~3;
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const out = new Uint8Array(total), view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(jsonRaw, 20);
  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, 0x004e4942, true);
  out.set(binary, binHeader + 8);
  return out;
}

export function buildPortableGlb(objects, options = {}) {
  const result = buildPortableGltf(objects, options);
  return { ...result, bytes: packGlb(result.gltf), format: 'glb' };
}
