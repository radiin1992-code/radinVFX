import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const [template,hub,app]=await Promise.all([
 fs.readFile(new URL('../templates/editor-shell.html',import.meta.url),'utf8'),
 fs.readFile(new URL('../src/studio-hub.js',import.meta.url),'utf8'),
 fs.readFile(new URL('../src/app.js',import.meta.url),'utf8')
]);
assert.ok(template.includes('/styles/studio-hub.css'),'Studio Hub stylesheet is included in the editor shell');
assert.ok(template.includes('/src/studio-hub.js'),'Studio Hub script is included in the editor shell');
for(const id of ['sfxDuration','sfxStart','sfxLayerDuration','sfxKeyTime']){
 const input=template.match(new RegExp('<input id="'+id+'"[^>]*>'));
 assert.ok(input,'SFX field '+id+' exists');
 assert.match(input[0],/max="60"/,'SFX field '+id+' supports the full 60-second design limit');
}
for(const action of ['model','vfx','animation','sfx','mcp','export'])assert.ok(hub.includes('data-tour="'+action+'"'),'Intro tour exposes '+action);
for(const key of ['accent','density','renderQuality','audioPreviewGain','reducedMotion','showIntro'])assert.ok(hub.includes(key),'Studio preference '+key+' is implemented');
assert.ok(app.includes('window.radinApplyStudioPreferences'),'Viewport preferences can be applied after startup');
assert.ok(app.includes('previewGain.gain.value'),'SFX preview volume preference affects audio playback');
assert.ok(app.includes('renderSfxComplete(design)'),'Blender audio bundle exports complete multi-segment WAV designs');
assert.ok(!app.includes('WAV renders are limited to 12 seconds per design.'),'Blender bundle documentation no longer claims the old preview limit');
console.log('Studio Hub, intro, settings and extended SFX export tests passed');
