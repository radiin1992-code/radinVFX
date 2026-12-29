import assert from 'node:assert/strict';
import { importRobloxXml } from '../src/roblox-import.js';

const xml=`<?xml version="1.0"?>
<roblox version="4">
 <Item class="Model" referent="RBX_MODEL"><Properties><string name="Name">Imported &amp; Tested</string></Properties>
  <Item class="Part" referent="RBX_PART"><Properties>
   <string name="Name">Base</string><Vector3 name="Size"><X>4</X><Y>2</Y><Z>6</Z></Vector3>
   <CoordinateFrame name="CFrame"><X>10</X><Y>3</Y><Z>-2</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
   <Color3 name="Color"><R>1</R><G>0.25</G><B>0.5</B></Color3><bool name="Anchored">true</bool>
  </Properties>
   <Item class="Attachment" referent="RBX_ATTACHMENT"><Properties><string name="Name">Socket</string><Vector3 name="Position"><X>0</X><Y>1</Y><Z>0</Z></Vector3></Properties></Item>
   <Item class="PointLight" referent="RBX_LIGHT"><Properties><string name="Name">KeyLight</string><float name="Brightness">2</float><float name="Range">18</float></Properties></Item>
   <Item class="ParticleEmitter" referent="RBX_EMITTER"><Properties><string name="Name">Sparks</string><float name="Rate">24</float><bool name="Enabled">true</bool></Properties></Item>
   <Item class="Sound" referent="RBX_SOUND"><Properties><string name="Name">Impact</string><Content name="SoundId"><url>rbxassetid://123456</url></Content><float name="Volume">0.8</float></Properties>
    <Item class="ReverbSoundEffect" referent="RBX_REVERB"><Properties><string name="Name">Room Reverb</string><bool name="Enabled">true</bool><float name="WetLevel">-6</float></Properties></Item>
   </Item>
  </Item>
 </Item>
</roblox>`;
const result=importRobloxXml(xml,{filename:'test.rbxmx'});
assert.equal(result.objects.length,7);
const base=result.objects.find(x=>x.name==='Base');
assert.equal(base.className,'Part');
assert.deepEqual(base.position,[10,3,-2]);
assert.deepEqual(base.size,[4,2,6]);
assert.equal(base.color,'#ff4080');
assert.equal(result.objects.find(x=>x.name==='Socket').parent,base.id);
assert.equal(result.objects.find(x=>x.name==='KeyLight').properties.brightness,2);
assert.equal(result.objects.find(x=>x.name==='Sparks').properties.rate,24);
assert.equal(result.objects.find(x=>x.name==='Impact').properties.soundId,'rbxassetid://123456');
assert.equal(result.objects.find(x=>x.name==='Room Reverb').properties.wetLevel,-6);
assert.throws(()=>importRobloxXml('<!DOCTYPE roblox [<!ENTITY x "boom">]><roblox/>'),/DTD/);
assert.throws(()=>importRobloxXml('<roblox><Item></roblox>'),/mismatched/);
const animation=`<roblox><Item class="KeyframeSequence"><Properties><string name="Name">Walk</string></Properties><Item class="Keyframe"><Properties><float name="Time">0.5</float></Properties><Item class="Pose"><Properties><string name="Name">RightArm</string><float name="Weight">1</float><CoordinateFrame name="CFrame"><X>0</X><Y>0</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item></Item></Item></roblox>`;
const clip=importRobloxXml(animation,{filename:'walk.rbxmx'}).animation;
assert.equal(clip.name,'Walk');assert.equal(clip.duration,.5);assert.equal(clip.tracks.RightArm[0].t,.5);
console.log('Roblox XML model and KeyframeSequence import tests passed.');
