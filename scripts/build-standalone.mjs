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
for (const name of ['memory','radinvfx_version','radinvfx_alloc_bytes','radinvfx_free_bytes','radinvfx_rbxm_export','radinvfx_rbxl_export']) {
  assert.ok(wasmExports.has(name), 'Fresh Rust WebAssembly is missing export: ' + name);
}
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
    assert.ok(code.includes('initRustWasm') && code.includes('radinvfx_rbxm_export') && code.includes('radinvfx_rbxl_export'), 'standalone must bundle the current Rust binary serializer');\n    assert.ok(code.includes(wasmBase64), 'standalone app must contain the current compiled Rust WASM bytes');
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
