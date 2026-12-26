import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { build as esbuild } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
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
html = html.replace(/<script type="importmap">[\\s\\S]*?<\\/script>/, '');

for (const match of [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\/(styles\/[^"]+)"[^>]*>/g)]) {
  const css = await read(match[1]);
  assert.ok(!/<\/style/i.test(css), match[1] + ' contains an unsafe style terminator');
  html = html.replace(match[0], '<style data-bundled-from="' + match[1] + '">\n' + css + '\n</style>');
}

for (const match of [...html.matchAll(/<script\b[^>]*src="\/(src\/[^"]+)"[^>]*><\/script>/g)]) {
  const sourcePath = match[1];
  let code = sourcePath === 'src/app.js' ? bundledApp : await read(sourcePath);
  if (sourcePath === 'src/app.js') {
    code = code.replace("import('/wasm/radinvfx_core.js')", "import(API_BASE+'/wasm/radinvfx_core.js')");
    code = code.replace("new URL('/wasm/radinvfx_core_bg.wasm',location.href)", "new URL(API_BASE+'/wasm/radinvfx_core_bg.wasm')");
    assert.ok(code.includes("import(API_BASE+'/wasm/radinvfx_core.js')"), 'standalone Rust loader must use the Cloudflare gateway');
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
