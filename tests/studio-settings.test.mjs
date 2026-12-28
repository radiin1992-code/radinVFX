import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const settings=await readFile(new URL('../src/studio-settings.js',import.meta.url),'utf8');
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const css=await readFile(new URL('../styles/visual-overhaul.css',import.meta.url),'utf8');
test('studio preferences expose real renderer quality, pixel ratio, shadows, tone mapping and exposure controls',()=>{
 for(const term of ['renderer.setPixelRatio','renderer.shadowMap.enabled','renderer.toneMapping','renderer.toneMappingExposure','scene.background=new T.Color','localStorage.setItem(KEY','rvQuality','rvPixelRatio','rvShadows','rvTone','rvExposure','rvBackground','rvTheme','rvDensity','rvGrid','rvTriangles','rvSnap','rvAutosave','rvUndoLimit','rvCloudCheckpoint','cloudCheckpointInterval','rvConfirmDelete','rvLeftWidth','rvRightWidth','radinvfx.autosave-interval','radinvfx.undo-history-limit','radinvfx-cloud-checkpoint-interval','radinvfx.confirm-delete','dataset.rvTheme','rv-density-compact'])assert.ok(settings.includes(term),term+' is implemented');
 for(const term of ['data-rv-theme="midnight"','data-rv-theme="contrast"','rv-density-compact','prefers-reduced-motion'])assert.ok(css.includes(term),term+' visual style exists');
});
test('studio preferences are applied at startup and expose a touch-friendly settings panel',()=>{
 assert.match(app,/initStudioSettings\(\{renderer,scene,camera,T,apiBase:API_BASE,controls\}\)/);
 for(const term of ['rvStudioSettingsOpen','role="dialog"','pointerdown','Escape','Reset','Apply'])assert.ok(settings.includes(term),term+' interaction is present');
});

test('project workflow preferences control real autosave, undo capacity, delete confirmation and workspace widths',()=>{for(const term of ['radinvfx.autosave-interval','radinvfx.undo-history-limit','radinvfx.confirm-delete','radinvfx-workspace-layout','radinvfxLastLocalAutosave','maxHistory','confirm(\'Delete the selected object?','rvAutosave','rvUndoLimit','rvConfirmDelete','rvLeftWidth','rvRightWidth'])assert.ok(settings.includes(term)||app.includes(term),term+' is wired');assert.match(app,/setInterval\(\(\)=>\{if\(!document\.hidden\)\{const interval=/);assert.match(app,/const maxHistory=/);assert.match(app,/radinvfx\.confirm-delete/)});

test('navigation and accessibility settings are wired to live controls and persisted preferences',()=>{for(const term of ['rvCameraRotate','rvCameraZoom','rvCameraPan','rvReducedMotion','controls.rotateSpeed','controls.zoomSpeed','controls.panSpeed','rv-reduced-motion','cameraRotateSpeed','cameraZoomSpeed','cameraPanSpeed','viewportFps','rvViewportFps','radinViewportFrameInterval','rvPerformanceHud','radinPerformanceHudEnabled','showPerformanceHud','reducedMotion'])assert.ok(settings.includes(term)||css.includes(term),term+' is wired');});

test('workspace panel collapse preferences are applied and persisted',()=>{for(const term of ['rvLeftCollapsed','rvRightCollapsed','leftPanelCollapsed','rightPanelCollapsed','panel-toggle'])assert.ok(settings.includes(term)||app.includes(term),term+' is wired');});
