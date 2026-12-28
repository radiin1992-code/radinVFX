import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/roblox-mesh.js';

const originalFetch=globalThis.fetch;
const mesh=new TextEncoder().encode('version 1.00\n1\n[2,4,6][0,1,0][0.5,0.25,0] [0,0,0][0,1,0][0,0,0] [2,0,0][0,1,0][1,0,0]');
try{
 let calls=0;
 globalThis.fetch=async url=>{calls++;assert.equal(String(url),'https://assetdelivery.roblox.com/v1/asset/?id=123456');return new Response(mesh,{status:200,headers:{'content-type':'application/octet-stream'}})};
 const bad=await onRequest({request:new Request('https://gateway.test/api/roblox-mesh?id=https://evil.test')});
 assert.equal(bad.status,400);assert.equal(calls,0,'invalid IDs never become arbitrary fetch URLs');
 const ok=await onRequest({request:new Request('https://gateway.test/api/roblox-mesh?id=123456')});
 assert.equal(ok.status,200);assert.equal(ok.headers.get('x-roblox-asset-id'),'123456');assert.equal(ok.headers.get('access-control-allow-origin'),'*');
 assert.deepEqual(new Uint8Array(await ok.arrayBuffer()),mesh);
 globalThis.fetch=async()=>new Response('not a mesh',{status:200,headers:{'content-type':'application/octet-stream'}});
 const invalid=await onRequest({request:new Request('https://gateway.test/api/roblox-mesh?id=123456')});
 assert.equal(invalid.status,422);
 globalThis.fetch=async()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}});
 const json=await onRequest({request:new Request('https://gateway.test/api/roblox-mesh?id=123456')});
 assert.equal(json.status,422);
}finally{globalThis.fetch=originalFetch}
console.log('Roblox mesh asset proxy tests passed.');
