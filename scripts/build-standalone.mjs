import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { build as esbuild } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (p, encoding = 'utf8') => fs.readFile(new URL(p, root), encoding);
const wasmBytes = await read('public/wasm/radinvfx_core_bg.wasm', null);
assert.ok(wasmBytes.length > 10000, 'Fresh Rust WebAssembly binary must exist before building standalone HTML');
const wasmBase64 = wasmBytes.toString('base64');
const wasmModule = new WebAssembly.Module(wasmBytes);
const wasmExports = new Set(WebAssembly.Module.exports(wasmModule).map(entry => entry.name));
for (const name of ['memory','radinvfx_version','radinvfx_alloc_bytes','radinvfx_free_bytes','radinvfx_rbxm_export','radinvfx_rbxl_export','radinvfx_engine_execute']) {
  assert.ok(wasmExports.has(name), 'Fresh Rust WebAssembly is missing export: ' + name);
}

// Exercise the exact freshly compiled WASM before embedding it. The serializer
// itself parses the output again, so these checks cover real RBXM and RBXL bytes.
const { default: initRustWasm } = await import(new URL('public/wasm/radinvfx_core.js', root));
const rustCore = await initRustWasm({ module_or_path: wasmBytes });
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function engineCall(request) {
  const input = encoder.encode(JSON.stringify(request));
  const inputPtr = rustCore.radinvfx_alloc_bytes(input.length);
  assert.ok(inputPtr, 'WASM engine input allocation must succeed');
  let outputPtr = 0, required = 0;
  try {
    new Uint8Array(rustCore.memory.buffer, inputPtr, input.length).set(input);
    required = rustCore.radinvfx_engine_execute(inputPtr, input.length, 0, 0);
    assert.ok(Number.isInteger(required) && required > 1 && required <= 16 * 1024 * 1024, 'WASM engine response size must be valid');
    outputPtr = rustCore.radinvfx_alloc_bytes(required);
    assert.ok(outputPtr, 'WASM engine output allocation must succeed');
    const written = rustCore.radinvfx_engine_execute(inputPtr, input.length, outputPtr, required);
    assert.equal(written, required, 'WASM engine must write the complete JSON response');
    return JSON.parse(decoder.decode(new Uint8Array(rustCore.memory.buffer, outputPtr, written)));
  } finally {
    if (outputPtr) rustCore.radinvfx_free_bytes(outputPtr, required);
    rustCore.radinvfx_free_bytes(inputPtr, input.length);
  }
}

// Smoke the real polygon engine inside the freshly compiled WebAssembly module.
assert.equal(typeof rustCore.radinvfx_engine_execute, 'function', 'WASM exports must expose the modeling engine API');
const engineCube = engineCall({action:'create_primitive',kind:'cube',detail:16});
assert.equal(engineCube.ok, true, 'WASM engine must create a native cube');
assert.equal(engineCube.report.faces, 6, 'native cube must have six polygon faces');
const engineIcoSphere = engineCall({action:'create_primitive',kind:'ico_sphere',detail:64});
assert.equal(engineIcoSphere.ok, true, 'WASM engine must create a native subdivided icosphere');
assert.equal(engineIcoSphere.report.faces, 5120, 'four-level icosphere must contain 5120 triangular faces');
assert.equal(engineIcoSphere.report.closed, true, 'icosphere must be a closed manifold');
const engineGrid = engineCall({action:'create_primitive',kind:'grid',detail:8});
assert.equal(engineGrid.ok, true, 'WASM engine must create an editable quad grid');
assert.equal(engineGrid.report.faces, 64, '8 by 8 grid must contain 64 quads');

