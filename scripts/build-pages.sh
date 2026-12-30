#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Regenerate the standalone HTML from the latest editor source before packaging Pages.
node scripts/build-standalone.mjs

# The Rust CI job compiles and commits the browser WASM asset using GitHub's
# preinstalled native toolchain. Pages only packages the verified artifact.

node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'public/wasm/radinvfx_core_bg.wasm';
const { pathToFileURL } = await import('node:url');
const { default: init } = await import(pathToFileURL(process.cwd() + '/public/wasm/radinvfx_core.js'));
const e = await init(await fs.readFile(wasmPath));
assert.ok(e.memory instanceof WebAssembly.Memory, 'Rust WASM must export linear memory');
assert.equal(e.radinvfx_version(), 5, 'Rust ABI version mismatch');
assert.equal(typeof e.radinvfx_integrate_physics_batch, 'function', 'Rust physics batch export missing');
assert.equal(typeof e.radinvfx_mesh_analyze, 'function', 'Rust mesh topology analyzer missing');
const ptr = e.radinvfx_alloc(6);
assert.ok(ptr, 'Rust allocator returned a null pointer');
try {
  const values = new Float32Array(e.memory.buffer, ptr, 6);
  values.set([1, 2, 3, 2, 4, -1]);
  assert.equal(e.radinvfx_integrate_batch(ptr, 6, 0.5, -2), 1);
  const out = new Float32Array(e.memory.buffer, ptr, 6);
  const expected = [2, 3.5, 2.5, 2, 3, -1];
  expected.forEach((value, i) => assert.ok(Math.abs(out[i] - value) < 1e-5, `WASM output mismatch at ${i}`));
  values.set([0, 0, 0, 3, 4, 0]);
  assert.equal(e.radinvfx_integrate_physics_batch(ptr, 6, 0.5, 0, -2, 0, 1, 2), 1);
  const physics = new Float32Array(e.memory.buffer, ptr, 6);
  const speed = Math.hypot(physics[3], physics[4], physics[5]);
  assert.ok(speed <= 2.00001 && physics[1] < 2 && physics[0] > 0, 'Rust physics kernel must apply vector acceleration, drag and speed cap');
} finally {
  e.radinvfx_free(ptr, 6);
}
console.log('Rust WASM ABI smoke test passed.');
NODE

node scripts/test-rust-wasm.mjs

# Exercise the real RBXM conversion export in the compiled browser WASM.
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'public/wasm/radinvfx_core_bg.wasm';
const { pathToFileURL } = await import('node:url');
const { default: init } = await import(pathToFileURL(process.cwd() + '/public/wasm/radinvfx_core.js'));
const e = await init(await fs.readFile(wasmPath));
for (const name of ['radinvfx_alloc_bytes','radinvfx_free_bytes','radinvfx_rbxm_export','radinvfx_rbxl_export']) assert.equal(typeof e[name], 'function', 'Missing WASM export ' + name);
const xml = new TextEncoder().encode('<?xml version="1.0"?><roblox version="4"><Item class="Model" referent="RBX_ROOT"><Properties><string name="Name">radinVFX_BinarySmoke</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">BinarySmokePart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></roblox>');
const input = e.radinvfx_alloc_bytes(xml.length);
const outputCapacity = 8 * 1024 * 1024;
const output = e.radinvfx_alloc_bytes(outputCapacity);
assert.ok(input && output, 'RBXM WASM buffers must allocate');
try {
  new Uint8Array(e.memory.buffer, input, xml.length).set(xml);
  const written = e.radinvfx_rbxm_export(input, xml.length, output, outputCapacity);
  assert.ok(written > 32, 'RBXM serializer failed with code ' + written);
  const binary = new Uint8Array(e.memory.buffer, output, written);
  assert.ok(binary.some(byte => byte !== 0), 'RBXM output must contain binary data');
  console.log('RBXM WASM smoke test passed (' + written + ' bytes).');
} finally {
  e.radinvfx_free_bytes(input, xml.length);
  e.radinvfx_free_bytes(output, outputCapacity);
}
NODE


# Exercise the real RBXL place conversion export in the compiled browser WASM.
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'public/wasm/radinvfx_core_bg.wasm';
const { pathToFileURL } = await import('node:url');
const { default: init } = await import(pathToFileURL(process.cwd() + '/public/wasm/radinvfx_core.js'));
const e = await init(await fs.readFile(wasmPath));
const xml = new TextEncoder().encode('<?xml version="1.0"?><roblox version="4"><Item class="Workspace" referent="RBX_WORKSPACE"><Properties><string name="Name">Workspace</string></Properties><Item class="Model" referent="RBX_MODEL"><Properties><string name="Name">radinVFX_PlaceSmoke</string></Properties><Item class="Part" referent="RBX_PART"><Properties><string name="Name">PlaceSmokePart</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>4</Z></Vector3><CoordinateFrame name="CFrame"><X>0</X><Y>5</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></Item></roblox>');
const input = e.radinvfx_alloc_bytes(xml.length);
const outputCapacity = 8 * 1024 * 1024;
const output = e.radinvfx_alloc_bytes(outputCapacity);
assert.ok(input && output, 'RBXL WASM buffers must allocate');
try {
  new Uint8Array(e.memory.buffer, input, xml.length).set(xml);
  const written = e.radinvfx_rbxl_export(input, xml.length, output, outputCapacity);
  assert.ok(written > 32, 'RBXL serializer failed with code ' + written);
  const binary = new Uint8Array(e.memory.buffer, output, written);
  assert.ok(binary.some(byte => byte !== 0), 'RBXL output must contain binary data');
  console.log('RBXL WASM smoke test passed (' + written + ' bytes).');
} finally {
  e.radinvfx_free_bytes(input, xml.length);
  e.radinvfx_free_bytes(output, outputCapacity);
}
NODE

