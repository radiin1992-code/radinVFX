#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain 1.85.0
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-engine/Cargo.toml

# Run the complete editor, MCP, OAuth, mesh-engine and play-rig regression suite before publishing.
npm test
RUSTFLAGS="-C link-arg=--export-memory" cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown

node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const wasmPath = 'rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm';
const { instance } = await WebAssembly.instantiate(await fs.readFile(wasmPath), {});
const e = instance.exports;
assert.ok(e.memory instanceof WebAssembly.Memory, 'Rust WASM must export linear memory');
assert.equal(e.radinvfx_version(), 1, 'Rust ABI version mismatch');
const ptr = e.radinvfx_alloc(6);
assert.ok(ptr, 'Rust allocator returned a null pointer');
try {
  const values = new Float32Array(e.memory.buffer, ptr, 6);
  values.set([1, 2, 3, 2, 4, -1]);
  assert.equal(e.radinvfx_integrate_batch(ptr, 6, 0.5, -2), 1);
  const out = new Float32Array(e.memory.buffer, ptr, 6);
  const expected = [2, 3.5, 2.5, 2, 3, -1];
  expected.forEach((value, i) => assert.ok(Math.abs(out[i] - value) < 1e-5, `WASM output mismatch at ${i}`));
} finally {
  e.radinvfx_free(ptr, 6);
}
console.log('Rust WASM ABI smoke test passed.');
NODE

mkdir -p dist/wasm
cat > dist/_headers <<'HEADERS'
/wasm/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Content-Type: application/wasm
HEADERS
npx --yes esbuild@0.25.5 src/editor-core.ts --bundle --format=iife --global-name=RadinCoreBundle --outfile=/tmp/radinvfx-editor-core.js
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
const html=await fs.readFile('index.html','utf8');
const core=(await fs.readFile('/tmp/radinvfx-editor-core.js','utf8'))+'\\nwindow.RadinCore=RadinCoreBundle;';
const start = html.indexOf('<script id="radin-core-runtime">');
const end = start < 0 ? -1 : html.indexOf('</script>', start);
if (start < 0 || end < 0) throw new Error('Missing TypeScript runtime marker');
const bundled = html.slice(0, start) + '<script id="radin-core-runtime">' + core + '</script>' + html.slice(end + 9);
await fs.writeFile('dist/index.html', bundled);
NODE
npx --yes esbuild@0.25.5 src/mesh-engine.ts --bundle --format=iife --global-name=RadinMeshBundle --outfile=/tmp/radinvfx-mesh-engine.js
node --input-type=module <<'NODE'
import fs from 'node:fs/promises';
const html=await fs.readFile('dist/index.html','utf8');
const mesh=(await fs.readFile('/tmp/radinvfx-mesh-engine.js','utf8'))+'\nwindow.RadinMesh=RadinMeshBundle;';
const marker=/<script id="radin-mesh-runtime">[\s\S]*?<\/script>/;
if(!marker.test(html)) throw new Error('Missing procedural mesh runtime marker');
await fs.writeFile('dist/index.html',html.replace(marker,'<script id="radin-mesh-runtime">'+mesh+'</script>'));
NODE
cp rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm dist/wasm/radinvfx_core.wasm
printf 'radinVFX Pages bundle ready (HTML + Rust WASM core).\n'
