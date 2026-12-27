import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const shell=await readFile(new URL('../templates/editor-shell.html',import.meta.url),'utf8');

test('timeline exposes VFX emission start, stop and burst actions',()=>{
 for(const action of ['start_vfx','stop_vfx','burst_vfx'])assert.match(shell,new RegExp('value="'+action+'"'));
 assert.match(app, /\['start_vfx','stop_vfx','burst_vfx'\]/);
});
test('timeline VFX start and stop preserve active particle simulation',()=>{
 assert.ok(app.includes('if((preview||timelinePlaying)&&props.enabled!==false&&props.emissionEnabled!==false)'));
 assert.ok(app.includes('if((preview||timelinePlaying)&&sys.burstQueue)'));
 assert.ok(app.includes("if(system){system.acc=0;if(event.action==='stop_vfx')system.burstQueue=null;else if(event.action==='start_vfx')system.burstId=null}"));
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
test('timeline event dispatcher validates record shape, timestamp and action',()=>{
 assert.ok(app.includes("if(!event||typeof event!=='object'||Array.isArray(event)||!Number.isFinite(Number(event.time))||Number(event.time)<0||Number(event.time)>timelineDuration||typeof event.target_id!=='string')return"));
 assert.ok(app.includes("if(typeof event.action!=='string')return;"));
});
test('stopping VFX clears queued bursts and restarting permits the configured burst again',()=>{
 assert.ok(app.includes("if(system){system.acc=0;if(event.action==='stop_vfx')system.burstQueue=null;else if(event.action==='start_vfx')system.burstId=null}"));
});

test('timeline dispatcher rejects events outside the active clip range',()=>{
 assert.ok(app.includes('Number(event.time)<0||Number(event.time)>timelineDuration'));
});

test('timeline dispatcher requires a stable target identifier',()=>{
 assert.ok(app.includes("typeof event.target_id!=='string'"));
});

test('animation import restores validated timeline events and playback settings',()=>{
 assert.ok(app.includes("allowedEventActions.has(event.action)"));
 assert.ok(app.includes("timelineEvents.splice(0,timelineEvents.length,...importedEvents)"));
 assert.ok(app.includes("timelineSpeed=clamp(Number(data.playbackSpeed),.05,8)"));
 assert.ok(app.includes("timelineLoopMode=data.loopMode"));
 assert.ok(app.includes("timelineEventRender()"));
});

test('animation import rejects unrelated formats before mutating timeline state',()=>{
 assert.ok(app.includes("if(data.format&&data.format!=='radinVFX-animation')throw Error('Unsupported animation format')"));
});
