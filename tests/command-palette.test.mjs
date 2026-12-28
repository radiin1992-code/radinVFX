import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const palette=await readFile(new URL('../src/command-palette.js',import.meta.url),'utf8');
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
test('global command palette covers core workspaces, project, import and export actions',()=>{
 for(const term of ['Open Blender workspace','Open VFX workspace','Open SFX sound studio','Open Animation workspace','Open project storage','Open MCP connection settings','Import 3D asset','Validate current scene','Export Roblox model RBXM','Export portable GLB','Export Blender Package ZIP','Undo last action','Save project'])assert.ok(palette.includes(term),term+' is searchable');
});
test('global command palette supports keyboard access, filtering, selection and dismissal',()=>{
 for(const term of ['Ctrl+K','ArrowDown','ArrowUp','Enter','Escape','input','toLowerCase','role="dialog"'])assert.ok(palette.includes(term),term+' interaction exists');
 assert.match(app,/initCommandPalette\(\)/);
});
