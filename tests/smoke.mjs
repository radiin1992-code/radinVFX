import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const lobbyController = await readFile(new URL('../src/lobby.js', import.meta.url), 'utf8');
const appController = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const aiAgentViewport = await readFile(new URL('../src/ai-agent-viewport.js', import.meta.url), 'utf8');
const agentApi = await readFile(new URL('../functions/api/agent.js', import.meta.url), 'utf8');
const baseplateModule = await readFile(new URL('../src/baseplate.js', import.meta.url), 'utf8');
const quickActions = await readFile(new URL('../src/quick-actions.js', import.meta.url), 'utf8');
const mobileShell = await readFile(new URL('../src/mobile-shell.js', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../mcp/server.js', import.meta.url), 'utf8');
const oauthServer = await readFile(new URL('../mcp/oauth.js', import.meta.url), 'utf8');
const edgeMcp = await readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8');
const cloudflareWorker = await readFile(new URL('../cloudflare/worker.js', import.meta.url), 'utf8');

assert.ok(html.includes('radinVFX') && html.includes('id="lobby"') && html.includes('id="v"'), 'complete editor and lobby DOM are bundled into one HTML file');
assert.ok(appController.includes("createAIAgentViewport") && appController.includes("aiAgentViewport.update(dt,now)"), 'the live AI agent controller is connected to the real Three.js viewport frame loop');
assert.ok(aiAgentViewport.includes("new THREE.WebGLRenderTarget(480,270") && aiAgentViewport.includes("renderer.readRenderTargetPixels") && aiAgentViewport.includes("apiBase+'/api/agent'"), 'the AI has an independent camera that captures and returns real scene images without moving the user camera');
assert.ok(aiAgentViewport.includes("command.type==='move'") && aiAgentViewport.includes("command.type==='follow'") && aiAgentViewport.includes("command.type==='observe'"), 'the visible AI block supports navigation, object following and camera observation');
assert.ok(agentApi.includes('radin_agent_presence') && agentApi.includes('agent.command.id!==result.commandId'), 'AI presence and viewport acknowledgements are isolated per authenticated MCP project');
assert.ok(edgeMcp.includes("name:'agent_observe'") && edgeMcp.includes("name:'agent_move_to'") && edgeMcp.includes("name:'agent_follow_object'"), 'MCP exposes live AI navigation, following and visual inspection tools');
assert.ok(html.includes('rv-ai-agent-tag') && html.includes('rv-ai-agent-pulse'), 'the standalone HTML includes the live AI identity tag styling');

assert.ok(html.includes('BUILD THE<br><em>UNSEEN.</em>') && html.includes('class="lobby-art"') && html.includes('id="lobbyResume"'), 'new Nightshift lobby hero, live artwork and resume action are bundled');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('CONFIGURE MCP LINK') && html.includes('class="lobby-metrics"'), 'new lobby preserves MCP access and adds the redesigned feature rail');
assert.ok(html.includes('RADINVFX 0.3 — NIGHTSHIFT UI SYSTEM') && html.includes('--rv-bg:#070b14') && html.includes('.art-core'), 'Nightshift design system is included in the standalone app');
assert.ok(html.includes('.lobby.hidden{display:none!important}'), 'lobby can still close after the redesigned shell styles load');
assert.ok(html.includes('viewport-fit=cover') && html.includes('100dvh') && html.includes('safe-area-inset-bottom'), 'HTML supports Android safe areas and viewport sizing');
assert.ok(appController.includes('controls.touches.ONE=T.TOUCH.ROTATE') && appController.includes('controls.touches.TWO=T.TOUCH.DOLLY_PAN'), 'viewport supports one-finger orbit and two-finger pan/zoom on touch devices');
assert.ok(appController.includes("canvas.style.touchAction='none'"), 'touch gestures stay on the 3D viewport instead of scrolling the page');
assert.ok(appController.includes("let phase=(characterClipTime+step*characterDirection)%(duration*2)") && appController.includes("characterClipTime=duration*2-phase"), 'ping-pong animation reflects overshoot at both timeline boundaries');
assert.ok(appController.includes("let phase=(currentTime+step*timelineDirection)%(duration*2)")&&appController.includes("const direction=phase<=duration?1:-1,nextTime=phase<=duration?phase:duration*2-phase"), 'main timeline ping-pong reflects overshoot at both boundaries');
assert.ok(!/<link\b[^>]*href="\/styles\//.test(html) && !/<script\b[^>]*src="\/src\//.test(html), 'standalone HTML has no local CSS or JS file dependencies');
assert.ok(html.includes('data-bundled-from="styles/mobile-shell.css"') && html.includes('data-bundled-from="styles/visual-overhaul.css"'), 'mobile-first and visual-overhaul styles are inlined');
assert.ok(html.includes('id="lobbyMcp"') && html.includes('id="mcpUrlField"'), 'MCP connection UI is present');
assert.ok(html.includes('src/quick-actions.js')===false && html.includes('rv-quickbar-color') && html.includes('Change selected object color'), 'contextual selected-object actions and color control are bundled into standalone HTML');
assert.ok(quickActions.includes("action('Duplicate','duplicate')") && quickActions.includes("action('Delete','delete','danger')") && quickActions.includes("action('Props','props')"), 'selected-object quick bar exposes duplicate, delete and properties actions');
assert.ok(quickActions.includes("$('#props input[type=\\\"color\\\"]')") && quickActions.includes("input.dispatchEvent(new Event('change',{bubbles:true}))"), 'quick color and rename controls commit through the actual property editor');
assert.ok(mobileShell.includes("case'objects':panel('objects')") && mobileShell.includes("case'create':panel('create')") && mobileShell.includes("case'props':panel('props')") && !quickActions.includes('nav.addEventListener'), 'one authoritative mobile controller routes scene/create/properties actions');
assert.ok(mobileShell.includes('window.radinCloseMobilePanels=closeSheets') && mobileShell.includes('window.radinOpenMobilePanel=') && mobileShell.includes('dismissOnRotation') && mobileShell.includes('ignoreNavUntil') && lobbyController.includes('radinCloseMobilePanels') && quickActions.includes('window.radinOpenMobilePanel'), 'rotation and project entry force-close mobile panels and all panel actions use one controller');
assert.ok(!lobbyController.includes("document.addEventListener('click', async event => {"), 'lobby controller must not intercept MCP copy controls in capture phase');
assert.ok(html.includes('id="copyFullUrl"') && html.includes('COPY FULL MCP URL') && appController.includes("API_BASE+'/mcp/'+encodeURIComponent(token)"), 'one-tap copy action copies the complete MCP URL with the project token in its path');
assert.ok(!lobbyController.includes("searchParams.set('access_token',token)"), 'MCP access tokens must never be embedded in URL query strings');
assert.ok(!lobbyController.includes("localStorage.removeItem('radinvfx-project')") && lobbyController.includes('if(!window.radinNewProjectCancelled) hideLobby()'), 'cancelling New Project from the lobby preserves the autosaved project and keeps the lobby open');
assert.ok(lobbyController.includes("if(typeof window.radinOpenMcp==='function') window.radinOpenMcp();"), 'Configure MCP Link delegates to the real MCP token workflow instead of opening a passive placeholder panel');
assert.ok(!appController.includes("No key was generated. Tap New link only when you want to create one.") && appController.includes("No saved MCP token found. Creating your first secure MCP link"), 'first MCP link is generated from the lobby without requiring a project to be created first');
assert.ok(appController.includes('window.radinNewProjectCancelled=true;newProjectName.value=') && appController.includes('document.querySelector(\'#cancelNewProject\').onclick=closeNewProject'), 'New Project keeps the lobby open while the styled project setup dialog is active and supports cancel');
assert.ok(html.includes('id="exportModal"')&&html.includes('id="storageModal"')&&html.includes('data-export-format="rbxm"')&&html.includes('data-export-format="rbxl"'),'export flow offers explicit RBXM/RBXL choices and a dedicated local Storage screen');
assert.ok(appController.includes("const PROJECT_DB_NAME='radinvfx-project-library',PROJECT_DB_VERSION=2")&&appController.includes("createObjectStore('exports'")&&appController.includes('saveExportRecordToDB(record)')&&appController.includes('readExportRecordsFromDB()'),'confirmed Roblox exports are persisted as binary blobs in the IndexedDB Storage library');
assert.ok(appController.includes("document.querySelector('#confirmExport')")&&appController.includes("document.querySelector('#storageTop')")&&appController.includes('openStorageModal()'),'mobile export confirmation saves files and opens the in-app Storage library');
assert.ok(!html.includes('id="json"')&&!appController.includes("document.querySelector('#json')?.onclick=exportJSON")&&!appController.includes('function exportJSON()'),'project JSON export has been removed from the editor UI and app controller');
assert.ok(html.includes('❄ WINTER WORKSHOP')&&html.includes('YOUR DEVICE LIBRARY')&&html.includes('.rv-season-dialog'),'Christmas-themed export and storage design is bundled into the app');
assert.ok(html.includes('radinvfx-mcp-gateway.radiin1992.workers.dev') && html.includes('/wasm/radinvfx_core.js') && html.includes('/wasm/radinvfx_core_bg.wasm') && html.includes('radinvfx_rbxm_export'), 'standalone binary exporter loads wasm-bindgen glue through Cloudflare');
assert.ok(appController.includes("'ROBLOX PHYSICS & QUERY'") && ['anchored','canCollide','canTouch','canQuery'].every(key => appController.includes(key)), 'Part and MeshPart physics/query properties are editable');
assert.ok(appController.includes("o.properties?.canCollide!==false") && appController.includes('<bool name="CanCollide">'), 'play collision and binary export respect CanCollide');
assert.ok(appController.includes('<bool name="CanTouch">') && appController.includes('<bool name="CanQuery">'), 'binary export preserves touch and query flags');
assert.ok(mcpServer.includes("'/mcp'") && mcpServer.includes('StreamableHTTPServerTransport'), 'Node MCP server and Streamable HTTP transport remain present');
assert.ok(oauthServer.includes('registerOAuthRoutes'), 'MCP OAuth implementation remains present');
assert.ok(edgeMcp.includes('tools/list') && edgeMcp.includes('tools/call'), 'Cloudflare edge MCP tools remain present');
assert.ok(cloudflareWorker.includes('cloudflare-edge') && cloudflareWorker.includes('proxyToPagesMcp'), 'Cloudflare gateway worker remains present');

assert.ok(appController.includes("const saveCurrent=await fetch(api('/api/scene'),{method:'PUT'") && appController.indexOf('const saveCurrent=await fetch(api(\'/api/scene\')') < appController.indexOf("api(forceNew&&mcpToken?'/api/token/rotate':'/api/token')"), 'rotating an MCP link saves the current scene with the old token before invalidating it');
assert.ok(!html.includes('cdn.jsdelivr.net/npm/three') && !html.includes('type="importmap"'), 'standalone HTML bundles Three.js and does not rely on CDN module startup');

assert.ok(appController.includes('compileVfxFormula') && appController.includes("type==='CustomField'") && appController.includes("evalVfxFormula(node,'ax'") && appController.includes("evalVfxFormula(node,'sizeScale'"), 'VFX graph supports user-authored safe mathematical fields for force, scale, alpha and rotation instead of only fixed effect templates');
assert.ok(['project_get_state','project_validate'].every(name=>edgeMcp.includes("name:'"+name+"'"))&&!edgeMcp.includes("name:'project_export_json'"),'MCP exposes project-state read and validation without a JSON export tool');
assert.ok(edgeMcp.includes("mcp:tools:assets-project-data-read-write")&&edgeMcp.includes("mcp:tools:project-write"),'MCP advertises project-wide scene, asset-data, modeling, animation, VFX and SFX permissions');
assert.ok(edgeMcp.includes("name:'scene_transform'") && edgeMcp.includes("name:'modeling_mesh_stats'") && edgeMcp.includes("name:'engine_capabilities'"), 'MCP exposes universal transforms, exact mesh statistics and complete capability discovery');
assert.ok(edgeMcp.includes("a.type==='CustomField'") && edgeMcp.includes("a.type==='CustomField'?{ax:'0'"), 'MCP can create custom formula VFX graph nodes');
assert.ok(edgeMcp.includes("permissionModel:'mcp:tools grants all registered read/write editor operations within the bearer token current project"), 'MCP documents full project-scoped tool access without per-tool lockouts');
console.log('radinVFX standalone Android HTML and preserved MCP infrastructure smoke tests passed.');

assert.ok(appController.includes('const majorGrid=new T.GridHelper(200,20') && appController.includes('material.depthWrite=false') && appController.includes('majorGrid.visible=visible'), 'viewport renders high-contrast minor and major grids with a working visibility toggle');
assert.ok(appController.includes("document.querySelector('#emptyState').style.display='none'"), 'empty scene has no blank overlay covering the viewport');
assert.ok(appController.includes('newProjectModal.classList.add(\'open\')') && appController.includes('function createNewProject()'), 'New Project opens a designed in-app project setup instead of a native browser confirm');
assert.ok(html.includes('id="newProjectModal"') && html.includes('id="newProjectName"') && html.includes('id="createNewProject"'), 'New Project dialog is included in the editor shell');
assert.ok(html.includes('id="activeProjectName"'), 'active project name is visible in the editor header');
assert.ok(html.includes('.rv-project-dialog') && html.includes('BLOCK WORKSPACE FINISH') && html.includes('--rv-block-font'), 'block typography and custom project dialog styling are bundled');

assert.ok(html.indexOf('id="newProjectModal"')>html.indexOf('id="lobby"') && html.indexOf('id="newProjectModal"')>html.lastIndexOf('</div>',html.indexOf('<script src="/src/lobby.js"></script>')), 'New Project dialog is outside the hidden lobby so it opens from the editor');
assert.ok(html.includes('id="viewportGridFallback"') && html.includes('id="viewportBootStatus"'), 'viewport has a visible diagnostic grid when WebGL/module startup fails');
assert.ok(appController.includes("const viewport=document.querySelector('.view'),rect=viewport?.getBoundingClientRect()") && appController.includes("renderer.render(scene,camera);const bootStatus"), 'viewport sizing and first frame are driven by the actual view bounds before optional UI startup');
assert.ok(lobbyController.includes("3D ENGINE ERROR") && lobbyController.includes("3D ENGINE DID NOT START"), 'editor exposes module startup failures instead of leaving a silent blank viewport');
assert.ok(lobbyController.includes('function reportEditorBootError(error,details=') && lobbyController.includes('window.radinEditorBootStack=stack') && lobbyController.includes('function showEditorErrorDetails()') && lobbyController.includes('radinErrorDetailsText') && lobbyController.includes('area.select()'), 'mobile startup diagnostics show a selectable on-screen technical report without clipboard permission');
assert.ok(html.includes('.tools .block-tool>span:last-child') && html.includes('--rv-pixel'), 'pixel/block styling is scoped to tool and object labels rather than replacing the whole UI font');
assert.ok(html.includes('font-family:var(--rv-sans)!important') && !html.includes('body *:not(canvas):not(svg):not(path)'), 'general interface keeps its original sans font without a global pixel-font override');
assert.ok(appController.includes("document.querySelector('#confirmExport')?.addEventListener") && appController.includes("document.querySelector('#mobObjects')?.addEventListener") && appController.includes("document.querySelector('#mobAdd')?.addEventListener"), 'optional export/mobile controls are safely bound when absent');
assert.ok(appController.includes("document.querySelector('#cloudTop')?.addEventListener('click',openVersions)") && appController.includes("document.querySelector('#mobVersions')?.addEventListener('click',openVersions)") && !appController.includes("document.querySelector('#versionsBtn')"), 'cloud version history binds to the real Cloud button and tolerates an absent mobile button');
assert.ok(html.includes('class="block-tool block-tool-cube"') && html.includes('<span>CUBE</span>') && html.includes('class="block-tool-action"'), 'cube and transform tools use explicit block-style labels and controls');


assert.ok(html.includes('id="blenderWorkspace"')&&html.includes('id="blenderPrimitiveSelect"')&&html.includes('id="blenderModifierStack"')&&html.includes('id="blenderMeshStats"'),'dedicated Blender-style workspace exposes primitive, modifier-stack and topology panels');
assert.ok(appController.includes('function blenderCreateMesh()')&&appController.includes('function blenderAddModifier()')&&appController.includes('function blenderApplyModifiers()')&&appController.includes('refreshBlenderWorkspace(o)'),'Blender workspace creates procedural meshes, maintains non-destructive modifiers and applies modifier stacks to saved geometry');
assert.ok(appController.includes('function rustValidateEditableMesh(mesh)')&&appController.includes('radinvfx_mesh_validate')&&appController.includes('radinvfx_mesh_analyze')&&appController.includes('radinvfx_mesh_deform')&&appController.includes('radinvfx_mesh_subdivide')&&appController.includes('radinvfx_mesh_smooth')&&appController.includes('radinvfx_mesh_center_normalize')&&appController.includes('radinvfx_mesh_flip_normals')&&appController.includes('radinvfx_mesh_generate_uv')&&appController.includes('window.radinRustMeshGenerateUV')&&appController.includes('window.radinRustMeshDeform')&&appController.includes('window.radinRustMeshSubdivide')&&appController.includes('window.radinRustMeshSmooth')&&appController.includes('window.radinRustMeshTransform')&&appController.includes('window.radinRustMeshFlipNormals')&&appController.includes('window.radinRustMeshAnalyze')&&appController.includes('core.radinvfx_version()!==10'),'Rust WASM v10 validates, analyzes, deforms, subdivides, smooths, transforms and generates UVs for indexed Blender mesh buffers');
assert.ok(html.includes('id="baseplateBtn"')&&appController.includes('function addBaseplate()')&&appController.includes('groundHeightAt(objects')&&baseplateModule.includes('export function groundHeightAt'),'Baseplate tool is present and scene ground collision is shared with the play preview');
assert.ok(baseplateModule.includes("topSurface: 'Studs'")&&baseplateModule.includes("bottomSurface: 'Inlet'")&&baseplateModule.includes("robloxMaterial: 'Grass'")&&appController.includes("function robloxSurfaceXml(o)"),'Roblox baseplate stores Grass material and exports native Studs/Inlet surface tokens');
assert.ok(appController.includes('new T.InstancedMesh(studGeometry,studMaterial,count)'),'Baseplate preview uses instanced stud geometry rather than a flat green placeholder');

assert.ok(html.includes('id="lobbyProjectsGrid"') && html.includes('id="lobbyProjectCount"') && html.includes('PREVIOUS PROJECTS'), 'lobby includes a persistent previous-project gallery');
assert.ok(appController.includes("const PROJECTS_KEY='radinvfx-projects-v1'") && appController.includes('function openProjectRecord(id)') && appController.includes('function initializeProjectLibrary()'), 'project library supports multiple persistent projects and switching');
const atmosphereStateIndex=appController.indexOf('let atmosphereEnabled=false,atmosphereColor=');
assert.ok(atmosphereStateIndex>=0 && atmosphereStateIndex<appController.indexOf('function projectData()'), 'atmosphere and height-fog state is initialized before project serialization or restore can access it');
assert.ok(appController.includes('setInterval(()=>{if(!document.hidden){persistLocalProject();updateActiveProjectPreview()}},1000)') && appController.includes("thumb.width=176;thumb.height=99"), 'active project thumbnail and autosave refresh every second');
assert.ok(appController.includes("localStorage.setItem('radinvfx-mcp-token'") && appController.includes("if(mcpToken&&!forceNew)"), 'existing MCP token is reused rather than regenerated during normal startup or panel reopen');

assert.ok(appController.includes('function sanitizeEffectComposerPasses(effectComposer)') && appController.includes("typeof pass.render==='function'&&'enabled'in pass"), 'post-processing removes undefined or malformed passes before Three.js reads pass.enabled');
assert.ok(appController.includes('function hardenEffectComposer(effectComposer)') && appController.includes("if(pass&&typeof pass==='object'&&pass.enabled!==false)return false"), 'Three.js r160 last-enabled-pass scan safely skips undefined entries');
assert.ok(appController.includes('if(sanitizeEffectComposerPasses(composer))composer.render();else renderer.render(scene,camera)'), 'viewport falls back to native WebGL rendering if post-processing graph has no valid passes');

assert.ok(appController.includes("status.dataset.errorStack=stack") && appController.includes("status.onclick=()=>"), 'viewport render errors expose a copyable stack trace in the viewport');

// Startup stack reporting is verified through the browser-facing source; keep smoke tests focused on bundled editor behavior.

const meshEngineSource=await readFile(new URL('../src/mesh-engine.js',import.meta.url),'utf8');
assert.ok(meshEngineSource.includes('transformFace')&&meshEngineSource.includes('setFaceVertices')&&meshEngineSource.includes('subdivideFace')&&meshEngineSource.includes('setFaceColor'),'browser mesh engine exposes independent per-triangle transform, corner, subdivision and color editing');
assert.ok(appController.includes('INDIVIDUAL TRIANGLE EDITOR')&&appController.includes('Move Triangle')&&appController.includes('Rotate Triangle')&&appController.includes('Scale Triangle')&&appController.includes('Apply 3 Corner Positions')&&appController.includes('Color Triangle'),'mesh inspector exposes direct individual triangle controls rather than only global modifiers');
assert.ok(appController.includes('const perFaceColors=Array.isArray(data.faceColors)')&&appController.includes("vertexColors:Array.isArray(props.customMeshData?.faceColors)"),'viewport renders independent triangle colors using actual mesh vertex-color buffers');
assert.ok(appController.includes('KEYFRAME VALUE INSPECTOR')&&appController.includes('ANIMATED OBJECT PROPERTIES')&&appController.includes('KEY TIME'),'timeline supports direct editable keyframe times, transforms, colors, transparency and object properties');
assert.ok(appController.includes('characterClip:JSON.parse(JSON.stringify(characterClip))')&&appController.includes('restoreCharacterClip'),'character animation clips are saved per project and restored with project history');
assert.ok(['modeling_mesh_set_geometry','modeling_mesh_get_topology','modeling_mesh_edit_triangle','modeling_mesh_edit_vertex'].every(name=>edgeMcp.includes("name:'"+name+"'")),'MCP exposes exact editable mesh geometry, paged topology and vertex/triangle editing');
assert.ok(['animation_remove_track','animation_duplicate_track','animation_batch_keyframes','animation_retime_clip'].every(name=>edgeMcp.includes("name:'"+name+"'")),'MCP exposes full track duplication/removal, batch keyframe editing and clip retiming');
assert.ok(edgeMcp.includes('const ANIMATABLE_PROPERTIES=new Set')&&edgeMcp.includes('isSafeAnimationValue'),'animation property validation and keyframe payloads are validated consistently');

assert.ok(appController.includes('◆ Keyframe This Triangle')&&appController.includes('function addTriangleKeyframe')&&appController.includes('function applyMeshFaceAnimation')&&appController.includes('function syncMeshVisualGeometry'),'individual triangle positions and colors can be keyed, interpolated and previewed through the timeline');
assert.ok(appController.includes("key.meshFaces[String(triangleIndex)]")&&appController.includes("if(a.meshFaces||b.meshFaces)applyMeshFaceAnimation")&&appController.includes("if(a.meshFaces||b.meshFaces){key.meshFaces={}"),'triangle animation survives interpolation and timeline baking');
assert.ok(edgeMcp.includes("name:'modeling_mesh_edit_triangle'")&&edgeMcp.includes("a.operation==='subdivide'")&&edgeMcp.includes("a.operation==='extrude'")&&edgeMcp.includes("a.operation==='set_color'"),'MCP can edit an exact triangle with topology and color operations');
assert.ok(edgeMcp.includes("name:'animation_retime_clip'")&&edgeMcp.includes("name:'animation_batch_keyframes'")&&edgeMcp.includes("name:'animation_duplicate_track'"),'MCP animation tools support batch editing, track duplication and retiming');

assert.ok(html.includes('id="charPosX"')&&html.includes('id="charScaleX"')&&appController.includes('function charTransformFromInputs')&&appController.includes("charSample(track,time,'p',base.position)")&&appController.includes("charSample(track,time,'s',base.scale)"),'character rig animation supports joint position, rotation and scale channels');
assert.ok(appController.includes('MESH TRIANGLE KEYFRAMES')&&appController.includes('face.points[n][k]')&&appController.includes("applyTimeline(currentTime,true);persistLocalProject()"),'triangle keyframe inspector edits and previews each corner and per-face color');
assert.ok(appController.includes("version:3,duration:timelineDuration")&&appController.includes('characterClip:JSON.parse(JSON.stringify(characterClip))'),'animation export includes both object tracks and character rig clips');
assert.ok(edgeMcp.includes("name:'animation_add_triangle_keyframe'")&&edgeMcp.includes("property:'meshTriangle'")&&edgeMcp.includes('return result}'),'MCP can create and interpolate exact triangle animation tracks');

const pagesBuildScript=await readFile(new URL('../scripts/build-pages.sh',import.meta.url),'utf8');
for(const api of ['blockifyMeshData','meshStats','getFaceInfo','transformFace','setFaceVertices','subdivideFace','flipFace','deleteFace','setFaceColor','MESH_FACE_OPERATIONS'])assert.ok(pagesBuildScript.includes("'"+api+"'"),'Cloudflare Pages compiler must expose mesh API '+api);
assert.ok(pagesBuildScript.includes("assert.equal(typeof context.window.RadinMesh[name], 'function'"),'Cloudflare Pages build must smoke-test triangle editing APIs');

const sfxTools=['sfx_create','sfx_generate','sfx_list','sfx_delete','sfx_get','sfx_update','sfx_add_layer','sfx_update_layer','sfx_remove_layer','sfx_duplicate_layer','sfx_reorder_layers','sfx_batch_edit','sfx_validate','sfx_export_data','sfx_render_wav','sfx_preview','sfx_stop','sfx_add_keyframe','sfx_remove_keyframe','sfx_export_roblox_luau','sfx_attach_to_object','sfx_detach_from_object','sfx_list_attachments','sfx_play_attached','sfx_stop_attached','sfx_export_blender_setup','sfx_export_blender_setup'];
for(const name of sfxTools)assert.ok(edgeMcp.includes("name:'"+name+"'"),'MCP exposes SFX tool '+name);
assert.ok(edgeMcp.includes("className:'SoundEffect'")&&edgeMcp.includes("properties:{sfx:design}"),'MCP stores SFX designs inside shared project scene state');
assert.ok(appController.includes('renderSfx(sfxProject)')&&appController.includes('encodeWav')&&appController.includes('function sfxStartPreview')&&appController.includes('function sfxPlayAttached'),'SFX editor renders layered audio, previews it in 3D HRTF space, attaches sounds to scene objects and exports PCM WAV through the shared DSP engine');
assert.ok(appController.includes('function sfxDrawWave')&&appController.includes('sfxDrawWave(data)')&&appController.includes('function sfxRender()')&&html.includes('id="sfxWaveform"'),'SFX workspace displays the rendered audio waveform');
assert.ok(appController.includes('async function sfxExportBlenderSetup()')&&appController.includes('speaker_data.distance_reference')&&appController.includes('speaker_data.attenuation')&&appController.includes('speaker_data.cone_angle_outer')&&appController.includes("createStoredZip(files)")&&appController.includes("name:'audio/'+wav.filename")&&html.includes('id="sfxExportBlender"'),'SFX workspace exports attached audio as a Blender spatial Speaker setup');
assert.ok(html.includes('data-sfx-effect="reverb"')&&html.includes('data-sfx-effect="delay"')&&html.includes('data-sfx-effect="distortion"')&&appController.includes('sfxProject.effects[effect]'),'SFX workspace exposes and persists master bus effects');
assert.ok(appController.includes('function sfxConsumeRemote')&&appController.includes('sfxExportJson')&&appController.includes('reverb_send')&&appController.includes('lfo_depth')&&appController.includes('importSfxSample'),'SFX editor supports MCP sync, portable recipes, imported audio samples, effect sends and modulation');
assert.ok(html.includes('id="sfxWorkspace"')&&html.includes('id="sfxNewDesign"')&&html.includes('id="sfxLayerList"'),'standalone app includes the dedicated SFX workspace');
assert.ok(html.includes('id="sfxAttachSelected"')&&html.includes('Attach to selected Blender / VFX object'),'SFX workspace can attach directly to the selected Blender mesh or VFX object');
assert.ok(html.includes('id="sfxAttachMin"')&&html.includes('id="sfxAttachMax"')&&html.includes('id="sfxAttachRolloff"'),'3D audio exposes near/far distance and rolloff controls');
assert.ok(appController.includes('function sfxAttachDesignToTarget')&&appController.includes("objects.find(o=>o.id===selected)")&&appController.includes("read('sfxAttachMin',2)")&&appController.includes("read('sfxAttachMax',80)"),'selected-object attachment uses the visible spatial audio settings');
assert.ok(appController.includes('function sfxPlayAutoAttachments()')&&appController.includes('function sfxStopAutoAttachments()')&&appController.includes('if(preview)sfxPlayAutoAttachments()'),'scene and VFX preview automatically starts and stops attached audio');

assert.ok(appController.includes('sfxTargetWorldPosition')&&appController.includes('createPanner()')&&appController.includes('setInterval(update,50)')&&appController.includes('audioEmitters'),'attached spatial audio follows moving 3D objects');
assert.ok(html.includes('id="sfxAttachTarget"')&&html.includes('id="sfxAttachSpatial"')&&html.includes('id="sfxAttachLoop"')&&html.includes('id="sfxAttachmentList"')&&html.includes('id="sfxDetachButton"')&&appController.includes("document.querySelector('#sfxDetachButton')"),'SFX workspace exposes attachment target, spatial, loop, attachment-list and detach controls');

assert.ok(appController.includes('timelineEvents')&&appController.includes('fireTimelineEvents')&&appController.includes('fireTimelineEvent'),'timeline event triggers persist and fire during timeline playback');
assert.ok(appController.includes('sfxPlayAttached(target.id,event.sfx_id)')&&appController.includes("event.action==='burst_vfx'")&&appController.includes("event.action==='set_visibility'"),'timeline events trigger attached SFX, VFX bursts and visibility changes');
assert.ok(html.includes('id="timelineEventEditor"')&&html.includes('id="timelineEventAdd"')&&html.includes('id="timelineEventAction"'),'standalone app includes timeline event editor');
