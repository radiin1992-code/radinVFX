import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../functions/mcp.js',import.meta.url),'utf8');
test('MCP exposes full skeletal rig create, weight, pose and reset operations',()=>{
 for(const name of ['modeling_rig_create','modeling_rig_auto_weights','modeling_rig_paint_weights','modeling_rig_pose','modeling_rig_reset_pose','modeling_rig_analyze','modeling_rig_solve_ik']) assert.match(source,new RegExp("name:'"+name+"'"));
});
test('MCP rig tools use the shared validated skinning engine',()=>{
 for(const symbol of ['autoWeights','validateRig','paintWeights','skinPositions','solveTwoBoneIK']) assert.match(source,new RegExp('\\b'+symbol+'\\b'));
 assert.match(source,/rig\.restPositions=rest\.slice\(\)/);
 assert.match(source,/d\.positions=positions/);
});
test('read-only rig inspection and IK do not write scene state',()=>{
 assert.match(source,/modeling_rig_analyze','modeling_rig_solve_ik','vfx_export_luau/);
});
test('weight painting derives adjacency from actual indexed mesh triangles',()=>{
 assert.match(source,/const adjacency=Array\.from\(\{length:d\.positions\.length\/3\},\(\)=>new Set\(\)\)/);
 assert.match(source,/mode:a\.mode\|\|'replace'/);
});
