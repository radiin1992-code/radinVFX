import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const shell=await readFile(new URL('../templates/editor-shell.html',import.meta.url),'utf8');

test('timeline exposes VFX emission start, stop and burst actions',()=>{
 for(const action of ['start_vfx','stop_vfx','burst_vfx'])assert.match(shell,new RegExp('value="'+action+'"'));
 assert.match(app,/\['start_vfx','stop_vfx','burst_vfx'\]/);
});
test('timeline VFX start and stop preserve active particle simulation',()=>{
 assert.ok(app.includes('if((preview||timelinePlaying)&&props.enabled!==false&&props.emissionEnabled!==false)'));
 assert.ok(app.includes('if((preview||timelinePlaying)&&sys.burstQueue)'));
 assert.match(app,/event\.action==='start_vfx'\)system\.acc=0/);
 assert.match(app,/if\(props\.enabled===false\)\{sys\.geo\.setDrawRange\(0,0\);return\}/);
});
test('timeline validates VFX event target and retains bounded burst count',()=>{
 assert.match(app,/Choose a ParticleEmitter for this VFX event/);
 assert.match(app,/clamp\(Number\(document\.querySelector\('#timelineEventCount'\)\?\.value\)\|\|100,1,5000\)/);
});
test('animation export preserves VFX and SFX timeline events and playback settings',()=>{
 assert.match(app,/format:'radinVFX-animation',version:4/);
 assert.match(app,/playbackSpeed:timelineSpeed,loopMode:timelineLoopMode,eventFormatVersion:1/);
 assert.match(app,/timelineEvents:JSON\.parse\(JSON\.stringify\(timelineEvents\)\)/);
});
test('timeline event dispatcher rejects malformed records and unknown action types',()=>{
 assert.match(app,/if\(!event\|\|typeof event!=='object'\|\|Array\.isArray\(event\)\|\|!Number\.isFinite\(Number\(event\.time\)\)\)return/);
 assert.ok(app.includes("if(typeof event.action!=='string')return;"));
});
test('timeline exposes attached SFX gain fade and reverse restore controls',()=>{
 assert.match(shell,/value="set_sfx_gain"/);
 assert.match(shell,/id="timelineEventFade"/);
 assert.match(app,/event\.reverse_value=clamp\(Number\(emitter\.volume\?\?1\),0,2\)/);
 assert.match(app,/reverse\?\(event\.reverse_value\?\?1\):event\.value/);
});
