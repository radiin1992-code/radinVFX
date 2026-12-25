import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const lobbyController = await readFile(new URL('../src/lobby.js', import.meta.url), 'utf8');
const appController = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const quickActions = await readFile(new URL('../src/quick-actions.js', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../mcp/server.js', import.meta.url), 'utf8');
const oauthServer = await readFile(new URL('../mcp/oauth.js', import.meta.url), 'utf8');
const edgeMcp = await readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8');
const cloudflareWorker = await readFile(new URL('../cloudflare/worker.js', import.meta.url), 'utf8');

assert.ok(html.includes('radinVFX') && html.includes('id="lobby"') && html.includes('id="v"'), 'complete editor and lobby DOM are bundled into one HTML file');
assert.ok(html.includes('BUILD THE<br><em>UNSEEN.</em>') && html.includes('class="lobby-art"') && html.includes('id="lobbyResume"'), 'new Nightshift lobby hero, live artwork and resume action are bundled');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('CONFIGURE MCP LINK') && html.includes('class="lobby-metrics"'), 'new lobby preserves MCP access and adds the redesigned feature rail');
assert.ok(html.includes('RADINVFX 0.3 — NIGHTSHIFT UI SYSTEM') && html.includes('--rv-bg:#070b14') && html.includes('.art-core'), 'Nightshift design system is included in the standalone app');
assert.ok(html.includes('.lobby.hidden{display:none!important}'), 'lobby can still close after the redesigned shell styles load');
assert.ok(html.includes('viewport-fit=cover') && html.includes('100dvh') && html.includes('safe-area-inset-bottom'), 'HTML supports Android safe areas and viewport sizing');
assert.ok(appController.includes('controls.touches.ONE=T.TOUCH.ROTATE') && appController.includes('controls.touches.TWO=T.TOUCH.DOLLY_PAN'), 'viewport supports one-finger orbit and two-finger pan/zoom on touch devices');
assert.ok(appController.includes("canvas.style.touchAction='none'"), 'touch gestures stay on the 3D viewport instead of scrolling the page');
assert.ok(appController.includes("let phase=(characterClipTime+step*characterDirection)%(duration*2)") && appController.includes("characterClipTime=duration*2-phase"), 'ping-pong animation reflects overshoot at both timeline boundaries');
assert.ok(appController.includes("let phase=(currentTime+step*timelineDirection)%(duration*2)") && appController.includes("currentTime=duration*2-phase"), 'main timeline ping-pong reflects overshoot at both boundaries');
assert.ok(!/<link\b[^>]*href="\/styles\//.test(html) && !/<script\b[^>]*src="\/src\//.test(html), 'standalone HTML has no local CSS or JS file dependencies');
assert.ok(html.includes('data-bundled-from="styles/mobile-shell.css"') && html.includes('data-bundled-from="styles/visual-overhaul.css"'), 'mobile-first and visual-overhaul styles are inlined');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('id="mcpUrlField"'), 'MCP connection UI is present');
assert.ok(html.includes('src/quick-actions.js')===false && html.includes('rv-quickbar-color') && html.includes('Change selected object color'), 'contextual selected-object actions and color control are bundled into standalone HTML');
assert.ok(quickActions.includes("action('Duplicate','duplicate')") && quickActions.includes("action('Delete','delete','danger')") && quickActions.includes("action('Props','props')"), 'selected-object quick bar exposes duplicate, delete and properties actions');
assert.ok(quickActions.includes("$('#props input[type=\\\"color\\\"]')") && quickActions.includes("input.dispatchEvent(new Event('change',{bubbles:true}))"), 'quick color and rename controls commit through the actual property editor');
assert.ok(quickActions.includes("data-action='objects'")===false && quickActions.includes("action==='create'") && quickActions.includes("action==='props'"), 'mobile navigation routes scene/create/properties actions');
assert.ok(!lobbyController.includes("document.addEventListener('click', async event => {"), 'lobby controller must not intercept MCP copy controls in capture phase');
assert.ok(appController.includes("const details='MCP endpoint: '+endpoint+'\
Project token (paste only on radinVFX OAuth approval page): '+token"), 'MCP copy details keep the project token separate from the endpoint URL');
assert.ok(!lobbyController.includes("searchParams.set('access_token',token)"), 'MCP access tokens must never be embedded in URL query strings');
assert.ok(!lobbyController.includes("localStorage.removeItem('radinvfx-project')") && lobbyController.includes('if(!window.radinNewProjectCancelled) hideLobby()'), 'cancelling New Project from the lobby preserves the autosaved project and keeps the lobby open');
assert.ok(appController.includes('window.radinNewProjectCancelled=true;return'), 'New Project exposes cancellation state to the lobby controller');
assert.ok(html.includes("import(API_BASE+'/wasm/radinvfx_core.js')") && html.includes('radinvfx_rbxm_export'), 'standalone binary exporter loads the Rust serializer through Cloudflare');
assert.ok(appController.includes("'ROBLOX PHYSICS & QUERY'") && ['anchored','canCollide','canTouch','canQuery'].every(key => appController.includes(key)), 'Part and MeshPart physics/query properties are editable');
assert.ok(appController.includes("o.properties?.canCollide!==false") && appController.includes('<bool name="CanCollide">'), 'play collision and binary export respect CanCollide');
assert.ok(appController.includes('<bool name="CanTouch">') && appController.includes('<bool name="CanQuery">'), 'binary export preserves touch and query flags');
assert.ok(mcpServer.includes("'/mcp'") && mcpServer.includes('StreamableHTTPServerTransport'), 'Node MCP server and Streamable HTTP transport remain present');
assert.ok(oauthServer.includes('registerOAuthRoutes'), 'MCP OAuth implementation remains present');
assert.ok(edgeMcp.includes('tools/list') && edgeMcp.includes('tools/call'), 'Cloudflare edge MCP tools remain present');
assert.ok(cloudflareWorker.includes('cloudflare-edge') && cloudflareWorker.includes('proxyToPagesMcp'), 'Cloudflare gateway worker remains present');

assert.ok(appController.includes("const saveCurrent=await fetch(api('/api/scene'),{method:'PUT'") && appController.indexOf('const saveCurrent=await fetch(api(\'/api/scene\')') < appController.indexOf("api(forceNew&&mcpToken?'/api/token/rotate':'/api/token')"), 'rotating an MCP link saves the current scene with the old token before invalidating it');
console.log('radinVFX standalone Android HTML and preserved MCP infrastructure smoke tests passed.');
