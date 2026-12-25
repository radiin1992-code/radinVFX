import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const template = await read('templates/editor-shell.html');
let html = template;

for (const match of [...html.matchAll(/<link\\b[^>]*rel="stylesheet"[^>]*href="\\/(styles\\/[^"]+)"[^>]*>/g)]) {
  const css = await read(match[1]);
  assert.ok(!/<\\/style/i.test(css), match[1] + ' contains an unsafe style terminator');
  html = html.replace(match[0], '<style data-bundled-from="' + match[1] + '">\\n' + css + '\\n</style>');
}

for (const match of [...html.matchAll(/<script\\b[^>]*src="\\/(src\\/[^"]+)"[^>]*><\\/script>/g)]) {
  const sourcePath = match[1];
  let code = await read(sourcePath);
  if (sourcePath === 'src/app.js') {
    code = code.replace("import('/wasm/radinvfx_core.js')", "import(API_BASE+'/wasm/radinvfx_core.js')");
    code = code.replace("new URL('/wasm/radinvfx_core_bg.wasm',location.href)", "new URL(API_BASE+'/wasm/radinvfx_core_bg.wasm')");
    assert.ok(code.includes("import(API_BASE+'/wasm/radinvfx_core.js')"), 'standalone Rust loader must use the Cloudflare gateway');
  }
  assert.ok(!/<\\/script/i.test(code), sourcePath + ' contains an unsafe script terminator');
  const opening = match[0].slice(0, match[0].indexOf('>')).replace(/\\s+src="[^"]+"/, '');
  html = html.replace(match[0], opening + '>\\n' + code + '\\n</script>');
}

assert.ok(!/<link\\b[^>]*href="\\/styles\\//.test(html), 'standalone HTML must not depend on external stylesheet files');
assert.ok(!/<script\\b[^>]*src="\\/src\\//.test(html), 'standalone HTML must not depend on local script files');
assert.ok(html.includes('id="v"') && html.includes('id="lobby"') && html.includes('id="export"'), 'complete editor DOM must be present');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('radinvfx-mcp-gateway.radiin1992.workers.dev'), 'Cloudflare MCP UI must be present');
assert.ok(html.includes("radinvfx_rbxm_export") && html.includes("radinvfx_rbxl_export"), 'real Rust binary export adapter must be present');

const output = new URL('../index.html', import.meta.url);
if (process.argv.includes('--check')) {
  const current = await fs.readFile(output, 'utf8');
  assert.equal(current, html, 'index.html is stale; run npm run build:standalone and commit the generated file');
  console.log('Standalone Android HTML bundle is current.');
} else {
  await fs.writeFile(output, html);
  console.log('Built standalone radinVFX HTML (' + Buffer.byteLength(html) + ' bytes).');
}