const engineSubdivided = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'subdivide',levels:1}]});
assert.equal(engineSubdivided.ok, true, 'WASM engine must evaluate Catmull-Clark subdivision');
assert.equal(engineSubdivided.report.faces, 24, 'Catmull-Clark cube must produce 24 quad faces');
const engineTriangulated = engineCall({action:'triangulate',mesh:engineCube.mesh});
assert.equal(engineTriangulated.ok,true,'WASM engine must triangulate editable polygons');
assert.equal(engineTriangulated.report.faces,12,'cube triangulation must produce twelve triangles');
const engineQuads = engineCall({action:'tris_to_quads',mesh:engineTriangulated.mesh,angle:1});
assert.equal(engineQuads.ok,true,'WASM engine must reconstruct coplanar quads');
assert.equal(engineQuads.report.faces,6,'triangle-to-quad must restore six cube faces');
const engineConnected = engineCall({action:'connect_vertices',mesh:engineCube.mesh,vertices:[0,2]});
assert.equal(engineConnected.ok,true,'WASM engine must connect selected vertices across a polygon face');
assert.equal(engineConnected.report.faces,7,'connecting a cube-face diagonal must split one quad into two triangles');
const dissolveGrid = engineCall({action:'create_primitive',kind:'grid',detail:2});
const engineDissolved = engineCall({action:'dissolve_flat',mesh:dissolveGrid.mesh,angle:1});
assert.equal(engineDissolved.ok,true,'WASM engine must dissolve coplanar quad grid edges');
assert.equal(engineDissolved.report.faces,1,'dissolve-flat must combine a planar 2x2 quad grid into one n-gon');

const engineUv = engineCall({action:'uv_smart_project',mesh:engineSubdivided.mesh,margin:0.02});
assert.equal(engineUv.ok, true, 'WASM engine must generate smart UV islands');
const engineVertexTransform=engineCall({action:'transform_selected',mesh:engineCube.mesh,vertices:[0],translation:[1,0,0],pivot:[0,0,0],scale:[2,1,1]});
assert.equal(engineVertexTransform.ok,true,'WASM engine must transform selected vertices around a pivot');
assert.ok(Math.abs(engineVertexTransform.mesh.vertices[0][0])<1e-5,'selected vertex transform must apply scale before translation around the pivot');

assert.equal(engineUv.report.closed, true, 'UV projection must preserve closed topology');
const engineBevel = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'bevel',width:0.1}]});
assert.equal(engineBevel.ok, true, 'WASM engine must bevel polygon edges');
assert.equal(engineBevel.report.faces, 14, 'bevelled cube must have face and corner chamfers');
assert.equal(engineBevel.report.closed, true, 'bevel must preserve manifold topology');
const engineLoopCut = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'loop_cut',edge:[0,1],cuts:1,slide:0}]});
assert.equal(engineLoopCut.ok, true, 'WASM engine must perform an edge loop cut');
assert.equal(engineLoopCut.report.faces, 10, 'single cube loop cut must split the four quad ring faces');
assert.equal(engineLoopCut.report.closed, true, 'loop cut must preserve manifold topology');
const radialSource = JSON.parse(JSON.stringify(engineCube.mesh));
for (const vertex of radialSource.vertices) vertex[0] += 2;
const engineRadial = engineCall({action:'apply_modifier_stack',mesh:radialSource,modifiers:[{type:'radial_array',count:4,axis:2,center:[0,0,0]}]});
assert.equal(engineRadial.ok, true, 'WASM engine must evaluate radial array');
assert.equal(engineRadial.report.faces, 24, 'four-copy radial array must create 24 faces');
assert.equal(engineRadial.report.closed, true, 'radial array must preserve each solid copy');
const engineSkin = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'skin',bones:[{id:0,name:'Root',head:[-1,0,0],tail:[1,0,0],radius:2}],poses:[{translation:[1,0,0],rotation:[0,0,0]}]}]});
assert.equal(engineSkin.ok, true, 'WASM engine must compute automatic skin weights and deform the mesh');
assert.ok(Math.abs(engineSkin.mesh.vertices[0][0] - 0.5) < 1e-4, 'skeletal pose must translate the weighted mesh');
const hierarchyWeights={vertices:Array.from({length:engineCube.mesh.vertices.length},()=>[{bone:2,weight:1},{bone:0,weight:0},{bone:0,weight:0},{bone:0,weight:0}])};
const engineHierarchySkin=engineCall({action:'skin_mesh',mesh:engineCube.mesh,bones:[{id:1,name:'Root',head:[0,0,0],tail:[0,1,0],radius:2},{id:2,name:'Child',parent:1,head:[0,1,0],tail:[0,2,0],radius:2}],weights:hierarchyWeights,poses:[{translation:[0,0,0],rotation:[0,0,1.57079632679]},{translation:[0,0,0],rotation:[0,0,0]}]});
assert.equal(engineHierarchySkin.ok,true,'WASM skinning must evaluate hierarchical bone transforms');
assert.ok(Math.abs(engineHierarchySkin.mesh.vertices[0][0]-0.5)<1e-4,'parent rotation must propagate to child-bone vertex influences');

