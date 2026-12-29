import assert from 'node:assert/strict';
import { ENGINE_PROFILES, EXPORT_FORMATS, resolveEngineProfile, validateExportCompatibility } from '../src/export/engine-profiles.js';

assert.deepEqual(Object.keys(ENGINE_PROFILES),['generic','blender','unity','unreal','godot','roblox']);
assert.equal(resolveEngineProfile('unreal').unitScale,100);
assert.equal(resolveEngineProfile('roblox').maxTriangles,20000);
assert.equal(resolveEngineProfile('unknown').id,'generic');
assert.throws(()=>resolveEngineProfile('unity',{unitScale:0}),/unit scale/);
assert.throws(()=>resolveEngineProfile('unity',{axis:'x-up'}),/axis/);
const roblox=validateExportCompatibility('roblox','rbxm',{triangles:22000,animation:true,effects:true,lights:true});
assert.equal(roblox.valid,false);
assert.ok(roblox.issues.some(x=>x.code==='triangle-limit'));
assert.ok(roblox.issues.some(x=>x.code==='feature-loss-animation'));
assert.equal(validateExportCompatibility('blender','glb',{triangles:1000,animation:true,lights:true}).valid,true);
assert.ok(validateExportCompatibility('generic','stl',{materials:true,textures:true}).issues.length>=2);
assert.equal(EXPORT_FORMATS.glb.animation,true);
console.log('Engine export profile tests passed.');
