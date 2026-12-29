import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [mcp, app, viewport, python] = await Promise.all([
  readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../functions/api/viewport.js', import.meta.url), 'utf8'),
  readFile(new URL('../python-engine/main.py', import.meta.url), 'utf8')
]);

assert.match(mcp, /name:'viewport_capture'/);
assert.match(mcp, /name:'scene_batch_edit'/);
assert.match(mcp, /atomic:true/);
assert.match(mcp, /type:'image',data:capture\.image_data,mimeType:capture\.mime_type/);
assert.match(mcp, /CREATE TABLE IF NOT EXISTS viewport_captures/);
assert.match(mcp, /CREATE TABLE IF NOT EXISTS viewport_snapshots/);
assert.match(mcp, /rolling live viewport snapshot/);
assert.match(viewport, /CREATE TABLE IF NOT EXISTS viewport_snapshots/);
assert.match(viewport, /body\.snapshot === true/);
assert.match(viewport, /ON CONFLICT\(token_id\) DO UPDATE/);
assert.match(app, /snapshot:true/);
assert.match(app, /lastViewportSnapshotAt/);

assert.match(app, /pollViewportCapture/);
assert.match(app, /api\('\/api\/viewport'\)/);
assert.match(app, /source\.toDataURL\('image\/jpeg',snapshotOnly \? \.58 : \.76\)/);
assert.match(viewport, /const tokenId = await auth\(request, env\)/);
assert.match(viewport, /imageData\.length > 2200000/);
assert.match(mcp, /name:'python_execute_scene_script'/);
assert.match(mcp, /name:'python_analyze_mesh'/);
assert.match(mcp, /name:'python_particle_simulate'/);
assert.match(mcp, /name:'python_particle_bake'/);
assert.match(mcp, /name:'vfx_create_effect'/);
assert.match(mcp, /createCompositeEffect/);
assert.match(mcp, /effect_create/);
assert.match(mcp, /effectRoot:true/);
assert.match(mcp, /composite multi-layer VFX/);
assert.match(app, /autoPreview!==false/);
assert.match(app, /shapeMode:\{value:\(\{Soft:1,Spark:8/);
assert.match(app, /showSaveFilePicker/);
assert.match(app, /SAVE TO FILES/);
assert.match(app, /preserveNativeGeometry\?rawData/);

assert.match(mcp, /type:'image',data:data\.pngBase64,mimeType:'image\/png'/);
assert.match(mcp, /\/v1\/script\/execute/);
assert.match(mcp, /\/v1\/mesh\/analyze/);
assert.match(python, /def execute_scene_script/);
assert.match(app, /Studio Baseplate/);
assert.match(app, /Baseplate Perimeter Trim/);
console.log('Viewport MCP relay, Python tools and physical baseplate integration checks passed.');
