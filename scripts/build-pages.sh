#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain stable
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

rustup target add wasm32-unknown-unknown

# rbx_binary's zstd dependency needs a C compiler for the wasm target.
if ! command -v clang >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update
    apt-get install -y --no-install-recommends clang lld
  else
    echo "clang is required to compile the Roblox binary serializer for WebAssembly." >&2
    exit 1
  fi
fi

CARGO_BUILD_JOBS=1 CARGO_PROFILE_RELEASE_LTO=thin CARGO_PROFILE_RELEASE_CODEGEN_UNITS=4 RUSTFLAGS="-C link-arg=--export-memory" cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown

node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm';
const { instance } = await WebAssembly.instantiate(await fs.readFile(wasmPath), {});
const e = instance.exports;
assert.ok(e.memory instanceof WebAssembly.Memory, 'Rust WASM must export linear memory');
assert.equal(e.radinvfx_version(), 2, 'Rust ABI version mismatch');
assert.equal(typeof e.radinvfx_integrate_physics_batch, 'function', 'Rust physics batch export missing');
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

# Exercise the real RBXM conversion export in the compiled browser WASM.
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm';
const { instance } = await WebAssembly.instantiate(await fs.readFile(wasmPath), {});
const e = instance.exports;
for (const name of ['radinvfx_alloc_bytes','radinvfx_free_bytes','radinvfx_rbxm_export']) assert.equal(typeof e[name], 'function', 'Missing WASM export ' + name);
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
/wasm/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Content-Type: application/wasm
HEADERS
# Compile TypeScript engines as external browser assets; keep HTML as a small document shell.
npx --yes esbuild@0.25.5 src/editor-core.ts --bundle --format=iife --global-name=RadinCoreBundle --outfile=/tmp/radinvfx-editor-core.js
cat /tmp/radinvfx-editor-core.js > dist/src/editor-core.js
printf '\nwindow.RadinCore=RadinCoreBundle;\n' >> dist/src/editor-core.js
npx --yes esbuild@0.25.5 src/mesh-engine.ts --bundle --format=iife --global-name=RadinMeshBundle --outfile=/tmp/radinvfx-mesh-engine.js
cat /tmp/radinvfx-mesh-engine.js > dist/src/mesh-engine.js
printf '\nwindow.RadinMesh=RadinMeshBundle;\n' >> dist/src/mesh-engine.js
cp rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm dist/wasm/radinvfx_core.wasm
printf 'radinVFX Pages bundle ready (HTML + Rust WASM core).\n'
