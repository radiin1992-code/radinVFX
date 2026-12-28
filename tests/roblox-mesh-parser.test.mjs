import assert from 'node:assert/strict';
import { parseRobloxMesh } from '../src/roblox-mesh-parser.js';

const f32=n=>{const b=new ArrayBuffer(4);new DataView(b).setFloat32(0,n,true);return [...new Uint8Array(b)]};
const u16=n=>[n&255,(n>>8)&255];
const u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
const ascii=s=>[...new TextEncoder().encode(s)];
const v1=ascii('version 1.00\n1\n[2,4,6][0,1,0][0.5,0.25,0] [0,0,0][0,1,0][0,0,0] [2,0,0][0,1,0][1,0,0]');
const textMesh=await parseRobloxMesh(new Uint8Array(v1));
assert.equal(textMesh.version,'1.00');assert.deepEqual(textMesh.positions.slice(0,3),[1,2,3]);assert.deepEqual(textMesh.uvs.slice(0,2),[.5,.25]);assert.deepEqual(textMesh.indices,[0,1,2]);

const v2=[...ascii('version 2.00\n'),...u16(12),36,12,...u32(3),...u32(1)];
for(let i=0;i<3;i++){for(const n of [i,i+1,i+2,0,1,0,.5,.25])v2.push(...f32(n));v2.push(127,127,127,254)}
v2.push(...u32(0),...u32(1),...u32(2));
const binaryMesh=await parseRobloxMesh(new Uint8Array(v2));
assert.deepEqual(binaryMesh.positions.slice(0,3),[0,1,2]);assert.deepEqual(binaryMesh.uvs.slice(0,2),[.5,.75]);assert.deepEqual(binaryMesh.indices,[0,1,2]);

const v4=[...ascii('version 4.00\n'),...u16(24),...u16(0),...u32(3),...u32(1),...u16(0),...u16(1),...u32(5),...u16(0),...u16(0)];
for(let i=0;i<3;i++){for(const n of [i,0,0,0,1,0,0,0])v4.push(...f32(n));v4.push(127,127,127,254,255,255,255,255)}
for(let i=0;i<3;i++)v4.push(0,0,0,0,255,0,0,0);
v4.push(...u32(0),...u32(1),...u32(2));
v4.push(...u32(0),...u16(65535),...u16(65535),...f32(0));
for(const n of [1,0,0,0,1,0,0,0,1,0,0,0])v4.push(...f32(n));
v4.push(...ascii('Root\0'));
const rigged=await parseRobloxMesh(new Uint8Array(v4));
assert.equal(rigged.rigData.bones.length,1);assert.equal(rigged.rigData.bones[0].name,'Root');assert.equal(rigged.rigData.weights.length,3);assert.equal(rigged.rigData.weights[0][0].weight,1);

const core=[...u32(3)];
for(let i=0;i<3;i++){for(const n of [i,0,0,0,1,0,i===1?1:0,i===2?1:0])core.push(...f32(n));core.push(127,127,127,254,255,255,255,255)}
core.push(...u32(1),...u32(0),...u32(1),...u32(2));
const chunk=[...ascii('COREMESH'),...u32(1),...u32(core.length),...core];
const v6=[...ascii('version 6.00\n'),...chunk];
const chunked=await parseRobloxMesh(new Uint8Array(v6));
assert.equal(chunked.version,'6.00');assert.deepEqual(chunked.indices,[0,1,2]);assert.equal(chunked.faceColors.length,1);

await assert.rejects(()=>parseRobloxMesh(new Uint8Array(ascii('version 9.00\n'))),/Unsupported Roblox mesh version/);
await assert.rejects(()=>parseRobloxMesh(new Uint8Array(ascii('version 7.00\n'))),/does not contain a supported COREMESH chunk/);
await assert.rejects(()=>parseRobloxMesh(new Uint8Array(ascii('version 2.00\n'))),/truncated|invalid|declared structure/i);
console.log('Roblox FileMesh parser tests passed.');
