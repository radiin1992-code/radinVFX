import test from 'node:test';
import assert from 'node:assert/strict';
import {findUVIslands,packUVIslands} from '../src/uv-engine.js';
const mesh={positions:[0,0,0,1,0,0,1,1,0,0,1,0,3,0,0,4,0,0,4,1,0,3,1,0],indices:[0,1,2,0,2,3,4,5,6,4,6,7],uvs:[0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1]};
test('UV island detection joins adjacent triangles and separates disconnected shells',()=>{const r=findUVIslands(mesh);assert.equal(r.islandCount,2);assert.deepEqual(r.islands.map(x=>x.triangles.length),[2,2]);});
test('UV packing places islands inside 0..1 without overlap and preserves topology',()=>{const r=packUVIslands(mesh,{padding:.02});assert.equal(r.islandCount,2);assert.equal(r.uvs.length,mesh.uvs.length);assert.equal(r.placements.length,2);for(const v of r.uvs)assert.ok(v>=-1e-8&&v<=1+1e-8);const [a,b]=r.placements;const overlap=!(a.x+a.width<=b.x+1e-8||b.x+b.width<=a.x+1e-8||a.y+a.height<=b.y+1e-8||b.y+b.height<=a.y+1e-8);assert.equal(overlap,false);});
test('UV atlas packing rotates tall islands into a compact deterministic orientation',()=>{
 const tall={positions:[0,0,0,1,0,0,1,1,0,0,1,0,3,0,0,4,0,0,4,1,0,3,1,0],indices:[0,1,2,0,2,3,4,5,6,4,6,7],uvs:[0,0,.2,0,.2,1,0,1,2,0,2.2,0,2.2,1,2,1]};
 const rotated=packUVIslands(tall,{padding:.01});
 assert.equal(rotated.rotatedCount,2);
 assert.ok(rotated.placements.every(p=>p.rotated));
 assert.ok(rotated.uvs.every(v=>v>=-1e-8&&v<=1+1e-8));
 const stable=packUVIslands(tall,{padding:.01});
 assert.deepEqual(rotated.uvs,stable.uvs);
 const fixed=packUVIslands(tall,{padding:.01,rotate:false});
 assert.equal(fixed.rotatedCount,0);
 assert.ok(fixed.placements.every(p=>!p.rotated));
});
test('UV island detector rejects invalid UV and index buffers',()=>{assert.throws(()=>findUVIslands({...mesh,uvs:[0,1]}),/UVs/i);assert.throws(()=>findUVIslands({...mesh,indices:[0,1,99]}),/out-of-range/i);});