const engineExtrude = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'extrude',distance:0.1}]});
assert.equal(engineExtrude.ok,true,'WASM engine must extrude an entire polygon region');
assert.equal(engineExtrude.report.closed,true,'region extrusion must preserve closed topology');
assert.ok(engineExtrude.report.volume>engineCube.report.volume,'region extrusion must increase solid volume');
const engineWave = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'wave',amplitude:0.2,frequency:2,axis:2,radial:false}]});
assert.equal(engineWave.ok,true,'WASM engine must evaluate directional wave deformation');
const engineBulge = engineCall({action:'apply_modifier_stack',mesh:engineCube.mesh,modifiers:[{type:'bulge',strength:0.2,radius:2}]});
assert.equal(engineBulge.ok,true,'WASM engine must evaluate radial bulge deformation');



const engineCutter = JSON.parse(JSON.stringify(engineCube.mesh));
for (const vertex of engineCutter.vertices) vertex[0] += 0.5;
const engineBoolean = engineCall({action:'boolean',mesh:engineCube.mesh,other_mesh:engineCutter,operation:'union'});
assert.equal(engineBoolean.ok, true, 'WASM engine must evaluate solid Boolean union');
assert.equal(engineBoolean.report.closed, true, 'Boolean union must remain closed');
assert.ok(Math.abs(engineBoolean.report.volume - 1.5) < 0.03, 'Boolean union volume must match overlapping cube fixture');

console.log('Verified embedded Rust polygon engine: cube, Catmull-Clark subdivision, and smart UV projection.');

const serializeFixture = (exportFn, source, label) => {
  const input = new TextEncoder().encode(source);
  const outputCapacity = 1024 * 1024;
  const inputPtr = rustCore.radinvfx_alloc_bytes(input.length);
  const outputPtr = rustCore.radinvfx_alloc_bytes(outputCapacity);
  assert.ok(inputPtr && outputPtr, label + ' WASM allocation must succeed');
  try {
    new Uint8Array(rustCore.memory.buffer, inputPtr, input.length).set(input);
    const written = exportFn(inputPtr, input.length, outputPtr, outputCapacity);
    assert.ok(written > 8, label + ' binary serializer must succeed; code=' + written);
    const signature = new TextDecoder().decode(new Uint8Array(rustCore.memory.buffer, outputPtr, 8));
    assert.equal(signature, '<roblox!', label + ' must return a real Roblox binary signature');
    return written;
  } finally {
    rustCore.radinvfx_free_bytes(inputPtr, input.length);
    rustCore.radinvfx_free_bytes(outputPtr, outputCapacity);
  }
};
const fixtureModel = '<Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">radinVFX_Build_Test</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">TestPart</string><Vector3 name="Size"><X>2</X><Y>2</Y><Z>2</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>1</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item>';
const fixtureRbxm = '<roblox version="4">' + fixtureModel + '</roblox>';
const fixtureRbxl = '<roblox version="4"><Item class="Workspace" referent="RBX_WORKSPACE"><Properties><string name="Name">Workspace</string></Properties>' + fixtureModel + '</Item></roblox>';
const rbxmBytes = serializeFixture(rustCore.radinvfx_rbxm_export, fixtureRbxm, 'RBXM');
const rbxlBytes = serializeFixture(rustCore.radinvfx_rbxl_export, fixtureRbxl, 'RBXL');
console.log('Verified embedded Rust serializer: RBXM ' + rbxmBytes + ' bytes; RBXL ' + rbxlBytes + ' bytes.');