mkdir -p dist/wasm dist/styles dist/src
cp index.html dist/index.html
cp styles/editor.css dist/styles/editor.css
cp styles/mobile-shell.css dist/styles/mobile-shell.css
cp styles/visual-overhaul.css dist/styles/visual-overhaul.css
cp src/app.js dist/src/app.js
cp src/mobile-shell.js dist/src/mobile-shell.js
cp src/lobby.js dist/src/lobby.js
cp src/editor-core.js dist/src/editor-core.js
cp src/mesh-engine.js dist/src/mesh-engine.js
cp src/workspace-layout.js dist/src/workspace-layout.js
cp src/button-icons.js dist/src/button-icons.js
cp src/roblox-username.js dist/src/roblox-username.js
cp src/creative-dock.js dist/src/creative-dock.js
cat > dist/_headers <<'HEADERS'
/wasm/*.wasm
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Content-Type: application/wasm
HEADERS
# Compile the standalone TypeScript engines without a native esbuild binary.
# Node 22.6+ provides stripTypeScriptTypes, which also works on Android/Termux ARM64.
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';

if (typeof stripTypeScriptTypes !== 'function') {
  throw new Error('Node.js 22.6+ is required to build the TypeScript engines without native dependencies.');
}

async function compileEngine(input, output, globalName, exports) {
  let code = stripTypeScriptTypes(await fs.readFile(input, 'utf8'), { mode: 'strip' });
  code = code.replace(/^\s*export\s+(?=(?:const|function|class|let|var)\b)/gm, '');
  if (/^\s*export\s+/m.test(code)) {
    throw new Error('Unexpected TypeScript export syntax in ' + input);
  }
  const source = `(()=>{\n"use strict";\n${code}\nwindow.${globalName}={${exports.join(',')}};\n})();\n`;
  // Parse and execute in an isolated browser-like context before writing the asset.
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: output });
  for (const name of exports) assert.ok(sandbox.window[globalName][name] !== undefined, input + ': missing export ' + name);
  await fs.writeFile(output, source);
}

await compileEngine('src/editor-core.ts', 'dist/src/editor-core.js', 'RadinCore',
  ['SUPPORTED_NODE_TYPES', 'validateGraph', 'orderedGraph', 'clampFinite']);
await compileEngine('src/mesh-engine.ts', 'dist/src/mesh-engine.js', 'RadinMesh',
  ['createMeshData', 'deform', 'blockifyMeshData', 'copyMesh', 'meshStats', 'moveVertex', 'setVertex', 'extrudeFace', 'insetFace', 'mergeVertices', 'dissolveFace', 'triangulate', 'getFaceInfo', 'transformFace', 'setFaceVertices', 'subdivideFace', 'flipFace', 'deleteFace', 'setFaceColor', 'validateMeshData', 'MESH_TYPES', 'MESH_FACE_OPERATIONS', 'MESH_MODIFIERS']);

const core = await fs.readFile('dist/src/editor-core.js', 'utf8');
const mesh = await fs.readFile('dist/src/mesh-engine.js', 'utf8');
const context = { window: {} };
vm.runInNewContext(core, context);
vm.runInNewContext(mesh, context);
assert.equal(context.window.RadinCore.validateGraph([], []).length, 0);
const sample = context.window.RadinMesh.createMeshData('Sphere', 8);
assert.ok(sample.vertexCount > 0 && sample.triangleCount > 0, 'Mesh engine smoke test failed');
assert.equal(context.window.RadinMesh.validateMeshData(sample).valid, true);
for (const name of ['blockifyMeshData','getFaceInfo','transformFace','setFaceVertices','subdivideFace','flipFace','deleteFace','setFaceColor','meshStats']) assert.equal(typeof context.window.RadinMesh[name], 'function', 'Pages mesh engine must expose ' + name);
const triangle = context.window.RadinMesh.getFaceInfo(sample, 0);
const editedTriangle = context.window.RadinMesh.transformFace(sample, 0, {translation:[0,0,.1]});
assert.equal(editedTriangle.triangleCount, sample.triangleCount, 'Pages triangle edit must preserve adjacent topology');
assert.equal(triangle.points.length, 3, 'Pages triangle selection must expose all three corners');
console.log('TypeScript browser engines compiled and smoke-tested (native esbuild not required).');
NODE
cp public/wasm/radinvfx_core.js dist/wasm/radinvfx_core.js
cp public/wasm/radinvfx_core_bg.wasm dist/wasm/radinvfx_core_bg.wasm
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const js = await fs.readFile('dist/wasm/radinvfx_core.js', 'utf8');
const wasm = await fs.readFile('dist/wasm/radinvfx_core_bg.wasm');
assert.ok(js.includes('radinvfx_core_bg.wasm'), 'WASM JavaScript bindings must load the adjacent binary');
assert.ok(wasm.length > 1024 && wasm.subarray(0,4).equals(Buffer.from([0,97,115,109])), 'Published WASM binary must have a valid WebAssembly header');
console.log('Pages WASM assets copied and verified at the exact browser import paths.');
NODE
printf 'radinVFX Pages bundle ready (HTML + Rust WASM core).\n'
