import assert from 'node:assert/strict';
import {createSfxLayer,createSfxProject,normalizeSfxProject,renderSfx,renderSfxComplete,encodeWav,SFX_PHYSICAL_KINDS} from '../src/sfx-engine.js';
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
const automatedLayer={...dryLayer,keyframes:[{time:0,values:{frequency:180,gain:.15,pan:-.8,lowpass:900,highpass:20,drive:0,bitcrush:0,tremolo:0,delayMix:0,delayTime:.01,delayFeedback:.1,reverb:0,chorus:0,pulseWidth:.5}},{time:.2,values:{frequency:1800,gain:.9,pan:.8,lowpass:12000,highpass:700,drive:.8,bitcrush:8,tremolo:.85,tremoloRate:18,delayMix:.7,delayTime:.12,delayFeedback:.7,reverb:.8,chorus:.9,chorusRate:5,chorusDepth:.9,pulseWidth:.12}}]};
const automatedRender=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[automatedLayer]}));
assert.ok(automatedRender.left.some((sample,i)=>Math.abs(sample-dryRender.left[i])>.0001),'automation drives pitch, filters, gain, pan, distortion, bitcrush, tremolo and effect sends during the render');
const stepLayer={...dryLayer,keyframes:[{time:0,values:{frequency:220}},{time:.2,easing:'step',values:{frequency:1600}}]};
const stepRender=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[stepLayer]}));
const linearLayer={...dryLayer,keyframes:[{time:0,values:{frequency:220}},{time:.2,easing:'linear',values:{frequency:1600}}]};
const linearRender=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[linearLayer]}));
assert.ok(stepRender.left.some((sample,i)=>Math.abs(sample-linearRender.left[i])>.0001),'automation supports distinct step and linear interpolation modes');

const compressed=renderSfx(normalizeSfxProject({...p,duration:.2,masterGain:2,normalize:false,limiter:false,effects:{compressor:1},layers:[createSfxLayer('hot',{gain:2,frequency:80,duration:.2,attack:.001,release:.02})]}));
const uncompressed=renderSfx(normalizeSfxProject({...p,duration:.2,masterGain:2,normalize:false,limiter:false,effects:{compressor:0},layers:[createSfxLayer('hot',{gain:2,frequency:80,duration:.2,attack:.001,release:.02})]}));
assert.ok(compressed.peak<uncompressed.peak,'master compressor reduces high peaks');
const spatial=normalizeSfxProject({...p,minDistance:0,maxDistance:10,rolloff:'exponential'});
assert.equal(spatial.minDistance,.1);assert.equal(spatial.maxDistance,10);assert.equal(spatial.rolloff,'exponential');

const dryMasterBusRender=renderSfx(normalizeSfxProject({...p,duration:.2,normalize:false,limiter:false,effects:{},layers:[createSfxLayer('dry master',{gain:.25,frequency:120,duration:.2,attack:.001,release:.02})]}));
for(const [effect,value] of [['reverb',.8],['delay',.8],['distortion',.8]]){const fx={};fx[effect]=value;if(effect==='delay'){fx.delay_time=.025;fx.delay_feedback=.35}if(effect==='reverb')fx.reverb_decay=3;const wet=renderSfx(normalizeSfxProject({...p,duration:.2,normalize:false,limiter:false,effects:fx,layers:[createSfxLayer('master fx',{gain:.25,frequency:120,duration:.2,attack:.001,release:.02})]}));assert.ok(wet.left.some((sample,i)=>Math.abs(sample-dryMasterBusRender.left[i])>.000001),effect+' master effect changes the final bus output')}
const gainControlled=renderSfx(normalizeSfxProject({...p,duration:.2,normalize:true,masterGain:.2,layers:[createSfxLayer('master gain',{gain:.5,frequency:120,duration:.2,attack:.001,release:.02})]}));
assert.ok(gainControlled.peak<.5,'master gain is applied after normalization rather than being ignored');


