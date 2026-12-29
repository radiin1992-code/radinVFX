import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../functions/mcp.js',import.meta.url),'utf8');
for(const name of ['modeling_add_modifier','modeling_boolean'])assert.ok(source.includes("name:'"+name+"'"),name+' MCP tool must be registered');
for(const modifier of ["'skin'","'bulge'","'wave'","'ripple'","'radialWave'","'noise'","'extrude'","'wireframe'","'screw'","'cast'","'triangulate'","'skinSurface'","'bevel'","'loopCut'","'fillHoles'","'bridgeLoops'"])assert.ok(source.includes(modifier),'MCP modifier allow-list must include '+modifier);
for(const field of ['edge:a.edge','cuts:a.cuts','loop_a:a.loop_a','loop_b:a.loop_b','bones:a.bones','poses:a.poses','sides:a.sides','angle:a.angle','steps:a.steps','height:a.height','scale:a.scale','radius:a.radius','frequency:a.frequency'])assert.ok(source.includes(field),'MCP modifier payload must preserve '+field);
assert.ok(source.includes("type:'boolean',operation:a.operation,other_mesh:otherMesh"),'Boolean tool must persist its cutter mesh');
console.log('MCP modeling tool registration tests passed.');
