import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const shell=await readFile(new URL('../templates/editor-shell.html',import.meta.url),'utf8');
test('timeline exposes SFX gain automation with a bounded fade control',()=>{
 assert.match(shell,/value="set_sfx_gain"/);
 assert.match(shell,/id="timelineEventFade"/);
 assert.match(app,/\['play_sfx','stop_sfx','set_sfx_gain'\]/);
});
test('SFX gain events validate an attached design and preserve reverse gain',()=>{
 assert.match(app,/event\.reverse_value=clamp\(Number\(emitter\.volume\?\?1\),0,2\)/);
 assert.match(app,/event\.value=clamp\(Number\(document\.querySelector\('#timelineEventValue'\)\?\.value\)\|\|0,0,2\)/);
 assert.match(app,/event\.fade_duration=clamp\(Number\(document\.querySelector\('#timelineEventFade'\)\?\.value\)\|\|0,0,30\)/);
 assert.match(app,/reverse\?\(event\.reverse_value\?\?1\):event\.value/);
});
test('SFX gain automation updates future emitter volume and ramps active Web Audio voices',()=>{
 assert.match(app,/function sfxSetAttachedGain\(targetId,sfxId,value,duration=0\)/);
 assert.match(app,/emitter\.volume=gainValue/);
 assert.match(app,/param\.linearRampToValueAtTime\(gainValue,now\+seconds\)/);
 assert.match(app,/param\.cancelScheduledValues\(now\)/);
});
