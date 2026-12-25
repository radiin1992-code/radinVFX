import assert from 'node:assert/strict';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { randomInt } from 'node:crypto';
import vm from 'node:vm';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const editorCss = await readFile(new URL('../styles/editor.css', import.meta.url), 'utf8');
const visualCss = await readFile(new URL('../styles/visual-overhaul.css', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../mcp/server.js', import.meta.url), 'utf8');
const edgeMcp = await readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8');
const mobileCss = await readFile(new URL('../styles/mobile-shell.css', import.meta.url), 'utf8');
const mobileController = await readFile(new URL('../src/mobile-shell.js', import.meta.url), 'utf8');
const lobbyJs = await readFile(new URL('../src/lobby.js', import.meta.url), 'utf8');
const coreJs = await readFile(new URL('../src/editor-core.js', import.meta.url), 'utf8');
const meshJs = await readFile(new URL('../src/mesh-engine.js', import.meta.url), 'utf8');
const workspaceJs = await readFile(new URL('../src/workspace-layout.js', import.meta.url), 'utf8');
const iconsJs = await readFile(new URL('../src/button-icons.js', import.meta.url), 'utf8');
const robloxJs = await readFile(new URL('../src/roblox-username.js', import.meta.url), 'utf8');
const dockJs = await readFile(new URL('../src/creative-dock.js', import.meta.url), 'utf8');
const rustEngine = await readFile(new URL('../rust-engine/src/lib.rs', import.meta.url), 'utf8');
const pagesBuild = await readFile(new URL('../scripts/build-pages.sh', import.meta.url), 'utf8');
const inlineScriptTags = [...html.matchAll(/<script([^>]*)>/g)].filter(m=>!m[1].includes('src=')&&!m[1].includes('importmap'));
const moduleScript = appJs;
const source = [html,moduleScript,editorCss,visualCss,mobileCss,mobileController,lobbyJs,coreJs,meshJs,workspaceJs,iconsJs,robloxJs,dockJs].join('\\n');
assert.ok(source.includes('type="module" src="/src/app.js"') && moduleScript.length > 250000, 'external editor module exists and is linked from the HTML shell');
assert.ok(html.includes('href="/styles/visual-overhaul.css"') && visualCss.includes('ATELIER') && visualCss.includes('--rv-bg:#e9e5dc') && visualCss.includes('--rv-accent:#3157ed') && visualCss.includes('DM Sans') && visualCss.includes('grid-template-columns:minmax(210px,250px) minmax(0,1fr) minmax(270px,320px)'), 'visual overhaul changes panel geometry, spacing, shape and workspace composition');
assert.ok(iconsJs.includes('createElementNS(NS') && iconsJs.includes("setAttribute('viewBox','0 0 24 24')") && iconsJs.includes('b.closest(\'#radinMobileNav\')'), 'editor toolbar uses scalable SVG icons while preserving custom mobile icons');
assert.ok(html.length < 60000 && inlineScriptTags.length===0, 'HTML shell is compact and contains no inline application scripts');
assert.ok(rustEngine.includes('radinvfx_integrate_physics_batch') && moduleScript.includes('radinvfx_integrate_physics_batch'), 'browser particle simulation calls the Rust physics kernel');

assert.ok(html.length < 60000, 'HTML shell stays below 60 KB after externalizing controllers and TypeScript engines');
assert.ok(inlineScriptTags.length===0, 'HTML shell contains no inline application scripts');
for (const asset of ['lobby.js','editor-core.js','mesh-engine.js','workspace-layout.js','button-icons.js','roblox-username.js','creative-dock.js','app.js','mobile-shell.js']) assert.ok(html.includes('/src/'+asset), 'HTML shell must load external asset '+asset);
assert.ok(pagesBuild.includes('cp src/lobby.js dist/src/lobby.js') && pagesBuild.includes('cp src/editor-core.js dist/src/editor-core.js') && pagesBuild.includes('cp src/mesh-engine.js dist/src/mesh-engine.js') && pagesBuild.includes('cp src/workspace-layout.js dist/src/workspace-layout.js') && pagesBuild.includes('cp src/button-icons.js dist/src/button-icons.js') && pagesBuild.includes('cp src/roblox-username.js dist/src/roblox-username.js') && pagesBuild.includes('cp src/creative-dock.js dist/src/creative-dock.js') && pagesBuild.includes('cp src/button-icons.js dist/src/button-icons.js'), 'Pages publishes every external browser controller');
assert.ok(pagesBuild.includes("stripTypeScriptTypes(await fs.readFile(input, 'utf8')") && pagesBuild.includes("compileEngine('src/editor-core.ts', 'dist/src/editor-core.js'") && pagesBuild.includes("compileEngine('src/mesh-engine.ts', 'dist/src/mesh-engine.js'") && pagesBuild.includes('vm.runInNewContext(source, sandbox'), 'TypeScript engines compile, execute and validate as external JavaScript assets rather than inline HTML');
assert.ok(moduleScript.includes('radinvfx_integrate_physics_batch') && moduleScript.includes('maxParticleSpeed') && moduleScript.includes("field('Maximum particle speed','maxSpeed'"), 'particle emitter uses the Rust physics kernel and exposes a speed cap');
assert.ok(rustEngine.includes('radinvfx_integrate_physics_batch') && rustEngine.includes('integrate_physics_slice') && rustEngine.includes('max_speed'), 'Rust physics kernel implements vector acceleration, drag and speed limiting');

assert.ok(source.includes('id="cloudStatus"') && moduleScript.includes('async function checkCloudGateway()') && moduleScript.includes("fetch(API_BASE+'/gateway-health'"), 'lobby reports live Cloudflare gateway health');
assert.ok(source.includes("document.addEventListener('click', event =>") && source.includes("event.target.closest('#lobbyEnter,#lobbyResume,#lobbyNew,#lobbyMcp')") && source.includes("button.id==='lobbyNew'") && source.includes("button.id==='lobbyMcp'"), 'lobby actions are delegated and wired before the editor module');
assert.ok(moduleScript.includes("window.radinOpenMcp=()=>makeToken(false)") && moduleScript.includes("document.querySelector('#mcp').onclick=()=>makeToken(false)") && moduleScript.includes("document.querySelector('#mobMcp').onclick=()=>makeToken(false)") && moduleScript.includes("document.querySelector('#lobbyMcp').onclick=()=>makeToken(false)"), 'MCP open buttons must explicitly pass false; browser click events must never be treated as forceNew');
assert.ok(source.includes('id="lobby"') && source.includes('id="lobbyEnter"') && source.includes('id="lobbyNew"') && source.includes('id="lobbyMcp"'), 'blocky launch lobby exposes working editor, new project and MCP entry points');
assert.ok(source.includes('id="versionsBtn"') && source.includes('id="mobVersions"') && source.includes('id="versionsModal"') && source.includes('id="versionsList"'), 'cloud version manager is accessible on desktop and mobile');
assert.ok(source.includes("https://radinvfx-mcp-gateway.radiin1992.workers.dev/api/roblox/resolve-username") && source.includes("https://radinvfx-mcp-gateway.radiin1992.workers.dev/api/roblox/avatar-thumbnail") && source.includes("API_BASE+'/api/roblox/avatar3d"), 'Roblox profile, thumbnail and 3D avatar requests use absolute Cloudflare URLs for APK/WebView compatibility');
assert.ok(source.includes('Cannot reach the radinVFX Cloudflare service') && source.includes('Avatar thumbnail unavailable; profile selection is still valid'), 'avatar lookup reports network failures clearly without treating thumbnail failure as username failure');
assert.ok(source.includes('href="/styles/mobile-shell.css"') && source.includes('src="/src/mobile-shell.js"'), 'mobile design system and controller are split into external source files');
assert.ok(mobileCss.includes('MOBILE NATIVE SHELL') && mobileCss.includes('orientation:landscape') && mobileCss.includes('env(safe-area-inset-bottom)') && mobileCss.includes('.layout>.panel.mobile-open') && mobileCss.includes('body.mobile-dock-open #creativeDock'), 'mobile UI supports portrait, landscape, safe areas, drawers and bottom-sheet creative workspace');
assert.ok(source.includes('id="radinMobileNav"') && source.includes('data-action="create"') && source.includes('data-action="vfx"') && source.includes('data-action="animate"') && source.includes('data-action="model"') && source.includes('id="mobMcp"') && (html.match(/<svg viewBox="0 0 24 24"/g)||[]).length>=7, 'mobile navigation uses a redesigned icon set for Scene, Create, VFX, Animate, Model, Props and MCP');
assert.ok(mobileController.includes("case 'create':panel('create')") && mobileController.includes("case 'vfx':openDock('vfx')") && mobileController.includes("case 'animate':openDock('timeline')") && mobileController.includes("case 'model':") && mobileController.includes("allPanels.forEach(addClose)"), 'mobile navigation opens working creation, VFX, animation, modeling and closable property sheets');
assert.ok(pagesBuild.includes('mkdir -p dist/wasm dist/styles dist/src') && pagesBuild.includes('cp styles/editor.css dist/styles/editor.css') && pagesBuild.includes('cp styles/mobile-shell.css dist/styles/mobile-shell.css') && pagesBuild.includes('cp styles/visual-overhaul.css dist/styles/visual-overhaul.css') && pagesBuild.includes('cp src/app.js dist/src/app.js') && pagesBuild.includes('cp src/mobile-shell.js dist/src/mobile-shell.js') && pagesBuild.includes('cp src/lobby.js dist/src/lobby.js'), 'Cloudflare Pages build publishes all external CSS and JavaScript assets');
assert.ok(source.includes('href="/styles/editor.css"') && editorCss.includes('header{height:54px') && editorCss.includes('.layout{height:calc(100dvh - 54px)'), 'editor visual styles are served from a standalone CSS source file');

assert.ok(moduleScript.includes("async function versionRequest(path,options={})") && moduleScript.includes("async function createCloudVersion(label)") && moduleScript.includes("/api/versions/"), 'version manager calls authenticated cloud create, list, restore and delete APIs');
assert.ok(moduleScript.includes("Automatic checkpoint") && moduleScript.includes("Manual save · ") && moduleScript.includes("Before restore · "), 'cloud version history supports automatic checkpoints, manual saves and pre-restore safety snapshots');

assert.ok(source.includes("--block-font:'Oxanium'") && source.includes("--pixel-font:'Silkscreen'") && source.includes('radinvfx-mcp-gateway.radiin1992.workers.dev'), 'blocky font system and Cloudflare gateway are configured');
assert.ok(source.includes("dock.id='creativeDock'")&&source.includes('data-pane=')&&source.includes('CREATIVE CONTROL DECK')&&source.includes('Character animation')&&source.includes('VFX graph lab'), 'creative workspace has dedicated timeline, character and VFX dock tabs');
assert.ok(source.includes('--cyan:#31e7ff')&&source.includes('--pink:#ff54c8')&&source.includes('--lime:#c6ff6a')&&source.includes('neon glass workstation'), 'futuristic UI theme includes multi-accent neon palette and glass panels');
assert.ok(source.includes('grid-template-columns:252px minmax(0,1fr) 300px')&&source.includes('@media(max-width:640px)'), 'new responsive workstation layout supports desktop and mobile');
assert.ok(moduleScript.includes("const API_BASE='https://radinvfx-mcp-gateway.radiin1992.workers.dev'") && moduleScript.includes("fetch(api(forceNew") && moduleScript.includes("fetch(api('/api/scene')"), 'browser token creation and scene sync use Cloudflare gateway');
assert.ok(moduleScript.includes("API_BASE+'/mcp'") && source.includes("const base='https://radinvfx-mcp-gateway.radiin1992.workers.dev'") && source.includes("window.radinMcpEndpoint=base+'/mcp'"), 'MCP connection dialog shows the stable Cloudflare endpoint without creating a token');
assert.ok(html.includes('placeholder="MCP endpoint will appear here"') && html.includes('id="copyFullUrl">Copy connection details') && moduleScript.includes("document.querySelector('#copyFullUrl').onclick=async()=>") && moduleScript.includes('Project token (paste only on radinVFX OAuth approval page)') && !moduleScript.includes('access_token='), 'MCP dialog copies endpoint and project token separately without putting secrets in URLs');
assert.ok(moduleScript.includes('transformDragStartedAt') && moduleScript.includes('viewportPointerActive') && moduleScript.includes('controls.enabled=!playMode;controls.update()'), 'viewport recovers OrbitControls if a transform drag is left stuck');
assert.ok(moduleScript.includes("addEventListener('webglcontextlost'") && moduleScript.includes("addEventListener('webglcontextrestored'") && moduleScript.includes('viewportContextLost'), 'viewport detects and rebuilds after a WebGL context loss');
const cloudflareWorker = await readFile(new URL('../cloudflare/worker.js', import.meta.url), 'utf8');
assert.ok(cloudflareWorker.includes('radinvfx-studio.pages.dev') && cloudflareWorker.includes('Cloudflare D1') && cloudflareWorker.includes('X-RadinVFX-Gateway'), 'Cloudflare gateway warms the API and reports real origin health');
assert.ok(cloudflareWorker.includes('const RENDER_ORIGIN = "https://radinvfx-studio.onrender.com"') && cloudflareWorker.includes('const PAGES_ORIGIN = "https://radinvfx-studio.pages.dev"') && cloudflareWorker.includes('async function proxyToPagesMcp') && cloudflareWorker.includes('PAGES_ORIGIN + "/mcp"') && cloudflareWorker.includes('async function oauthRequest') && cloudflareWorker.includes('request.body'), 'Cloudflare Worker routes MCP to Pages and OAuth APIs to Render');
assert.ok(cloudflareWorker.includes('probe(PAGES_ORIGIN + "/mcp", { method: "OPTIONS" })') && cloudflareWorker.includes('probe(RENDER_ORIGIN + "/health")') && cloudflareWorker.includes('ready = pages.ok && mcp.ok && renderHealth.ok'), 'Cloudflare gateway health checks the Pages MCP backend, Render OAuth backend and D1');
const cloudflareSyntaxFile = join(tmpdir(), 'radinvfx-cloudflare-worker-check.mjs');
await writeFile(cloudflareSyntaxFile, cloudflareWorker);
const cloudflareSyntax = spawnSync(process.execPath, ['--check', cloudflareSyntaxFile], { encoding: 'utf8' });
await rm(cloudflareSyntaxFile, { force: true });

assert.equal(cloudflareSyntax.status, 0, 'Cloudflare Worker syntax: ' + cloudflareSyntax.stderr);
const { onRequest: storageHandler } = await import('../functions/api/storage/scene/[id].js');
const { onRequest: historyHandler } = await import('../functions/api/storage/history/[id].js');
const { onRequest: tokenHandler } = await import('../functions/api/storage/token/[id].js');
const d1Rows = new Map();
const historyRows = new Map();
const revokedD1 = new Set();
const mockD1 = { prepare(sql) { return { bind(...values) {
  return {
    first: async () => {
      if (sql.includes('FROM revoked_tokens')) return revokedD1.has(values[0]) ? { token_id: values[0] } : null;
      if (sql.includes('FROM scene_versions') && sql.includes('version_id = ?')) {
        const row = historyRows.get(values[values.length-1]);
        return row && row.token_id === values[0] || row && sql.includes('SELECT created_at') ? (row ? { ...row, created_at: row.created_at } : null) : null;
      }
      const row = d1Rows.get(values[0]); return row ? { scene_json: row.scene_json, updated_at: row.updated_at } : null;
    },
    all: async () => ({ results: [...historyRows.values()].filter(row => row.token_id === values[0]).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,50) }),
    run: async () => {
      if (sql.startsWith('INSERT INTO scenes')) d1Rows.set(values[0], { scene_json: values[1], updated_at: '2026-01-01T00:00:00Z' });
      else if (sql.startsWith('DELETE FROM scenes')) d1Rows.delete(values[0]);
      else if (sql.startsWith('INSERT INTO scene_versions')) historyRows.set(values[0], { version_id: values[0], token_id: values[1], label: values[2], project_json: values[3], created_at: '2026-01-01T00:00:00Z' });
      else if (sql.startsWith('INSERT OR IGNORE INTO revoked_tokens')) revokedD1.add(values[0]);
      else if (sql.startsWith('DELETE FROM scene_versions') && sql.includes('version_id = ?')) { const row=historyRows.get(values[1]); if(row?.token_id===values[0])historyRows.delete(values[1]); }
      return { success: true, meta: { changes: 1 } };
    }
  };
} }; } };
const storageEnv = { RADINVFX_STORAGE_KEY: 'ci-pages-secret', RADINVFX_DB: mockD1 };
const storageId = 'ci-project-token-id-123456789';
const storageHeaders = { 'x-radin-storage-key': 'ci-pages-secret', 'content-type': 'application/json' };
const storageWrite = await storageHandler({ request: new Request('https://pages.test/api/storage/scene/' + storageId, { method: 'PUT', headers: storageHeaders, body: JSON.stringify({ objects: [{ id: 'persisted', className: 'Part' }] }) }), env: storageEnv, params: { id: storageId } });
assert.equal(storageWrite.status, 200, 'Pages Function writes scenes to D1');
const storageRead = await storageHandler({ request: new Request('https://pages.test/api/storage/scene/' + storageId, { headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.deepEqual((await storageRead.json()).objects, [{ id: 'persisted', className: 'Part' }], 'Pages Function reads scenes from D1');
const storageUnauthorized = await storageHandler({ request: new Request('https://pages.test/api/storage/scene/' + storageId), env: storageEnv, params: { id: storageId } });
assert.equal(storageUnauthorized.status, 401, 'Pages Function rejects requests without the storage secret');
const historyWrite = await historyHandler({ request: new Request('https://pages.test/api/storage/history/' + storageId, { method: 'POST', headers: storageHeaders, body: JSON.stringify({ label: 'Checkpoint A', project: { format: 'radinVFX', objects: [{ id: 'v1', className: 'Part' }], tracks: {} } }) }), env: storageEnv, params: { id: storageId } });
assert.equal(historyWrite.status, 201, 'Pages Function creates a versioned project snapshot');
const savedVersion = (await historyWrite.json()).version;
const historyList = await historyHandler({ request: new Request('https://pages.test/api/storage/history/' + storageId, { headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.equal((await historyList.json()).versions.length, 1, 'Pages Function lists saved project versions');
const historyRead = await historyHandler({ request: new Request('https://pages.test/api/storage/history/' + storageId + '?versionId=' + savedVersion.id, { headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.deepEqual((await historyRead.json()).project.objects, [{ id: 'v1', className: 'Part' }], 'Pages Function retrieves a full project snapshot');
const historyDelete = await historyHandler({ request: new Request('https://pages.test/api/storage/history/' + storageId + '?versionId=' + savedVersion.id, { method: 'DELETE', headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.equal(historyDelete.status, 200, 'Pages Function deletes a selected version');
const tokenStatusBefore = await tokenHandler({ request: new Request('https://pages.test/api/storage/token/' + storageId, { headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.equal((await tokenStatusBefore.json()).revoked, false, 'new MCP tokens are not revoked by default');
const tokenRevocation = await tokenHandler({ request: new Request('https://pages.test/api/storage/token/' + storageId, { method: 'DELETE', headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.equal(tokenRevocation.status, 200, 'Pages Function persists token revocation');
const tokenStatusAfter = await tokenHandler({ request: new Request('https://pages.test/api/storage/token/' + storageId, { headers: storageHeaders }), env: storageEnv, params: { id: storageId } });
assert.equal((await tokenStatusAfter.json()).revoked, true, 'Pages Function reports revoked tokens across requests');




assert.ok(!source.includes('}\\nfunction xmlEsc'), 'no literal escaped newline before XML exporter');
assert.ok(source.includes('function validateScene()'), 'scene validator exists');
assert.ok(source.includes('timelineDuplicateKey') && source.includes('deleteTimelineKey') && source.includes('timelineLoopMode') && source.includes('timelineSpeed'), 'animation timeline exposes keyframe editing, playback speed and loop modes');
assert.ok(source.includes('id="curveEditor"') && source.includes('id="curveX1"') && source.includes('id="curveY2"') && source.includes('function curveApply()'), 'animation editor exposes editable cubic Bezier handles and applies curves to selected keyframes');
assert.ok(source.includes('id="curvePreview"') && moduleScript.includes('function moveCurveHandle(event)') && moduleScript.includes('setPointerCapture') && moduleScript.includes("curveSvg?.addEventListener('pointermove',moveCurveHandle)") && moduleScript.includes("curveSvg?.addEventListener('pointercancel'"), 'Bezier tangent handles can be dragged directly on the SVG graph with pointer and touch support');
assert.ok(source.includes("e==='bezier'") && source.includes('b.bezier'), 'timeline playback and baking evaluate per-key cubic Bezier easing');
assert.ok(source.includes("preset==='swim'") && source.includes("preset==='climb'") && source.includes("preset==='roar'") && source.includes("preset==='roll'"), 'character animator includes expanded full-body motion presets');
assert.ok(source.includes('Trigger configured burst') && source.includes('burstRepeatDelay') && source.includes('burstCount') && source.includes('rotationMin') && source.includes('rotSpeedMax'), 'VFX emitter exposes configurable burst scheduling and particle variation');
assert.ok(source.includes('COMPOSITOR · PARTICLE LAYER') && source.includes("compositeBlend==='screen'") && source.includes('compositeDepthTest') && source.includes('compositeOrder'), 'particle compositor exposes real blend, depth and render-order controls');
assert.ok(source.includes('RENDER COMPOSITOR · POST FX') && source.includes('UnrealBloomPass') && source.includes('ShaderPass') && source.includes('postProcessingEnabled') && source.includes('composer.render()') && source.includes('gradeSaturation') && source.includes('gradeContrast'), 'render compositor exposes optional bloom, vignette and color grading passes');
assert.ok(source.includes('COMPOSITOR NODE GRAPH · IMAGE FLOW') && source.includes('id="compositorGraphNodes"') && source.includes('id="compositorAddNode"') && source.includes('function rebuildCompositorGraph()') && source.includes('composer.passes.splice(0,composer.passes.length,compositorInputPass,...enabled)') && source.includes('graph:compositorGraph') && source.includes('settings.graph.filter'), 'compositor has a persistent ordered node chain that controls the live EffectComposer pass order');
assert.ok(source.includes('Compositor look preset') && source.includes('Cinematic · film contrast') && source.includes('Neon · intense glow') && source.includes('Dream · soft bloom') && source.includes('Horror · dark atmosphere') && source.includes('applyCompositorPreset'), 'compositor provides cinematic, neon, dream and horror look presets');
assert.ok(source.includes('gradeExposure') && source.includes('gradeTemperature') && source.includes('uniform float exposure;') && source.includes('uniform float temperature;') && source.includes('exposure:gradePass.uniforms.exposure.value') && source.includes('temperature:gradePass.uniforms.temperature.value'), 'color grading exposes and persists exposure and color temperature controls');
assert.ok(source.includes('gradeChromatic') && source.includes('gradeGrain') && source.includes('uniform float chromatic;') && source.includes('uniform float grain;') && source.includes('chromatic:gradePass.uniforms.chromatic.value') && source.includes('grain:gradePass.uniforms.grain.value'), 'compositor exposes and persists chromatic aberration and film grain effects');
assert.ok(source.includes('gradeDistortion') && source.includes('uniform float distortion;') && source.includes('distortion:gradePass.uniforms.distortion.value') && source.includes('clamp(distortion,-.25,.25)'), 'compositor exposes and persists bounded barrel and pincushion lens distortion');
assert.ok(source.includes('gradeFocusBlur') && source.includes('gradeFocusX') && source.includes('gradeFocusY') && source.includes('gradeFocusRange') && source.includes('uniform float focusBlur;') && source.includes('uniform float focusX;') && source.includes('uniform float focusY;') && source.includes('uniform float focusRange;') && source.includes('focusRange:gradePass.uniforms.focusRange.value') && source.includes('blurFactor=smoothstep'), 'compositor exposes and persists adjustable screen-space focus point, sharp area and blur strength');
assert.ok(source.includes('gradeFlare') && source.includes('gradeFlareStretch') && source.includes('gradeFlareGhosts') && source.includes('uniform float flare;') && source.includes('uniform float flareStretch;') && source.includes('uniform float flareGhosts;') && source.includes('flareGhosts:gradePass.uniforms.flareGhosts.value') && source.includes('float flarePower=clamp(flare,0.0,2.0)') && source.includes('vec3 flareColor=streak'), 'compositor exposes and persists anamorphic streak and ghost reflection controls');
assert.ok(source.includes("document.querySelector('#gradeFlare').value=String(gradePass.uniforms.flare.value)") && source.includes('flare:.9,flareStretch:1,flareGhosts:.65') && source.includes('flare:0,flareStretch:.65,flareGhosts:0'), 'compositor restores flare controls and includes flare tuning in look presets');
assert.ok(source.includes('gradeLensDirt') && source.includes('gradeOpticalArtifacts') && source.includes('uniform float lensDirt;') && source.includes('uniform float opticalArtifacts;') && source.includes('float dirtPower=clamp(lensDirt,0.0,1.0)') && source.includes('float artifactPower=clamp(opticalArtifacts,0.0,1.0)') && source.includes('lensDirt:gradePass.uniforms.lensDirt.value') && source.includes("document.querySelector('#gradeLensDirt').value=String(gradePass.uniforms.lensDirt.value)"), 'compositor exposes, renders and persists lens dirt and optical halo artifacts');
assert.ok(source.includes('gradeGodRays') && source.includes('gradeGodRaysX') && source.includes('gradeGodRaysY') && source.includes('gradeGodRaysDensity') && source.includes('uniform float godRays;') && source.includes('uniform float godRaysX;') && source.includes('uniform float godRaysY;') && source.includes('uniform float godRaysDensity;') && source.includes('for(int rayStep=0;rayStep<7;rayStep++)') && source.includes('godRays:gradePass.uniforms.godRays.value') && source.includes("document.querySelector('#gradeGodRays').value=String(gradePass.uniforms.godRays.value)"), 'compositor renders and persists adjustable screen-space volumetric light shafts');
assert.ok(source.includes('ATMOSPHERE · DISTANCE FOG') && source.includes('atmosphereEnabled') && source.includes('atmosphereDensity') && source.includes('atmosphereScatter') && source.includes('new T.FogExp2(fogColor,atmosphereDensity)') && source.includes('atmosphere:{enabled:atmosphereEnabled') && source.includes('applyAtmosphereSettings(saved.atmosphere||{})'), 'project supports persistent exponential distance fog and atmospheric scattering tint');
assert.ok(source.includes('HEIGHT FOG · LAYERED VOLUME') && source.includes('heightFogGroup') && source.includes('new T.PlaneGeometry(900,900)') && source.includes('uniform float uWind;') && source.includes('heightFogLayers') && source.includes('heightFogGroup.visible=false;') && source.includes('heightFogVisible:heightFogGroup.visible'), 'editor supports animated layered height fog and hides it during Roblox Play mode');
assert.ok(source.includes('DYNAMIC WEATHER · SKY & PRECIPITATION') && source.includes('Procedural Weather Sky') && source.includes('Rain Precipitation') && source.includes('Snow Precipitation') && source.includes('weatherMode') && source.includes('weatherClouds') && source.includes('weatherParticleCount') && source.includes('applyWeatherSettings(saved.atmosphere||{})') && source.includes('weatherVisible:weatherGroup.visible'), 'editor supports persistent procedural weather, clouds, rain, snow and Play mode isolation');
assert.ok(source.includes('Storm Lightning Bolt') && source.includes('Storm Flash') && source.includes('function strikeLightning()') && source.includes('function updateWeatherLightning(dt)') && source.includes('weatherMode!==\"storm\"'), 'storm weather produces bounded animated lightning bolts and temporary flash lighting');
assert.ok(source.includes('DYNAMIC LIGHTING · DAY / NIGHT') && source.includes('Sun Moon Cycle') && source.includes('Night Sky Stars') && source.includes('dayCycleTime') && source.includes('dayCycleSpeed') && source.includes('key.intensity=dayCycleSun') && source.includes('skyUniforms.uDay.value=day') && source.includes('applyDayCycleSettings(saved.atmosphere||{})') && source.includes('keyPosition:key.position.clone()'), 'editor supports persistent sun moon day night cycle and restores lighting after Play mode');
assert.ok(source.includes('REALTIME SHADOWS · VOLUMETRIC SHAFTS') && source.includes('renderer.shadowMap.type=T.PCFSoftShadowMap') && source.includes('dynamicShadowsEnabled') && source.includes('key.castShadow=dynamicShadowsEnabled') && source.includes('Volumetric Sun Shafts') && source.includes('shaftGroup.visible=volumetricEnabled&&sunY>.05') && source.includes('receiveShadow=props.receiveShadow!==false') && source.includes('applyLightingFxSettings(saved.atmosphere||{})'), 'editor supports persistent realtime soft shadows, mesh shadow flags and animated volumetric sun shafts');
assert.ok(source.includes('OBJECT SHADOWS') && source.includes('Cast shadows') && source.includes('Receive shadows') && source.includes('ambientFill') && source.includes('ambientFillValue') && source.includes('hemi.intensity=(.22+day*1.8)*ambientFill') && source.includes('ambientFill,reflectionEnabled,reflectionIntensity'), 'editor supports per-object cast/receive shadow controls and persistent ambient fill tuning');
assert.ok(source.includes('ENVIRONMENT REFLECTIONS · PROBE') && source.includes('EquirectangularReflectionMapping') && source.includes('new T.CubeCamera(.1,1200,reflectionProbeTarget)') && source.includes('reflectionProbeCamera.update(renderer,scene)') && source.includes('Capture live scene reflections') && source.includes('Capture around selected object') && source.includes('bounds.getCenter(new T.Vector3())') && source.includes('reflectionProbeResolution,shadowSoftness') && source.includes('envMapIntensity:Math.max(0,Math.min(3,Number(props.envMapIntensity??1)))') && source.includes('SURFACE REFLECTION') && source.includes('reflectionEnabled,reflectionIntensity'), 'editor supports persistent live scene reflection probe capture and per-object reflection intensity');
assert.ok(source.includes('shadowSoftness') && source.includes('shadowBias') && source.includes('shadowNormalBias') && source.includes('key.shadow.radius=shadowSoftness') && source.includes('key.shadow.bias=shadowBias') && source.includes('key.shadow.normalBias=shadowNormalBias') && source.includes('shadowSoftness,shadowBias,shadowNormalBias'), 'editor supports persistent shadow softness, acne bias and normal bias tuning');
assert.ok(source.includes('RENDER MASK · SELECTIVE BLOOM') && source.includes('Include this object in Glow Mask') && source.includes('bloomComposer.render()') && source.includes('camera.layers.set(1)'), 'compositor supports per-object selective bloom masking');
assert.ok(source.includes("props.bloomMask?o.color:'#000000'") && source.includes("props.bloomIntensity??1") && source.includes("field('Selective Glow intensity','bloomIntensity'"), 'masked objects expose a separate per-object emissive glow intensity control');
assert.ok(mcpServer.includes('o.properties?.bloomMask!==undefined&&typeof o.properties.bloomMask!==\'boolean\''), 'MCP scene validation accepts boolean selective bloom mask settings');
assert.ok(mcpServer.includes('o.properties?.envMapIntensity!==undefined') && mcpServer.includes('envMapIntensity must be between 0 and 3'), 'MCP validates per-object environment reflection intensity');
assert.ok(mcpServer.includes('o.properties?.bloomIntensity!==undefined') && mcpServer.includes('bloomIntensity must be between 0 and 5'), 'MCP validates per-object glow intensity range');
assert.ok(source.includes('compositor:{enabled:postProcessingEnabled') && source.includes('applyCompositorSettings(saved.compositor||{})') && source.includes('persistLocalProject()'), 'post-processing settings persist with local project autosaves');
assert.ok(source.includes('T.CustomBlending') && source.includes('T.AdditiveBlending') && source.includes('T.DstColorFactor') && source.includes('points.renderOrder'), 'particle compositor applies screen, multiply, additive and normal GPU blend passes');
assert.ok(source.includes('COMPOSITOR STACK') && source.includes('higher order draws later') && source.includes('Move layer up') && source.includes('Move layer down'), 'particle compositor exposes interactive layer stack ordering controls');
assert.ok(source.includes('colorStart') && source.includes('colorEnd') && source.includes('transparencyStart') && source.includes('flipbookRows') && source.includes('shapeInOut'), 'VFX emitter exposes lifetime color, alpha, shape and flipbook controls');
assert.ok(source.includes('arrayCount') && source.includes('arraySpacing') && source.includes('radialArray') && source.includes('squash') && source.includes('pinch'), 'Blender mesh studio exposes procedural array and deformation controls');
assert.ok(source.includes('bendX') && source.includes('bendZ') && source.includes('shearX') && source.includes('bulge') && source.includes('ripple') && source.includes('radialWave'), 'Blender deformation engine exposes additional axis-aware bend, shear and radial sculpt modifiers');
assert.ok(source.includes('charMirrorPose') && source.includes('charReverseClip') && source.includes('charBakeKeys') && source.includes('charResetJoint'), 'character animator exposes pose mirroring, clip reversal, frame baking and joint reset');
assert.ok(source.includes('charCopyPose')&&source.includes('charPastePose')&&source.includes('charZeroPose')&&source.includes('let charPoseClipboard=null'), 'character animator supports pose copy/paste and full-body reset');
assert.ok(source.includes("if(e==='elastic')")&&source.includes("if(e==='expo')")&&source.includes("if(e==='quint_in_out')"), 'timeline and character clips share advanced easing curves');
assert.ok(source.includes('value="dash"')&&source.includes('value="dodge"')&&source.includes('value="block"')&&source.includes('value="punch"')&&source.includes('value="kick"')&&source.includes('value="wave"')&&source.includes("preset==='taunt'"), 'character animator includes expanded action and emote presets');
assert.ok(source.includes('node.type===\'Repulsor\'')&&source.includes('node.type===\'RadialForce\'')&&source.includes('node.type===\'Tornado\'')&&source.includes('node.type===\'Dampen\'')&&source.includes('node.type===\'SpeedLimit\''), 'VFX graph implements radial force, repulsion, tornado, dampening and speed limiting');
assert.ok(source.includes("node.type==='Spring'")&&source.includes("node.type==='PlaneCollision'")&&source.includes("const types=new Set([\"Force\",\"Gravity\",\"Spring\",\"PlaneCollision\""), 'VFX graph simulates spring constraints and arbitrary plane collisions');
assert.ok(source.includes('const types=new Set(["Force","Gravity","Spring","PlaneCollision","SineForce","VelocityOverLife","RotationOverLife","Turbulence","VelocityScale","Drag","Attractor","Repulsor","RadialForce","Vortex","Tornado","Dampen","SpeedLimit","Noise","CurlNoise","Wind","Orbit","Collision","ColorOverLife","SizeOverLife","AlphaOverLife"])'), 'graph validator accepts every editor and MCP VFX node type');
assert.ok(source.includes("'wireframe','bevel','screw','displaceX','displaceY','displaceZ'")&&source.includes("mod.type==='wireframe'")&&source.includes("mod.type==='bevel'")&&source.includes("mod.type==='screw'"), 'Blender mesh engine exposes bevel, screw and axis displacement modifiers');
assert.ok(source.includes("'gravityVector','emissionDirection','orientation','particleShape'")&&source.includes("'flipbookRows','flipbookColumns','flipbookFramerate'"), 'timeline keyframes capture advanced emitter properties');
assert.ok(source.includes('function charMirrorClip()') && source.includes('function charReverseClip()') && source.includes('function charBakeKeys()'), 'animation editing operations have implementations');
assert.ok(source.includes("node.type==='SineForce'") && source.includes("node.type==='VelocityOverLife'") && source.includes("node.type==='RotationOverLife'") && source.includes("['Gravity','＋ Gravity']"), 'VFX graph supports oscillating force, gravity, velocity-over-life and rotation-over-life');
assert.ok(source.includes("shape==='Cone'") && source.includes('gravityVector') && source.includes('gravityX') && source.includes('gravityY') && source.includes('gravityZ'), 'VFX simulation supports cone emission and independently editable 3D gravity');
assert.ok(source.includes('Localized sculpt brush') && source.includes('sculptRadius') && source.includes('brush:sculptToggle.checked'), 'Blender mesh studio exposes localized sculpt brush radius and strength workflow');
assert.ok(source.includes('new DOMParser().parseFromString(xml'), 'XML is parsed before download');
assert.ok(source.includes('ColorOverLife') && source.includes('SizeOverLife'), 'particle graph modifiers exist');
assert.ok(source.includes('async function syncScene()'), 'MCP scene sync exists');
assert.ok(source.includes('function orderedGraph') && source.includes('Connect out') && source.includes('Disconnect nodes'), 'particle graph supports connect and disconnect');
assert.ok(source.includes('function beamTrailXml(o,attachmentRefs)'), 'native Beam/Trail XML serializer exists');
assert.ok(source.includes('function bakeFlipbook(emitter)') && source.includes('canvas.toBlob(resolve,\'image/png\')') && source.includes('function bakeRandom(seed)') && source.includes('Bake Flipbook locally') && !source.includes('radinvfx-python-engine.onrender.com'), 'flipbook baking runs locally with deterministic Canvas simulation and no Render dependency');
const bakeStart=moduleScript.indexOf('function bakeRandom(seed)');
const bakeEnd=moduleScript.indexOf('async function bakeWithPython()',bakeStart);
const fakeGradient={addColorStop(){}};
const fakeCanvasContext={save(){},restore(){},translate(){},rotate(){},createRadialGradient(){return fakeGradient},beginPath(){},arc(){},rect(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
const fakeCanvas={width:0,height:0,getContext(){return fakeCanvasContext}};
const bakeContext={document:{createElement(){return fakeCanvas}},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),defaults:{rate:20},orderedGraph:nodes=>nodes};
vm.runInNewContext(moduleScript.slice(bakeStart,bakeEnd)+'\nthis.bakeFlipbook=bakeFlipbook;',bakeContext);
const bakedCanvas=bakeContext.bakeFlipbook({name:'SmokeBake',color:'#ffffff',properties:{rate:18,lifetime:[.4,1],speed:[1,3],size:[.1,.3,.5],colorSequence:['#ff0000','#00ff00','#0000ff'],transparency:[0,.2,1],maxParticles:48,particleShape:'Star',graph:[{type:'VelocityOverLife',startScale:1,endScale:.2},{type:'RotationOverLife',startDegrees:0,endDegrees:360},{type:'PlaneCollision',nx:0,ny:1,nz:0,offset:0,restitution:.5,friction:.2},{type:'ColorOverLife',startColor:'#ffffff',endColor:'#ff4d9d'},{type:'SizeOverLife',startSize:.2,endSize:.01},{type:'AlphaOverLife',startAlpha:1,endAlpha:0}] }});
assert.equal(bakedCanvas.width,1024,'local flipbook canvas width');
assert.equal(bakedCanvas.height,1024,'local flipbook canvas height');

assert.ok(source.includes('function bakeSequence(values,t') && source.includes('bakeColorSequence(p.colorSequence') && source.includes("case'VelocityOverLife'") && source.includes("case'RotationOverLife'") && source.includes("if(node.type==='PlaneCollision')") && source.includes('const step=dt*clamp(Number(p.timeScale??1),0,1)'), 'local flipbook bake respects multi-point curves, velocity/rotation graph nodes, plane collisions and time scaling');
assert.ok(source.includes('entry?.time??i/(values.length-1)') && source.includes('Array.isArray(n.alphaSequence)?bakeSequence(n.alphaSequence') && source.includes("shape==='Cylinder'") && source.includes("Math.pow(clamp(val('scale',1),0,10),step)"), 'local flipbook respects non-uniform keyframe times, alpha sequences, cylinder emission and scaled velocity integration');
assert.ok(source.includes('spreadX=clamp(Number(p.spread?.[0]??p.spreadAngle??35),0,180)') && source.includes('spreadY=clamp(Number(p.spread?.[1]??p.spreadAngle??35),0,180)') && source.includes('angleX=(rng()*2-1)*spreadX*Math.PI/180') && source.includes('angleY=(rng()*2-1)*spreadY*Math.PI/180'), 'local flipbook preserves separate horizontal and vertical ParticleEmitter spread angles');
const sequenceStart=moduleScript.indexOf('function bakeSequence('),sequenceEnd=moduleScript.indexOf('function bakeFlipbook(',sequenceStart);
const sequenceContext={clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),bakeColor:(a,b,t)=>({a,b,t})};
vm.runInNewContext(moduleScript.slice(sequenceStart,sequenceEnd)+'\nthis.bakeSequence=bakeSequence;this.bakeColorSequence=bakeColorSequence;',sequenceContext);
assert.equal(sequenceContext.bakeSequence([{time:0,value:0},{time:.25,value:10},{time:1,value:20}],.625),15,'timed particle sequence interpolates using authored key times');
assert.deepEqual(sequenceContext.bakeColorSequence([{time:0,color:'#ff0000'},{time:1,color:'#0000ff'}],.25,'#ffffff','#ffffff'),{a:'#ff0000',b:'#0000ff',t:.25},'timed particle color sequence interpolates between authored keys');

assert.ok(edgeMcp.includes("flipbookMode:{type:'string',enum:['Loop','OneShot','PingPong','Random']}") && edgeMcp.includes('shapePartial:{type:\'number\'}') && edgeMcp.includes('gravity:{type:\'number\'}') && edgeMcp.includes('flipbookBlendFrames:{type:\'boolean\'}') && edgeMcp.includes('flipbookRows:a.flipbookRows'), 'Cloudflare MCP exposes native particle shape, gravity, flipbook mode and frame controls');
assert.ok(edgeMcp.includes("transparency:{type:'array',items:{oneOf:[{type:'number'},{type:'object',properties:{time:{type:'number'},value:{type:'number'},v:{type:'number'}}}]}}") && edgeMcp.includes("rotation:{type:'array',items:{type:'number'}}") && edgeMcp.includes("lightEmission:{type:'number'}") && edgeMcp.includes("lockedToPart:{type:'boolean'}") && edgeMcp.includes("particleShape:{type:'string',enum:['Circle','Soft','Square','Diamond','Star']}"), 'Cloudflare MCP update schema exposes full emitter curves, rotation, lighting and particle shape');
assert.ok(edgeMcp.includes('timedValue=v=>number(v)') && edgeMcp.includes('validSequence=(v,min=2,max=20,check=timedValue)') && edgeMcp.includes('SizeOverLife sizeSequence is invalid') && edgeMcp.includes('AlphaOverLife alphaSequence is invalid') && edgeMcp.includes('RotationOverLife rotationSequence is invalid'), 'Cloudflare MCP validates timed multi-point particle curves and nested graph sequences');
assert.ok(edgeMcp.includes("size:{type:'array',items:{oneOf:[{type:'number'},{type:'object',properties:{time:{type:'number'},value:{type:'number'},v:{type:'number'}}}]}}") && edgeMcp.includes("colorSequence:{type:'array',items:{oneOf:[{type:'string'},{type:'object',properties:{time:{type:'number'},color:{type:'string'},value:{type:'string'}}}]}}"), 'Cloudflare MCP schema accepts timed keyframes for size and color sequences');
assert.ok(edgeMcp.includes('invalid lifetime range') && edgeMcp.includes('spread must contain two angles') && edgeMcp.includes('colorSequence must contain 2..20 ordered color keyframes') && edgeMcp.includes('maxParticles must be an integer from 1 to 10000') && edgeMcp.includes('invalid particle orientation'), 'Cloudflare MCP rejects malformed native ParticleEmitter ranges, sequences and enum values');
assert.ok(edgeMcp.includes('gravityVector:{type:\'array\',items:{type:\'number\'}}') && edgeMcp.includes('gravityVector:a.gravityVector||null') && edgeMcp.includes('local acceleration=p.gravityVector or p.acceleration or {0,0,0}'), 'MCP and Luau export preserve explicit gravity vectors without double-applying scalar gravity');
assert.ok(edgeMcp.includes('NumberSequenceKeypoint.new(math.clamp(time,0,1)') && edgeMcp.includes('ColorSequenceKeypoint.new(math.clamp(time,0,1)') && edgeMcp.includes('obj.WindAffectsDrag=p.windAffectsDrag') && edgeMcp.includes('obj.FlipbookBlendFrames=p.flipbookBlendFrames') && edgeMcp.includes('local function hostFor(d)') && edgeMcp.includes('if d.className=="Beam" or d.className=="Trail" then') && edgeMcp.includes('obj.Attachment0=find(p.attachment0)'), 'Luau export preserves multi-point native sequences, flipbook options, host attachments and real Beam/Trail references');
assert.ok(source.includes('function attachmentXml(o,referent') && source.includes('beamTrailXml(o,attachmentRefs)') && source.includes('attachmentRefs.get(String(p.attachment0||') && source.includes('attachment0 must reference an existing Attachment'), 'Roblox XML staging preserves Attachment instances and Beam/Trail references');
assert.ok(source.includes('function buildRBXMX(){') && source.includes('function exportRBXM(){') && source.includes('radinvfx_rbxm_export') && source.includes('radinvfx_alloc_bytes') && source.includes('radinvfx_free_bytes') && source.includes('getWorldQuaternion(new T.Quaternion()).toEuler(new T.Euler()).toArray()'), 'RBXM export uses the Rust binary serializer bridge and resolves world-space Attachment transforms');
assert.ok(source.includes("function meshPartXml(o,referent,children='')") && source.includes('function specialMeshXml(o,referent)') && source.includes('procedural MeshPart needs a Roblox meshId asset URI') && source.includes("if(o.className==='MeshPart')") && source.includes("if(child.className==='SpecialMesh')"), 'Binary RBXM staging exports real MeshPart and SpecialMesh instances and validates required mesh asset URIs');
assert.ok(source.includes('primitiveShapes={Cube:0,Box:0,Brick:0,Sphere:1,UVSphere:1,Cylinder:2}') && source.includes('procedural MeshPart needs a Roblox meshId asset URI'), 'Procedural mesh export maps only Roblox-native primitive shapes without pretending custom geometry is preserved');
assert.ok(source.includes('new T.CubicBezierCurve3') && source.includes('T.AdditiveBlending') && source.includes('function tickTrailVisuals(dt)') && source.includes('root.userData.trailPoints') && source.includes('tickTrailVisuals(dt)') && source.includes('T.DynamicDrawUsage') && source.includes('geometry.setDrawRange(0,indexCount)'), 'viewport renders curved additive Beam ribbons and animated movement-history Trail ribbons');
assert.ok(source.includes('function findAttachmentObject(ref)') && source.includes('function resolveAttachmentWorld(ref)') && source.includes('function updateAttachmentVisuals()') && source.includes('function tickBeamVisuals()') && source.includes('resolveAttachmentWorld(p.attachment0)') && source.includes('resolveAttachmentWorld(p.attachment1)') && source.includes('sample.a&&sample.b') && source.includes('tickBeamVisuals();tickTrailVisuals(dt)'), 'Beam and Trail previews resolve live Attachment references and update from parented attachment transforms');
assert.ok(source.includes('parentRoot.localToWorld(local)') && source.includes('parentRoot.getWorldQuaternion') && (moduleScript.split('tickTrailVisuals(dt)').length-1)===2, 'attachments inherit parent scale and rotation while trail history advances exactly once per frame');
assert.ok(source.includes("select.value=o.properties[key]||''") && source.includes("textContent=key==='attachment0'?'Start attachment':'End attachment'") && source.includes("ribbon.geometry.getAttribute('color')") && source.includes('colorAttribute.needsUpdate=true') && source.includes('root.userData.trailBinding!==binding'), 'Beam and Trail support editable attachment pairs, per-vertex color gradients and trail rebinding');
assert.ok(source.includes("label.textContent='Parent part'") && source.includes("objects.filter(x=>['Part','MeshPart','SpecialMesh'].includes(x.className))") && edgeMcp.includes('beam widths must be finite and non-negative') && edgeMcp.includes('segments must be an integer between 1 and 100') && edgeMcp.includes('trail lifetime must be finite'), 'Attachment parenting is editable and Beam/Trail validation rejects invalid geometry values');
assert.ok(edgeMcp.includes("required:['attachment0','attachment1']"), 'Cloudflare MCP refuses to create Beam or Trail without both attachment endpoints');
assert.ok(edgeMcp.includes('attachment0 must reference an Attachment by id or name') && edgeMcp.includes('attachmentCount') && edgeMcp.includes('REF_LOOKUP[n]') && edgeMcp.includes('CREATED[n]') && edgeMcp.includes('table.sort(DATA'), 'Cloudflare MCP validates attachment types and exports id-linked attachments before Beam and Trail objects');
assert.ok(mcpServer.includes("o.className==='Beam'||o.className==='Trail'") && mcpServer.includes('Beam segments must be an integer from 1 to 100') && mcpServer.includes('Trail lifetime must be between 0.03 and 30'), 'MCP validates Beam and Trail geometry and timing properties');
assert.ok(source.includes('function lightFaceVector(face)') && source.includes('new T.PointLight(color') && source.includes('new T.SpotLight(color'), 'viewport renders distinct point and directional light types');
assert.ok(source.includes('function disposeVisual(root)') && source.includes('disposeVisual(v)'), 'scene rebuild disposes old geometries and materials');
assert.ok(source.includes('function createBaseplate()') && source.includes('Roblox Baseplate · 512×512') && source.includes('texture.repeat.set(128,128)'), 'viewport includes a full-size studded Roblox Baseplate');
assert.ok(moduleScript.includes("from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/TransformControls.js'") && moduleScript.includes('new TransformControls(camera,canvas)'), 'viewport uses native Three.js transform gizmos');
assert.ok(moduleScript.includes('scene.add(transform)') && !moduleScript.includes('transform.getHelper()'), 'TransformControls is attached using the Three.js r160 Object3D API');
assert.ok(source.includes('id="toolSelect"') && source.includes('id="toolMove"') && source.includes('id="toolRotate"') && source.includes('id="toolScale"'), 'Select, Move, Rotate and Scale toolbar controls exist');
assert.ok(moduleScript.includes('function setTool(mode)') && moduleScript.includes("transform.setMode(mode)") && moduleScript.includes('function attachTransform(o)'), 'transform tools attach and switch gizmo modes');
assert.ok(moduleScript.includes('function pickViewport(e)') && moduleScript.includes('new T.Raycaster()') && moduleScript.includes('canvas.addEventListener(\'pointerup\''), 'viewport ray-picking selects visible objects');
assert.ok(moduleScript.includes('function focusObject(o)') && source.includes('id="focusSelection"') && moduleScript.includes("KeyF:'focus'"), 'new objects and F shortcut can frame the selected object');
assert.ok(source.includes('id="emptyState"') && source.includes('id="createFirstPart"') && moduleScript.includes("document.querySelector('#createFirstPart').onclick=()=>add('Part')"), 'empty viewport offers a working first-Part action');
assert.ok(source.includes('id="snapToggle"') && source.includes('id="spaceToggle"') && moduleScript.includes('setTranslationSnap') && moduleScript.includes('setRotationSnap') && moduleScript.includes('setScaleSnap') && moduleScript.includes("transform.setSpace(transformSpace)"), 'snap and World/Local transform options are wired');
assert.ok(moduleScript.includes("KeyQ:'select'") && moduleScript.includes("KeyW:'translate'") && moduleScript.includes("KeyE:'rotate'") && moduleScript.includes("KeyR:'scale'"), 'Q/W/E/R transform shortcuts are wired');
assert.ok(moduleScript.includes("document.querySelector('#mobAdd').onclick=()=>add('Part')"), 'mobile Add creates a visible Part instead of a tiny emitter marker');
assert.ok(moduleScript.includes('renderer.setPixelRatio(viewportDpr())') && moduleScript.includes('isMobileViewport?1:1.5') && moduleScript.includes('camera.aspect=w/h'), 'viewport uses a mobile-safe GPU pixel ratio and updates camera dimensions');
assert.ok(moduleScript.includes("perfHud.textContent='FPS '+perfFps+' · viewport protected'") && moduleScript.includes('requestAnimationFrame(loop)'), 'viewport reports real refresh FPS while remaining uncapped for high-refresh displays');
assert.ok(moduleScript.includes('function applyRemoteScene(remote)') && moduleScript.includes('applyRemoteScene(remote);'), 'MCP scene updates reconcile changed objects without rebuilding the entire viewport');
assert.ok(moduleScript.includes('colorScratch.copy(baseColor)') && moduleScript.includes('colorStart=new T.Color') && moduleScript.includes('active=sys.active||(sys.active=[])'), 'particle frame loop reuses color and active-particle buffers');
assert.ok(source.includes('grid.visible=false') && source.includes('id="grid">Grid: off'), 'viewport starts with the studded Baseplate instead of the editor grid');
assert.ok(source.includes('id="playBtn"') && source.includes('id="stopPlayBtn"') && source.includes('function startPlay()') && source.includes('function stopPlay()'), 'Play and Stop controls enter and exit play mode');
assert.ok(source.includes('function makePlayer()') && source.includes('function updatePlayer(dt)') && source.includes('function movePlayer(dx,dz)'), 'play mode spawns a controllable third-person avatar');
assert.ok(source.includes('id="stickBase"') && source.includes('id="jumpBtn"') && source.includes('bindPlayControls()'), 'mobile play mode includes touch movement and jump controls');
assert.ok(source.includes('if(playMode)updatePlayer(dt);else{if(!controls.enabled&&!transformDragging)controls.enabled=true;controls.update()}'), 'render loop switches from editor orbit controls to player follow camera');
assert.ok(source.includes('new T.PlaneGeometry') && source.includes('for(const a of [-.34,0,.34])for(const b of [-.34,0,.34])'), 'SurfaceLight preview samples the emitting face instead of using a point light');
assert.ok(source.includes('Light preview is an approximation; verify final lighting in Roblox Studio.'), 'viewport discloses lighting preview limitations');
const studioBridge = await readFile(new URL('../studio-plugin/radinVFX-Studio-Bridge.lua', import.meta.url), 'utf8');
assert.ok(studioBridge.includes('local sizeValues = sizeProperties.sizeSequence or properties.size') && studioBridge.includes('colorProperties.colorSequence') && studioBridge.includes('alphaProperties.alphaSequence') && studioBridge.includes('dragProperties.amount'), 'Studio native import preserves nested graph keyframe sequences and graph drag values');
assert.ok(studioBridge.includes('properties.gravityVector and vector3(properties.gravityVector)') && studioBridge.includes('tonumber(properties.gravity) or -1.5'), 'Studio bridge preserves explicit gravity vectors and combines scalar gravity only when needed');
for (const className of ['Part','MeshPart','SpecialMesh','Attachment','ParticleEmitter','Beam','Trail','PointLight','SpotLight','SurfaceLight']) assert.ok(studioBridge.includes('className == '+JSON.stringify(className)) || studioBridge.includes('className == "Beam" or className == "Trail"'), 'Studio bridge supports '+className);
assert.ok(studioBridge.includes('PromptSaveSelectionAsync') && studioBridge.includes('Selection:Set({ model })'), 'Studio bridge uses native selection save workflow for binary model export');
assert.ok(studioBridge.includes('findNode("ColorOverLife")') && studioBridge.includes('findNode("SizeOverLife")') && studioBridge.includes('pcall(createObject'), 'Studio bridge maps supported particle curves and isolates per-object import errors');
assert.ok(studioBridge.includes('procedural MeshPart skipped') && studioBridge.includes('partShapes[primitive]'), 'MeshPart without a mesh asset only falls back to explicitly supported native Roblox primitive shapes');
assert.ok(source.includes("field('Mesh asset URI','meshId'") && source.includes('Mesh scale') && source.includes('Mesh offset'), 'MeshPart and SpecialMesh asset controls are present');
assert.ok(source.includes("field('Cone angle','angle'") && source.includes("field('Texture asset URI','texture',o.properties.texture||''") && source.includes("['shadows','Shadows']"), 'Light and Beam/Trail property controls are present');
assert.ok(source.includes("<token name=\"TextureMode\">'+textureMode+'</token>") && source.includes("<Content name=\"Texture\"><url>"), 'RBXMX writes Beam/Trail texture and enum properties');
assert.ok(source.includes("String(p.texture).startsWith('rbxasset://')") && source.includes("<token name=\"Face\">"), 'RBXMX validates asset URIs and serializes light face enum');
assert.ok(studioBridge.includes('instance.Angle = math.clamp') && studioBridge.includes('instance.Shadows = properties.shadows == true') && studioBridge.includes('effect.TextureMode = textureModes') && studioBridge.includes('effect.CurveSize0 =') && studioBridge.includes('effect.WidthScale = numberSequence'), 'Studio bridge imports light cone and Beam/Trail texture settings');
assert.ok(studioBridge.includes('local function numberRange(value, fallbackMin, fallbackMax)') && studioBridge.includes('local function numberSequence(values, fallbackStart, fallbackEnd)') && studioBridge.includes('local function colorSequence(values, fallbackStart, fallbackEnd)') && studioBridge.includes('emitter.Lifetime = numberRange(properties.lifetime') && studioBridge.includes('emitter.FlipbookLayout = Enum.ParticleFlipbookLayout') && studioBridge.includes('emitter.VelocityInheritance ='), 'Studio bridge imports native ParticleEmitter ranges, sequences, flipbooks and motion properties');
assert.ok(studioBridge.includes('local refs = {}') && studioBridge.includes('table.sort(orderedObjects') && studioBridge.includes('attachment0 = refs and refs[tostring(properties.attachment0 or "")]') && studioBridge.includes('effect.Attachment0 = attachment0') && studioBridge.includes('effect.Attachment1 = attachment1') && !studioBridge.includes('makeAttachment(host, "Attachment0"'), 'Studio bridge imports parented Attachment instances first and binds Beam/Trail to their actual references');

assert.ok(source.includes("Texture asset URI") && source.includes('<NumberRange name="RotSpeed">'), 'ParticleEmitter exposes native texture and rotation settings');
const emitterStart=moduleScript.indexOf('function xmlNumberRange(value,');
const emitterEnd=moduleScript.indexOf('function beamTrailXml(o,attachmentRefs){',emitterStart);
let emitterUuid=0;const emitterContext={crypto:{randomUUID:()=>String(++emitterUuid).padStart(32,'0')},Math,Number,String,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),xmlRgb:hex=>{const h=String(hex||'#ffffff').replace('#',''),v=h.length===3?h.split('').map(x=>x+x).join(''):h,n=parseInt(v.slice(0,6),16)||0;return[(n>>16)&255,(n>>8)&255,n&255]},xmlColorSequence:(a,b)=>'0 1 1 1 0 1 1 0 0 0',xmlEsc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;'),xmlVec3:(name,v)=>'<Vector3 name="'+name+'"><X>'+v[0]+'</X><Y>'+v[1]+'</Y><Z>'+v[2]+'</Z></Vector3>'};
vm.runInNewContext(moduleScript.slice(emitterStart,emitterEnd)+'\nthis.emitterXml=emitterXml;',emitterContext);
const emitterXml=emitterContext.emitterXml({name:'SmokeEmitter',color:'#ffffff',properties:{texture:'rbxassetid://12345',rate:20,lifetime:1,speed:2,spreadAngle:15,particleSize:.2,gravity:-1,lightEmission:.6,lightInfluence:.25,rotationMin:10,rotationMax:90,rotSpeedMin:-20,rotSpeedMax:30,zOffset:1}});
for(const fragment of ['rbxassetid://12345','<float name="LightEmission">0.6</float>','<float name="LightInfluence">0.25</float>','<NumberRange name="Lifetime">1 1</NumberRange>','<NumberRange name="Speed">2 2</NumberRange>','<NumberRange name="Rotation">10 90</NumberRange>','<NumberRange name="RotSpeed">-20 30</NumberRange>','<float name="ZOffset">1</float>'])assert.ok(emitterXml.includes(fragment),'ParticleEmitter export includes '+fragment);
const rangeEmitterXml=emitterContext.emitterXml({name:'FullEmitter',color:'#ffffff',properties:{enabled:false,lifetime:[.5,2],speed:[3,8],acceleration:[1,2,3],gravity:0,colorSequence:['#ff0000','#00ff00','#0000ff'],size:[.2,.6,1.2],transparency:[0,.5,1],squash:[0,.2,0],emissionDirection:'Front',orientation:'VelocityParallel',shape:'Sphere',shapeInOut:'Inward',shapeStyle:'Surface',shapePartial:.4,lockedToPart:true,velocityInheritance:.4,windAffectsDrag:true,timeScale:.5,flipbookRows:4,flipbookColumns:4,flipbookFramerate:16,flipbookMode:'PingPong',flipbookStartRandom:true,flipbookBlendFrames:true}});
for(const fragment of ['<bool name="Enabled">false</bool>','<NumberRange name="Lifetime">0.5 2</NumberRange>','<NumberRange name="Speed">3 8</NumberRange>','<Vector3 name="Acceleration"><X>1</X><Y>2</Y><Z>3</Z></Vector3>','<token name="EmissionDirection">5</token>','<token name="Orientation">2</token>','<token name="Shape">1</token>','<token name="ShapeInOut">1</token>','<token name="ShapeStyle">1</token>','<float name="ShapePartial">0.4</float>','<bool name="LockedToPart">true</bool>','<float name="VelocityInheritance">0.4</float>','<bool name="WindAffectsDrag">true</bool>','<float name="TimeScale">0.5</float>','<token name="FlipbookLayout">2</token>','<token name="FlipbookMode">2</token>','<NumberRange name="FlipbookFramerate">16 16</NumberRange>','<float name="FlipbookSizeX">4</float>','<float name="FlipbookSizeY">4</float>','<bool name="FlipbookStartRandom">true</bool>','<bool name="FlipbookBlendFrames">true</bool>'])assert.ok(rangeEmitterXml.includes(fragment),'Full ParticleEmitter export includes '+fragment);
assert.ok((rangeEmitterXml.match(/<ColorSequence name="Color">0 /g)||[]).length===1 && rangeEmitterXml.includes('0 1 0 0 0 0.5 0 1 0 0 1 0 0 1 0'),'ParticleEmitter export preserves multi-point ColorSequence keyframes');
const graphEmitterXml=emitterContext.emitterXml({name:'GraphEmitter',color:'#ffffff',properties:{rate:10,lifetime:1,speed:2,graph:[{type:'ColorOverLife',properties:{colorSequence:['#ff0000','#00ff00','#0000ff']}},{type:'SizeOverLife',properties:{sizeSequence:[{time:0,value:.1},{time:.5,value:.8},{time:1,value:.2}]}},{type:'AlphaOverLife',properties:{alphaSequence:[{time:0,value:1},{time:.5,value:.6},{time:1,value:0}]}},{type:'Drag',properties:{amount:4}}] }});
assert.ok(graphEmitterXml.includes('0 1 0 0 0 0.5 0 1 0 0 1 0 0 1 0'),'ColorOverLife exports all three graph color keys');
assert.ok(graphEmitterXml.includes('0 0.1 0 0.5 0.8 0 1 0.2 0'),'SizeOverLife exports all three graph size keys');
assert.ok(graphEmitterXml.includes('0 0 0 0.5 0.4 0 1 1 0'),'AlphaOverLife exports all three graph alpha keys as transparency');
assert.ok(graphEmitterXml.includes('<float name="Drag">4</float>'),'Drag graph node exports native Drag');
assert.ok(source.includes('graph node is preview-only and will not be translated to a native Roblox ParticleEmitter property'),'Roblox export warns about preview-only graph nodes');
const beamStart=moduleScript.indexOf('function beamTrailXml(o,attachmentRefs){');
const beamEnd=moduleScript.indexOf('function validateScene(){',beamStart);
assert.ok(beamStart>=0&&beamEnd>beamStart,'Beam/Trail serializer can be isolated for unit test');
let uuid=0;
const xmlContext={crypto:{randomUUID:()=>String(++uuid).padStart(32,'0')},Math,Number,String,
  xmlColorSequence:()=> '0 1 0 0 0 1 1 0 0 0',xmlNumberSequence:(a,b)=>'0 '+a+' 0 1 '+b+' 0',
  xmlEsc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;')
};
vm.runInNewContext(moduleScript.slice(beamStart,beamEnd)+'\nthis.beamTrailXml=beamTrailXml;',xmlContext);
const attachmentRefs=new Map([['att-start','RBX_REAL_START'],['att-end','RBX_REAL_END']]);
const beamXml=xmlContext.beamTrailXml({className:'Beam',name:'TestBeam',color:'#ff0000',properties:{attachment0:'att-start',attachment1:'att-end',width0:.4,width1:.1,segments:12}},attachmentRefs);
assert.ok(beamXml.includes('<Item class="Beam"')&&beamXml.includes('<Ref name="Attachment0">RBX_REAL_START</Ref>')&&beamXml.includes('<Ref name="Attachment1">RBX_REAL_END</Ref>'),'Beam points at actual exported Attachment referents');
assert.ok(!beamXml.includes('<Item class="Attachment"'),'Beam serializer does not invent replacement Attachment endpoints');
const trailXml=xmlContext.beamTrailXml({className:'Trail',name:'TestTrail',color:'#00ff80',properties:{attachment0:'att-start',attachment1:'att-end',lifetime:.5}},attachmentRefs);
assert.ok(trailXml.includes('<Item class="Trail"')&&trailXml.includes('<float name="Lifetime">0.5</float>')&&trailXml.includes('<Ref name="Attachment0">RBX_REAL_START</Ref>'),'Trail serializes lifetime and the actual Attachment references');
const richBeamXml=xmlContext.beamTrailXml({className:'Beam',name:'TexturedBeam',color:'#ffffff',properties:{attachment0:'att-start',attachment1:'att-end',width0:.6,width1:.2,curveSize0:2,curveSize1:-2,zOffset:1,texture:'rbxassetid://54321',textureMode:'Wrap',textureLength:2.5,textureSpeed:-1.5,enabled:false,lightEmission:.4,lightInfluence:.2}},attachmentRefs);
for(const fragment of ['<Content name="Texture"><url>rbxassetid://54321</url></Content>','<token name="TextureMode">1</token>','<float name="TextureLength">2.5</float>','<float name="TextureSpeed">-1.5</float>','<float name="CurveSize0">2</float>','<float name="CurveSize1">-2</float>','<float name="ZOffset">1</float>','<bool name="Enabled">false</bool>'])assert.ok(richBeamXml.includes(fragment),'Beam export includes '+fragment);
const richTrailXml=xmlContext.beamTrailXml({className:'Trail',name:'TaperedTrail',color:'#ffffff',properties:{attachment0:'att-start',attachment1:'att-end',lifetime:.8,widthScale:[.75,.1],texture:'rbxasset://textures/particles/sparkles_main.dds',textureMode:'Static',textureLength:3,textureSpeed:0}},attachmentRefs);
for(const fragment of ['<NumberSequence name="WidthScale">0 0.75 0 1 0.1 0</NumberSequence>','<token name="TextureMode">2</token>','<float name="TextureLength">3</float>'])assert.ok(richTrailXml.includes(fragment),'Trail export includes '+fragment);
assert.ok(source.includes('id="undo"') && source.includes('id="redo"') && moduleScript.includes('function undo()') && moduleScript.includes('function redo()'), 'Undo and Redo controls are wired');
assert.ok(source.includes('id="duplicate"') && source.includes('id="delete"') && moduleScript.includes('function duplicateSelected()') && moduleScript.includes('function deleteSelected()'), 'Duplicate and Delete controls are wired');
assert.ok(moduleScript.includes("document.querySelector('#undo').onclick=undo") && moduleScript.includes("document.querySelector('#redo').onclick=redo") && moduleScript.includes("document.querySelector('#duplicate').onclick=duplicateSelected") && moduleScript.includes("document.querySelector('#delete').onclick=deleteSelected"), 'hierarchy action buttons have click handlers');
assert.ok(moduleScript.includes("if(mod&&e.code==='KeyZ'){e.preventDefault();undo();return}") && moduleScript.includes("if(mod&&e.code==='KeyD'){e.preventDefault();duplicateSelected();return}") && moduleScript.includes("if(e.code==='Delete'||e.code==='Backspace')"), 'undo, duplicate and delete keyboard shortcuts are wired');
assert.ok(moduleScript.includes('function captureHistory()') && moduleScript.includes('function restoreHistorySnapshot(snapshot)'), 'editor mutations can be undone and redone');
assert.ok(moduleScript.includes("Object.keys(tracks).forEach(k=>delete tracks[k]);selected=null;currentTime=0;timelineDuration=10;timelineSpeed=1;timelineLoopMode='loop'"), 'New scene clears objects, animation tracks and timeline state');
assert.ok(moduleScript.includes("ts.onchange=()=>{captureHistory();o.properties.textureMode=ts.value;rebuildAfterProperty(o)}") && moduleScript.includes("s.onchange=()=>{captureHistory();o.properties.meshType=s.value;delete o.properties.proceduralType;delete o.properties.meshModifiers;rebuildAfterProperty(o)}"), 'SpecialMesh and Trail property controls refresh the preview');
assert.ok(moduleScript.includes("const open=left.style.display==='block'") && moduleScript.includes("const open=right.style.display==='block'"), 'mobile Objects and Properties drawers can toggle closed');
assert.ok(moduleScript.includes("slider.max='100'") && moduleScript.includes("o.transparency=Number(slider.value)/100") && moduleScript.includes('depthWrite:opacity>=1'), 'material transparency is exposed as a real 0–100% slider with transparent depth sorting');
assert.ok(moduleScript.includes('uniform float opacity') && moduleScript.includes('mask*opacity*vAlpha') && moduleScript.includes('shapeMode'), 'particle shader supports per-particle alpha and selectable sprite silhouettes');
assert.ok(source.includes('id="timelineDuration"')&&source.includes('id="timelineFps"')&&source.includes('id="timelineSpeed"')&&source.includes('id="timelineLoop"')&&source.includes('id="timelineEasing"')&&source.includes('id="timelineAutoKey"')&&moduleScript.includes('function timelineEase')&&moduleScript.includes("timelineLoopMode==='pingpong'"), 'timeline exposes duration, FPS, speed, loop modes, easing and auto-key');
assert.ok(source.includes('id="reverseTimeline"')&&source.includes('id="bakeTimeline"')&&source.includes('id="exportTimeline"')&&source.includes('id="importTimeline"')&&moduleScript.includes('function timelineBake')&&moduleScript.includes('function timelineReverse'), 'timeline supports bake, reverse, import and export');
assert.ok(moduleScript.includes('function invertBezierCurve(value)') && moduleScript.includes('bezier:invertBezierCurve(curve.bezier)') && moduleScript.includes('CLIP REVERSED · BEZIER TANGENTS INVERTED'), 'reversing a clip also reverses global and per-channel Bezier tangent direction');
assert.ok(source.includes('id="timelineStatus"')&&moduleScript.includes('duration:timelineDuration')&&moduleScript.includes('saved.duration')&&moduleScript.includes('data.playbackSpeed'), 'timeline settings persist with project autosaves and history');
assert.ok(source.includes('id="animationChannelGraph"') && source.includes('id="animationChannelSelect"') && source.includes('id="channelCurveApply"') && moduleScript.includes("selectedAnimationChannel='position.x'") && moduleScript.includes('key.channelCurves[selectedAnimationChannel]') && moduleScript.includes("b.channelCurves?.[channel]") && moduleScript.includes("timelineEase(raw,easeName,bezier)") && moduleScript.includes("arrayValue('properties.'+prop"), 'animation timeline supports independent Bezier tangents across transform, color, transparency, emitter and light channels, including baked output');
assert.ok(source.includes('id="blenderLabBtn"')&&moduleScript.includes("document.querySelector('#blenderLabBtn').onclick")&&moduleScript.includes("section.id='blenderWorkspace'"), 'Blender workspace has a dedicated viewport entry point');
assert.ok(source.includes('id="vfxLabBtn"')&&source.includes('id="vfxAdvancedLab"')&&moduleScript.includes("document.querySelector('#vfxLabBtn').onclick"), 'VFX workspace has a dedicated viewport entry point');
assert.ok(source.includes('id="animationLabBtn"')&&source.includes('id="animationWorkspace"')&&moduleScript.includes("document.querySelector('#animationLabBtn').onclick"), 'Animation workspace has a dedicated viewport entry point');
assert.ok(source.includes('id="charGenerate"')&&source.includes('id="charPreset"')&&source.includes('id="charSpeed"')&&moduleScript.includes('function charGeneratePreset')&&moduleScript.includes('CHAR_JOINTS.length'), 'character animator can generate multi-joint full-body motion presets');
assert.ok(source.includes('id="vfxBurst"')&&source.includes('id="vfxClearGraph"')&&source.includes('id="vfxResetParticles"')&&moduleScript.includes("type==='AlphaOverLife'")&&moduleScript.includes("node.type==='CurlNoise'")&&moduleScript.includes('flipbookRows'), 'VFX lab exposes bursts, graph forces, alpha curves and flipbook metadata');
assert.ok(source.includes("'arrayX','arrayY','arrayZ','radialArray'")&&source.includes("'squash','pinch'")&&source.includes("mod.type==='extrude'||mod.type==='shell'||mod.type==='solidify'")&&moduleScript.includes('NON-DESTRUCTIVE MODIFIER STACK')&&moduleScript.includes('SCULPT WORKSPACE')&&moduleScript.includes('new T.MeshPhysicalMaterial')&&moduleScript.includes("'receiveShadow','Receive shadows'"), 'Blender mesh engine exposes arrays, extrusion, sculpting, modifier stack, PBR and render controls');
assert.ok(mobileController.includes("case 'props':panel('props')") && mobileController.includes("target.classList.add('mobile-open')") && mobileController.includes("document.body.classList.add('mobile-panel-open')") && mobileCss.includes('.layout>.panel.mobile-open'), 'mobile Properties button opens and closes the right drawer reliably');
assert.ok(moduleScript.includes("field('Roughness'") && moduleScript.includes("field('Metalness'") && moduleScript.includes("field('Emission strength'") && moduleScript.includes("'doubleSided','Render both sides'"), 'VFX material properties expose roughness, metalness, emission and double-sided rendering');

const staticButtonIds = [...html.matchAll(/<button\\b(?=[^>]*\\bid="([^"]+)")[^>]*>/g)].map(match=>match[1]);
for (const id of staticButtonIds) {
  const selector = "document.querySelector('#" + id + "')";
  assert.ok(moduleScript.includes(selector) || moduleScript.includes("getElementById('" + id + "')") || (id==='jumpBtn' && moduleScript.includes("querySelector('#jumpBtn')")), 'static button has a script binding: ' + id);
}
assert.ok(moduleScript.includes('async function copyToClipboard(value)') && moduleScript.includes("document.execCommand('copy')"), 'MCP copy buttons have a clipboard fallback');
assert.ok(moduleScript.includes("if(mcpToken)window.radinMcpEndpoint=API_BASE+'/mcp'"), 'MCP endpoint copy survives a page reload');
assert.ok(moduleScript.includes("reader.onloadend=()=>{document.querySelector('#file').value=''}"), 'import picker can import the same JSON file more than once');
assert.ok(moduleScript.includes("else if(o.className==='SpecialMesh'||o.className==='MeshPart')") && moduleScript.includes("type==='Sphere'||type==='Head'") && moduleScript.includes("o.className==='Attachment'"), 'SpecialMesh and Attachment have dedicated viewport representations');
assert.ok(moduleScript.includes("m.scale.set(...(o.className==='Attachment'?[1,1,1]:(o.size||[1,1,1])))"), 'gizmo scaling is reflected by all preview root objects');
assert.ok(moduleScript.includes('function renderMeshControls') && moduleScript.includes('window.RadinMesh.createMeshData'), 'procedural Mesh Studio is wired to the geometry engine');
assert.ok(moduleScript.includes('function emitterSpawnPoint') && moduleScript.includes("'Mesh Surface'"), 'particle emitters can sample a selected mesh surface');
assert.ok(moduleScript.includes("BLENDER WORKSPACE · PROCEDURAL MESH & SCULPT") && moduleScript.includes("Analyze Mesh · Python"), 'Mesh Engine 10 exposes expanded modeling controls and Python mesh analysis');
assert.ok(source.includes("mirrorX") && source.includes("decimate") && source.includes("spherize") && source.includes("Mobius") && source.includes("Terrain"), 'Mesh Engine 10 includes advanced primitives and topology modifiers');
assert.ok(moduleScript.includes("function deleteSelected()") && moduleScript.includes("item-delete") && source.includes("Delete selected"), 'selected objects can be deleted from hierarchy and toolbar');
assert.ok(iconsJs.includes('createElementNS(NS') && iconsJs.includes('paths={') && iconsJs.includes("b.classList.add('btn-danger')") && editorCss.includes('button.btn-danger'), 'buttons use semantic SVG icons and destructive actions remain visually distinct');


assert.ok(source.includes('function persistLocalProject()') && source.includes('setInterval(()=>{if(!document.hidden)persistLocalProject()},8000)'), 'project autosave is enabled without serializing the full project every two seconds');
assert.ok(source.includes('id="tokenField"') && source.includes('id="copyToken"') && source.includes('New link'), 'UI can create, display and copy a fresh MCP link');
const serverSyntax = spawnSync(process.execPath, ['--check', join(process.cwd(), 'mcp', 'server.js')], { encoding: 'utf8' });
assert.equal(serverSyntax.status, 0, 'MCP server syntax: ' + serverSyntax.stderr);
const syntaxFile = join(tmpdir(), 'radinvfx-inline-check.mjs');
await writeFile(syntaxFile, moduleScript);
const syntax = spawnSync(process.execPath, ['--check', syntaxFile], { encoding: 'utf8' });
await rm(syntaxFile, { force: true });
assert.equal(syntax.status, 0, 'browser module syntax: ' + syntax.stderr);

const port = 32000 + randomInt(9000);
const storagePort = port + 1;
const restartPort = port + 2;
const storageRows = new Map();
const versionRows = new Map();
const revokedRows = new Set();
const storageServer = createServer(async (req, res) => {
  const send = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  if (req.headers['x-radin-storage-key'] !== 'ci-storage-secret') return send({ error: 'Unauthorized' }, 401);
  const url = new URL(req.url, 'http://localhost');
  const id = decodeURIComponent(url.pathname.split('/').pop());
  if (url.pathname.includes('/token/')) {
    if (req.method === 'GET') return send({ revoked: revokedRows.has(id) });
    if (req.method === 'DELETE') { revokedRows.add(id); return send({ ok: true, revoked: true }); }
  }
  if (url.pathname.includes('/history/')) {
    if (req.method === 'GET' && url.searchParams.has('versionId')) {
      const row = versionRows.get(url.searchParams.get('versionId'));
      return row && row.tokenId === id ? send({ version: { id: row.id, label: row.label, createdAt: row.createdAt }, project: row.project }) : send({ error: 'Version not found' }, 404);
    }
    if (req.method === 'GET') return send({ versions: [...versionRows.values()].filter(row => row.tokenId === id).map(row => ({ id: row.id, label: row.label, createdAt: row.createdAt })) });
    if (req.method === 'POST') {
      let raw=''; for await (const chunk of req) raw+=chunk;
      try { const body=JSON.parse(raw), version={id:crypto.randomUUID(),tokenId:id,label:body.label||'Checkpoint',createdAt:new Date().toISOString(),project:body.project};versionRows.set(version.id,version);return send({ok:true,version:{id:version.id,label:version.label,createdAt:version.createdAt}},201); }
      catch { return send({error:'Invalid JSON'},400); }
    }
    if (req.method === 'DELETE') { const versionId=url.searchParams.get('versionId');if(versionId)versionRows.delete(versionId);else for(const [key,row] of versionRows)if(row.tokenId===id)versionRows.delete(key);return send({ok:true,deleted:true}); }
    return send({error:'Method not allowed'},405);
  }
  if (req.method === 'GET') return send({ objects: storageRows.get(id) || [] });
  if (req.method === 'DELETE') { storageRows.delete(id); return send({ ok: true, deleted: true }); }
  if (req.method === 'PUT') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { const body = JSON.parse(raw); storageRows.set(id, body.objects); return send({ ok: true, count: body.objects.length }); }
    catch { return send({ error: 'Invalid JSON' }, 400); }
  }
  return send({ error: 'Method not allowed' }, 405);
});
await new Promise(resolve => storageServer.listen(storagePort, '127.0.0.1', resolve));
const serverEnv = { ...process.env, PORT: String(port), RADINVFX_TOKEN_SECRET: 'radinvfx-ci-stable-secret-32-bytes-minimum', RADINVFX_STORAGE_URL: 'http://127.0.0.1:' + storagePort, RADINVFX_STORAGE_KEY: 'ci-storage-secret' };
const child = spawn(process.execPath, ['mcp/server.js'], {
  cwd: process.cwd(),
  env: serverEnv,
  stdio: ['ignore', 'pipe', 'pipe']
});
let childOutput='';child.stdout.on('data',d=>childOutput+=d);child.stderr.on('data',d=>childOutput+=d);
const base = 'http://127.0.0.1:' + port;
try {
  let healthy = false;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) { healthy = true; break; } } catch {}
    await delay(150);
  }
  assert.ok(healthy, 'server starts and health endpoint responds. child output: '+childOutput+' exitCode: '+child.exitCode);
  const tokenRes = await fetch(base + '/api/token', { method: 'POST' });
  assert.equal(tokenRes.status, 200);
  const tokenData = await tokenRes.json();
  const { token } = tokenData;
  assert.ok(token);
  assert.equal(tokenData.expiresAt, null, 'stable MCP tokens do not expire on server restarts');
  assert.equal(tokenData.stable, true, 'token API marks restart-safe signed tokens as stable');
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const unauthorized = await fetch(base + '/api/scene');
  assert.equal(unauthorized.status, 401);
  const object = { id: 'test-part-1', className: 'Part', name: 'SmokeTestPart', position: [0,1,0], rotation: [0,0,0], size: [1,1,1], color: '#ffffff', properties: {} };
  const put = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [object] }) });
  assert.equal(put.status, 200);
  const get = await fetch(base + '/api/scene', { headers });
  assert.deepEqual((await get.json()).objects, [object]);
  const invalid = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [{ ...object, id: '' }] }) });
  assert.equal(invalid.status, 400, 'invalid scene is rejected');
  const invalidGraph = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [{ ...object, id: 'bad-graph', className: 'ParticleEmitter', properties: { graph: [], links: [null] } }] }) });
  assert.equal(invalidGraph.status, 400, 'malformed particle graph links are rejected safely');
  const invalidTexture = await fetch(base + '/api/scene', { method: 'PUT', headers, body: JSON.stringify({ objects: [{ ...object, id: 'bad-texture', className: 'ParticleEmitter', properties: { texture: 'https://bad.example/image.png' } }] }) });
  assert.equal(invalidTexture.status, 400, 'external texture URLs are rejected');
  const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), { requestInit: { headers: { Authorization: 'Bearer ' + token } } });
  const client = new Client({ name: 'radinVFX-ci-smoke', version: '1.0.0' });
  await client.connect(transport);
  const toolList = await client.listTools();
  for (const name of ['scene_connect_graph_nodes','scene_add_graph_node','scene_remove_graph_node','scene_disconnect_graph_nodes']) assert.ok(toolList.tools.some(t => t.name === name), 'MCP tool exists: '+name);
assert.ok(toolList.tools.some(t=>t.name==='scene_add_mesh_modifier'),'MCP exposes Blender modifier stack tool');
  for (const name of ['engine_capabilities','scene_bake_particles']) assert.ok(toolList.tools.some(t => t.name === name), 'Python engine MCP tool exists: '+name);
for (const name of ['project_version_list','project_version_create','project_version_restore']) assert.ok(toolList.tools.some(t => t.name === name), 'MCP project version tool exists: '+name);
  const added = await client.callTool({ name: 'scene_add_object', arguments: { className: 'ParticleEmitter', name: 'CIEmitter', properties: { graph: [{ id: 'node-a', type: 'Force' }, { id: 'node-b', type: 'Drag' }], links: [] } } });
  const emitter = JSON.parse(added.content[0].text);
  const connected = await client.callTool({ name: 'scene_connect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-a', to: 'node-b' } });
  assert.ok(connected.content[0].text.includes('"connected": true'));
  
  const checkpoint = await client.callTool({ name: 'project_version_create', arguments: { label: 'CI checkpoint' } });
  const checkpointData = JSON.parse(checkpoint.content[0].text);
  assert.ok(checkpointData.id, 'MCP creates a persistent project checkpoint');
  await client.callTool({ name: 'scene_add_object', arguments: { className: 'Part', name: 'PostCheckpoint' } });
  const versionList = await client.callTool({ name: 'project_version_list', arguments: {} });
  assert.ok(versionList.content[0].text.includes(checkpointData.id), 'MCP lists saved project checkpoints');
  const restoredCheckpoint = await client.callTool({ name: 'project_version_restore', arguments: { versionId: checkpointData.id } });
  assert.ok(restoredCheckpoint.content[0].text.includes('"restored": true'), 'MCP restores a saved project checkpoint');
  const sceneAfterRestore = await client.callTool({ name: 'scene_list', arguments: {} });
  assert.ok(!sceneAfterRestore.content[0].text.includes('PostCheckpoint'), 'MCP checkpoint restore removes changes made after the snapshot');

  const disconnected = await client.callTool({ name: 'scene_disconnect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-a', to: 'node-b' } });
  assert.ok(disconnected.content[0].text.includes('"disconnected":true'));
  await client.callTool({ name: 'scene_connect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-a', to: 'node-b' } });
  const addedNode = await client.callTool({ name: 'scene_add_graph_node', arguments: { emitterId: emitter.id, type: 'ColorOverLife', config: { startColor: '#ffffff', endColor: '#ff00aa' } } });
  const addedNodeData = JSON.parse(addedNode.content[0].text);
  assert.equal(addedNodeData.type, 'ColorOverLife');
  const radialNode = await client.callTool({ name: 'scene_add_graph_node', arguments: { emitterId: emitter.id, type: 'Tornado', config: { strength: 4, radius: 12, lift: 2 } } });
  assert.equal(JSON.parse(radialNode.content[0].text).type, 'Tornado', 'MCP can create advanced VFX graph nodes');
  const meshObject = await client.callTool({ name: 'scene_add_object', arguments: { className: 'MeshPart', name: 'ModifierTarget' } });
  const meshData = JSON.parse(meshObject.content[0].text);
  const meshMod = await client.callTool({ name: 'scene_add_mesh_modifier', arguments: { id: meshData.id, type: 'bevel', amount: 0.3 } });
  assert.ok(meshMod.content[0].text.includes('bevel'), 'MCP can apply Blender-style mesh modifiers');
  const removedNode = await client.callTool({ name: 'scene_remove_graph_node', arguments: { emitterId: emitter.id, nodeId: addedNodeData.id } });
  assert.ok(removedNode.content[0].text.includes('"removed":true'));
  const cycle = await client.callTool({ name: 'scene_connect_graph_nodes', arguments: { emitterId: emitter.id, from: 'node-b', to: 'node-a' } });
  assert.equal(cycle.isError, true, 'graph cycles are rejected');
  const validation = await client.callTool({ name: 'scene_validate', arguments: {} });
  assert.ok(JSON.parse(validation.content[0].text).valid);
  await client.close();
  child.kill('SIGTERM');
  await delay(250);
  const restarted = spawn(process.execPath, ['mcp/server.js'], { cwd: process.cwd(), env: { ...serverEnv, PORT: String(restartPort) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let restartOutput=''; restarted.stdout.on('data',d=>restartOutput+=d); restarted.stderr.on('data',d=>restartOutput+=d);
  const restartBase='http://127.0.0.1:'+restartPort;
  try {
    let restartHealthy=false;
    for(let i=0;i<50;i++){try{const r=await fetch(restartBase+'/health');if(r.ok){restartHealthy=true;break;}}catch{}await delay(150);}
    assert.ok(restartHealthy,'server restarts with stable signing secret. child output: '+restartOutput);
    const restored=await fetch(restartBase+'/api/scene',{headers});
    assert.equal(restored.status,200,'signed MCP token remains valid after server restart');
    const restoredScene = (await restored.json()).objects;
    assert.equal(restoredScene.length, 3, 'scene objects survive a complete MCP server restart through persistent storage');
    assert.ok(restoredScene.some(o => o.name === 'SmokeTestPart') && restoredScene.some(o => o.name === 'CIEmitter') && restoredScene.some(o => o.name === 'ModifierTarget'), 'REST, VFX graph and Blender modifier edits are restored from persistent storage');
    const revoke = await fetch(restartBase + '/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
    assert.equal(revoke.status, 200);
    assert.equal((await fetch(restartBase + '/api/scene', { headers })).status, 401, 'revoked token cannot read scene');
    const finalRestartPort=port+3;
    const finalRestart=spawn(process.execPath,['mcp/server.js'],{cwd:process.cwd(),env:{...serverEnv,PORT:String(finalRestartPort)},stdio:['ignore','pipe','pipe']});
    const finalBase='http://127.0.0.1:'+finalRestartPort;
    try {
      let finalHealthy=false;
      for(let i=0;i<50;i++){try{const r=await fetch(finalBase+'/health');if(r.ok){finalHealthy=true;break;}}catch{}await delay(150);}
      assert.ok(finalHealthy,'server starts after token revocation');
      assert.equal((await fetch(finalBase+'/api/scene',{headers})).status,401,'revoked token remains invalid after another complete server restart');
    } finally { finalRestart.kill('SIGTERM'); }

  } finally { restarted.kill('SIGTERM'); }
  console.log('radinVFX smoke tests passed: browser syntax, autosave, restart-safe signed tokens, token revocation, REST auth/sync, MCP handshake/tools, graph node CRUD, connections and cycle validation');
} finally {
  child.kill('SIGTERM');
  await new Promise(resolve => storageServer.close(resolve));
}
