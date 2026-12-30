#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Regenerate the standalone HTML from the latest editor source before packaging Pages.
node scripts/build-standalone.mjs

# The Rust CI job compiles and commits the browser WASM asset using GitHub's
# preinstalled native toolchain. Pages only packages the verified artifact.

node scripts/test-rust-wasm.mjs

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
assert.ok(js.includes('radinvfx_core_bg.wasm'), 'Generated wasm-bindgen loader must reference its binary');
assert.ok(wasm.length > 1024 && wasm.subarray(0,4).equals(Buffer.from([0,97,115,109])), 'Published Rust WASM binary must have a valid WebAssembly header');
console.log('Pages wasm-bindgen loader and binary copied and verified.');
NODE
printf 'radinVFX Pages bundle ready (HTML + Rust WASM core).\n'
