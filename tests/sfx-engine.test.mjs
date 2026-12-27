import assert from 'node:assert/strict';
import {createSfxLayer,createSfxProject,normalizeSfxProject,renderSfx,encodeWav} from '../src/sfx-engine.js';
const p=createSfxProject('test');p.duration=.2;p.layers=[createSfxLayer('tone',{frequency:440,pitchEnd:880,gain:.5,attack:.01,release:.03})];
const normalized=normalizeSfxProject(p);assert.equal(normalized.layers.length,1);assert.equal(normalized.layers[0].waveform,'sine');
const rendered=renderSfx(normalized);assert.equal(rendered.channels,2);assert.equal(rendered.sampleRate,22050);assert.equal(rendered.left.length,4410);assert.ok(rendered.peak>0.01);assert.ok(rendered.left.some(x=>x!==0));
const wav=encodeWav(rendered);assert.equal(wav.type,'audio/wav');assert.equal(wav.size,44+4410*4);
const keyed=normalizeSfxProject({...p,layers:[{...p.layers[0],keyframes:[{time:0,values:{frequency:220,gain:.2}},{time:.2,values:{frequency:880,gain:.8}}]}]});const automation=renderSfx(keyed);assert.ok(automation.peak>0);
const layered=normalizeSfxProject({...p,layers:[createSfxLayer('noise',{waveform:'noise',gain:.2,reverb:.3}),createSfxLayer('pulse',{waveform:'pulse',frequency:90,gain:.2,delay:.2,delayTime:.04})]});assert.equal(renderSfx(layered).left.length,4410);
const dryLayer=createSfxLayer('dry',{waveform:'sine',frequency:440,pitchEnd:440,gain:.45,duration:.2,attack:.01,release:.03,chorus:0});
const dryRender=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[dryLayer]}));
const chorusLayer={...dryLayer,chorus:.85,chorusRate:1.7,chorusDepth:.9};
const chorusRender=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[chorusLayer]}));
assert.ok(chorusRender.left.some((sample,i)=>Math.abs(sample-dryRender.left[i])>.00001),'chorus modulation changes the rendered waveform');
const compressed=renderSfx(normalizeSfxProject({...p,duration:.2,masterGain:2,normalize:false,limiter:false,effects:{compressor:1},layers:[createSfxLayer('hot',{gain:2,frequency:80,duration:.2,attack:.001,release:.02})]}));
const uncompressed=renderSfx(normalizeSfxProject({...p,duration:.2,masterGain:2,normalize:false,limiter:false,effects:{compressor:0},layers:[createSfxLayer('hot',{gain:2,frequency:80,duration:.2,attack:.001,release:.02})]}));
assert.ok(compressed.peak<uncompressed.peak,'master compressor reduces high peaks');

assert.throws(()=>renderSfx({...p,duration:20}),/limited to 12 seconds/);
console.log('SFX engine tests passed');
