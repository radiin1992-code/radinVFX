import assert from 'node:assert/strict';
import { createStoredZip } from '../src/export/roblox/roblox-package.js';

const zip = createStoredZip([
  { name: 'Dragon.rbxm', data: new Uint8Array([0x3c, 0x72, 0x6f, 0x62, 0x6c, 0x6f, 0x78]) },
  { name: 'assets/body mesh.obj', data: 'o body\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' },
  { name: 'manifest.json', data: JSON.stringify({ assets: 1 }) }
]);
assert.equal(String.fromCharCode(...zip.slice(0, 4)), 'PK\u0003\u0004');
const endOffset = zip.length - 22;
assert.equal(new DataView(zip.buffer, zip.byteOffset + endOffset, 22).getUint32(0, true), 0x06054b50);
assert.equal(new DataView(zip.buffer, zip.byteOffset + endOffset, 22).getUint16(10, true), 3);
assert.throws(() => createStoredZip([]), /At least one/);
assert.throws(() => createStoredZip([{ name: '../escape.obj', data: 'x' }]), /safe relative path/);
console.log('Roblox local asset package tests passed.');