const cappedProject=normalizeSfxProject({...p,duration:20});assert.equal(cappedProject.duration,20,'SFX design can store long multi-segment sound designs');const cappedRender=renderSfx(cappedProject);assert.equal(cappedRender.duration,12,'WAV renderer returns one bounded segment from a long SFX design');const directSegment=renderSfx({...p,duration:20});assert.equal(directSegment.duration,12,'default render is bounded to one 12-second WAV segment');const secondSegment=renderSfx({...p,duration:20},{startSeconds:12,maxSeconds:12});assert.equal(secondSegment.duration,8,'long SFX designs can render their remaining segment');
for(const physicalKind of SFX_PHYSICAL_KINDS){const layer=createSfxLayer('physical '+physicalKind,{type:'physical',physicalKind,physicalMaterial:'metal',frequency:180,pitchEnd:90,duration:.2,attack:.001,release:.03,physicalRepeat:2,physicalGap:.03});const result=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[layer]}));assert.equal(result.frames,4410);assert.ok(result.peak>0.001,'physical '+physicalKind+' must render audible samples')}
const pcm=new Int16Array(4410);for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(Math.sin(2*Math.PI*440*i/22050)*24000);let pcmBinary='';for(const sample of pcm)pcmBinary+=String.fromCharCode(sample&255,(sample>>8)&255);const samplePcm16=btoa(pcmBinary);
const sampleBase=createSfxLayer('trimmed sample',{type:'sample',waveform:'sample',samplePcm16,sampleRate:22050,duration:.2,gain:.7,attack:0,release:0});
const sampleWhole=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[sampleBase]}));
const sampleTrimmed=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[{...sampleBase,sampleOffset:.05}]}));
const sampleReversed=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[{...sampleBase,reverse:true}]}));
assert.ok(sampleWhole.left.some(x=>Math.abs(x)>.01),'imported sample must render');
assert.ok(sampleTrimmed.left.some((x,i)=>Math.abs(x-sampleWhole.left[i])>.0001),'sample offset trims the source before playback');
assert.ok(sampleReversed.left.some((x,i)=>Math.abs(x-sampleWhole.left[i])>.0001),'reverse plays the imported sample from its end');
const muffled=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[{...sampleBase,muffle:.95}]}));
assert.ok(muffled.left.some((x,i)=>Math.abs(x-sampleWhole.left[i])>.0001),'muffle applies an additional low-pass filter to imported samples');
assert.equal(normalizeSfxProject({...p,layers:[{...sampleBase,sampleOffset:99,muffle:2}]}).layers[0].sampleOffset,10);
assert.equal(normalizeSfxProject({...p,layers:[{...sampleBase,muffle:2}]}).layers[0].muffle,1);

console.log('SFX engine tests passed');

const detuneBase=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[createSfxLayer('detune base',{frequency:440,pitchEnd:440,gain:.5,duration:.2,attack:.001,release:.02})]}));
const detuneUp=renderSfx(normalizeSfxProject({...p,duration:.2,layers:[createSfxLayer('detune up',{frequency:440,pitchEnd:440,detune:1200,gain:.5,duration:.2,attack:.001,release:.02})]}));
assert.ok(detuneUp.left.some((sample,i)=>Math.abs(sample-detuneBase.left[i])>.0001),'detune changes oscillator pitch by cents');
const spatialOff=normalizeSfxProject({...p,spatialEnabled:false});assert.equal(spatialOff.spatialEnabled,false,'2D stereo preview option is preserved');

const partial=renderSfx({...p,duration:.2},{maxSeconds:.1});assert.equal(partial.duration,.1,'partial WAV render returns the requested first section');assert.equal(partial.frames,2205);

const longDesign=normalizeSfxProject({...p,duration:13,layers:[createSfxLayer('long tone',{frequency:440,pitchEnd:440,gain:.1,duration:13,attack:.01,release:.1})]});const full=renderSfxComplete(longDesign);assert.equal(full.duration,13,'renderSfxComplete joins all bounded segments');assert.equal(full.segments,2);assert.equal(full.frames,Math.ceil(13*longDesign.sampleRate));
