import assert from 'node:assert/strict';
import { buildRobloxAnimationXml } from '../src/export/roblox-animation.js';
import { importRobloxXml } from '../src/roblox-import.js';
const xml=buildRobloxAnimationXml({name:'Run & Jump',loop:true,tracks:{RightArm:[{t:0,r:[0,0,0],p:[0,0,0]},{t:.5,r:[1,0,0],p:[0,1,0]}],LeftArm:[{t:0,r:[0,0,0],p:[0,0,0]},{t:.5,r:[-1,0,0],p:[0,1,0]}]}});
assert.match(xml,/KeyframeSequence/);
const parsed=importRobloxXml(xml,{filename:'run.rbxmx'}).animation;
assert.equal(parsed.name,'Run & Jump');assert.equal(parsed.duration,.5);assert.equal(parsed.tracks.RightArm.length,2);assert.ok(Math.abs(parsed.tracks.RightArm[1].r[0]-1)<1e-5);
console.log('Roblox KeyframeSequence export/import round-trip tests passed.');