let html = await read('templates/editor-shell.html');

// Bundle Three.js and all editor modules locally. The Android WebView must not
// need jsDelivr (or any other CDN) just to evaluate the first 3D-engine module.
const appBundle = await esbuild({
  entryPoints: [new URL('../src/app.js', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  legalComments: 'none',
  write: false
});
assert.equal(appBundle.errors.length, 0, 'Three.js editor module bundle must compile');
const bundledApp = appBundle.outputFiles[0].text;
assert.ok(bundledApp.length > 100000, 'Three.js editor bundle must include the actual engine');

// The standalone editor has no browser import-map or remote Three.js dependency.

for (const match of [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\/(styles\/[^"]+)"[^>]*>/g)]) {
  const css = await read(match[1]);
  assert.ok(!/<\/style/i.test(css), match[1] + ' contains an unsafe style terminator');
  html = html.replace(match[0], '<style data-bundled-from="' + match[1] + '">\n' + css + '\n</style>');
}

for (const match of [...html.matchAll(/<script\b[^>]*src="\/(src\/[^"]+)"[^>]*><\/script>/g)]) {
  const sourcePath = match[1];
  let code = sourcePath === 'src/app.js' ? bundledApp : await read(sourcePath);
  if (sourcePath === 'src/app.js') {
    assert.ok(code.includes('__RADINVFX_WASM_BASE64__'), 'Rust WebAssembly embedding placeholder must exist');
    code = code.replace('__RADINVFX_WASM_BASE64__', wasmBase64);
    assert.ok(!code.includes('__RADINVFX_WASM_BASE64__'), 'standalone Rust WebAssembly placeholder must be replaced');
    assert.ok(code.includes('RADINVFX_EMBEDDED_WASM_BASE64') && code.includes('radinvfx_rbxm_export') && code.includes('radinvfx_rbxl_export') && code.includes('radinvfx_engine_execute'), 'standalone must bundle the current Rust binary serializer and modeling engine');
    assert.ok(code.includes(wasmBase64), 'standalone app must contain the current compiled Rust WASM bytes');
  }
  assert.ok(!/<\/script/i.test(code), sourcePath + ' contains an unsafe script terminator');
  const opening = match[0].slice(0, match[0].indexOf('>')).replace(/\s+src="[^"]+"/, '');
  html = html.replace(match[0], opening + '>\n' + code + '\n</script>');
}

assert.ok(!/<link\b[^>]*href="\/styles\//.test(html), 'standalone HTML must not depend on external stylesheet files');
assert.ok(!/<script\b[^>]*src="\/src\//.test(html), 'standalone HTML must not depend on local script files');
assert.ok(html.includes('id="v"') && html.includes('id="lobby"') && html.includes('id="export"'), 'complete editor DOM must be present');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('radinvfx-mcp-gateway.radiin1992.workers.dev'), 'Cloudflare MCP UI must be present');
assert.ok(html.includes('radinvfx_rbxm_export') && html.includes('radinvfx_rbxl_export'), 'real Rust binary export adapter must be present');
assert.ok(!html.includes('__RADINVFX_WASM_BASE64__') && html.includes('RADINVFX_EMBEDDED_WASM_BASE64'), 'standalone must embed the exact current Rust WebAssembly binary');

assert.ok(!html.includes('cdn.jsdelivr.net/npm/three') && !html.includes('type="importmap"'), 'standalone HTML must bundle Three.js locally without CDN/import-map startup dependencies');
assert.ok(!bundledApp.includes('from "https://') && !bundledApp.includes("from 'https://"), 'bundled editor must not retain remote static module imports');

const output = new URL('../index.html', import.meta.url);
if (process.argv.includes('--check')) {
  const current = await fs.readFile(output, 'utf8');
  assert.equal(current, html, 'index.html is stale; run npm run build:standalone and commit the generated file');
  console.log('Standalone Android HTML bundle is current.');
} else {
  await fs.writeFile(output, html);
  console.log('Built standalone radinVFX HTML (' + Buffer.byteLength(html) + ' bytes).');
}
