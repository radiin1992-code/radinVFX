import * as T from 'three';

const finite=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const text=(el)=>el?((el.textContent||'')+Array.from(el.children||[]).map(text).join('')).trim():'';
const child=(el,name)=>Array.from(el?.children||[]).find(x=>x.tagName===name)||null;
const prop=(item,name)=>Array.from(child(item,'Properties')?.children||[]).find(x=>x.getAttribute('name')===name)||null;
function scalar(item,name,fallback=0){const v=text(prop(item,name));return v===''?fallback:finite(v,fallback)}
function vector(item,name,fallback=[0,0,0]){const e=prop(item,name);if(!e)return [...fallback];return ['X','Y','Z'].map((k,i)=>finite(text(child(e,k)),fallback[i]))}
function color(item,name='Color'){const e=prop(item,name);if(!e)return '#9b83e8';const rgb=['R','G','B'].map(k=>Math.max(0,Math.min(1,finite(text(child(e,k)),.5))));return '#'+rgb.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')}
function cframe(item,name='CFrame'){
 const e=prop(item,name);if(!e)return{position:[0,0,0],rotation:[0,0,0]};
 const n=k=>finite(text(child(e,k)),0),matrix=new T.Matrix4().set(n('R00'),n('R01'),n('R02'),0,n('R10'),n('R11'),n('R12'),0,n('R20'),n('R21'),n('R22'),0,0,0,0,1);
 const rotation=new T.Euler().setFromRotationMatrix(matrix,'XYZ');
 return{position:[n('X'),n('Y'),n('Z')],rotation:[rotation.x,rotation.y,rotation.z]};
}
function sequence(item,name){
 const e=prop(item,name);if(!e)return null;
 return Array.from(e.children).filter(k=>k.tagName==='Keypoint').map(k=>({time:finite(text(child(k,'Time'))),value:finite(text(child(k,'Value'))),envelope:finite(text(child(k,'Envelope')))}));
}
function colorSequence(item,name){
 const e=prop(item,name);if(!e)return null;
 return Array.from(e.children).filter(k=>k.tagName==='Keypoint').map(k=>({time:finite(text(child(k,'Time'))),color:['R','G','B'].map(a=>finite(text(child(child(k,'Color3'),a))))}));
}
function enumValue(item,name,fallback=''){const e=prop(item,name);if(!e)return fallback;return text(e)||e.getAttribute('name')||fallback}
function instanceItems(root){return Array.from(root.children).filter(x=>x.tagName==='Item')}
function poseNodes(keyframe,out=[],parent=''){for(const p of instanceItems(keyframe)){if(p.getAttribute('class')!=='Pose')continue;const name=p.getAttribute('referent')||text(prop(p,'Name'))||'Pose',joint=text(prop(p,'Name'))||name,cf=cframe(p),weight=scalar(p,'Weight',1);out.push({joint,position:cf.position,rotation:cf.rotation,weight});poseNodes(p,out,joint)}return out}
function readKeyframeSequence(root){
 const keys=[];
 const walk=(parent,time=0)=>{for(const item of instanceItems(parent)){const cls=item.getAttribute('class');if(cls==='Keyframe'){const t=scalar(item,'Time',0),poses=poseNodes(item);keys.push({time:t,poses});walk(item,t)}else walk(item,time)}};
 walk(root);keys.sort((a,b)=>a.time-b.time);
 if(!keys.length)return null;
 const names=[...new Set(keys.flatMap(k=>k.poses.map(p=>p.joint)))],tracks={};
 for(const name of names)tracks[name]=keys.flatMap(k=>{const p=k.poses.find(x=>x.joint===name);return p?[{t:k.time,r:p.rotation,p:p.position,s:[1,1,1],ease:'linear'}]:[]});
 return{name:text(prop(root,'Name'))||'Imported Roblox Animation',duration:Math.max(.1,...keys.map(k=>k.time)),fps:30,loop:true,loopMode:'loop',tracks};
}
function itemObject(item,parentId,objects,warnings){
 const cls=item.getAttribute('class')||'Folder',id='rbx_import_'+Math.random().toString(36).slice(2),name=text(prop(item,'Name'))||cls;
 if(cls==='KeyframeSequence'||cls==='CurveAnimation')return;
 const transform=cframe(item),size=vector(item,'Size',[1,1,1]),obj={
  id,name,className:cls,parent:parentId||null,position:transform.position,rotation:transform.rotation,size,
  color:color(item),transparency:Math.max(0,Math.min(1,scalar(item,'Transparency',0))),
  properties:{sourceFormat:'roblox',sourceClass:cls,sourceReferent:item.getAttribute('referent')||''}
 };
 if(cls==='Part'||cls==='MeshPart'||cls==='UnionOperation'){
  const shape=enumValue(item,'Shape','Block');obj.properties.shape=shape;
  obj.properties.material=enumValue(item,'Material','Plastic');
  obj.properties.reflectance=scalar(item,'Reflectance',0);
  obj.properties.anchored=text(prop(item,'Anchored'))!=='false';
  obj.properties.canCollide=text(prop(item,'CanCollide'))!=='false';
  if(cls==='MeshPart'){
   obj.properties.meshId=text(prop(item,'MeshId'));
   obj.properties.textureId=text(prop(item,'TextureID'));
   obj.properties.meshSize=vector(item,'MeshSize',[1,1,1]);
   if(obj.properties.meshId)warnings.push(name+': MeshPart references an external Roblox MeshId; geometry data is not embedded in this RBXMX.');
  }
 }else if(cls==='SpecialMesh'){
  obj.properties.meshType=enumValue(item,'MeshType','FileMesh');obj.properties.meshId=text(prop(item,'MeshId'));obj.properties.textureId=text(prop(item,'TextureId'));obj.properties.offset=vector(item,'Offset');obj.properties.scale=vector(item,'Scale',[1,1,1]);
 }else if(cls==='Attachment'){obj.properties.axis=vector(item,'Axis',[1,0,0]);obj.properties.secondaryAxis=vector(item,'SecondaryAxis',[0,1,0])}
 else if(['PointLight','SpotLight','SurfaceLight'].includes(cls)){obj.properties.brightness=scalar(item,'Brightness',1);obj.properties.range=scalar(item,'Range',8);obj.properties.angle=scalar(item,'Angle',90);obj.properties.shadows=text(prop(item,'Shadows'))==='true';obj.properties.face=enumValue(item,'Face','Front')}
 else if(cls==='ParticleEmitter'){
  obj.properties.rate=scalar(item,'Rate',10);obj.properties.lifetime=sequence(item,'Lifetime')||[{time:0,value:1.5}];obj.properties.speed=sequence(item,'Speed')||[{time:0,value:5}];obj.properties.size=sequence(item,'Size')||[{time:0,value:1}];obj.properties.transparency=sequence(item,'Transparency')||[{time:0,value:0},{time:1,value:1}];obj.properties.color=colorSequence(item,'Color')||[{time:0,color:[1,1,1]}];obj.properties.texture=text(prop(item,'Texture'));obj.properties.rotation=vector(item,'RotSpeed');obj.properties.lightEmission=scalar(item,'LightEmission',0);obj.properties.zOffset=scalar(item,'ZOffset',0);obj.properties.enabled=text(prop(item,'Enabled'))!=='false';
 }else if(cls==='Sound'){
  obj.properties.soundId=text(prop(item,'SoundId'));obj.properties.volume=scalar(item,'Volume',.5);obj.properties.playbackSpeed=scalar(item,'PlaybackSpeed',1);obj.properties.looped=text(prop(item,'Looped'))==='true';obj.properties.rollOffMinDistance=scalar(item,'RollOffMinDistance',10);obj.properties.rollOffMaxDistance=scalar(item,'RollOffMaxDistance',100);
 }else if(/^(Echo|Reverb|Equalizer|Compressor|Chorus|Distortion|PitchShift|Flange|Tremolo)SoundEffect$/.test(cls)){
  for(const key of ['Enabled','WetLevel','DryLevel','Feedback','Delay','DecayTime','Density','Diffusion','HighGain','MidGain','LowGain','Threshold','Ratio','Attack','Release','Depth','Rate','Mix','Level','Octave','Frequency']){const value=prop(item,key);if(value)obj.properties[key[0].toLowerCase()+key.slice(1)]=finite(text(value),0)}
 }else if(cls==='Beam'||cls==='Trail'){obj.properties.texture=text(prop(item,'Texture'));obj.properties.width0=scalar(item,'Width0',1);obj.properties.width1=scalar(item,'Width1',1);obj.properties.lightEmission=scalar(item,'LightEmission',0);obj.properties.enabled=text(prop(item,'Enabled'))!=='false'}
 else if(cls==='Model'||cls==='Folder'||cls==='Workspace'||cls==='Camera'){}
 else {warnings.push(name+': unsupported Roblox instance class '+cls+' was skipped.');return null}
 objects.push(obj);
 for(const childItem of instanceItems(item))itemObject(childItem,id,objects,warnings);
 return obj;
}
function decodeXmlText(value){
 return String(value).replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,entity=>{
  const named={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};
  if(named[entity])return named[entity];
  const hex=/^&#x([0-9a-f]+);$/i.exec(entity),dec=/^&#(\d+);$/.exec(entity),code=hex?parseInt(hex[1],16):dec?Number(dec[1]):NaN;
  return Number.isFinite(code)&&code<=0x10ffff?String.fromCodePoint(code):'';
 });
}
function parseRobloxXml(source){
 const xml=String(source);
 if(xml.length>16*1024*1024)throw Error('Roblox XML exceeds the 16 MB import limit.');
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('DTD and custom XML entities are not allowed.');
 const root={tagName:'#document',attributes:{},children:[],textContent:'',getAttribute(name){return this.attributes[name]??null}},stack=[root];
 const tokens=xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g)||[];
 let count=0;
 for(const token of tokens){
  if(token.startsWith('<!--')||token.startsWith('<?'))continue;
  if(token.startsWith('<![CDATA[')){stack.at(-1).textContent+=token.slice(9,-3);continue}
  if(token.startsWith('</')){
   const name=token.slice(2,-1).trim();if(stack.length===1||stack.at(-1).tagName!==name)throw Error('Roblox XML has mismatched closing tags.');
   stack.pop();continue;
  }
  if(token.startsWith('<!'))throw Error('Unsupported XML declaration in Roblox file.');
  if(token.startsWith('<')){
   const match=/^<([A-Za-z_][\w:.-]*)([\s\S]*?)\/?\s*>$/.exec(token);if(!match)throw Error('Roblox XML contains an invalid tag.');
   const node={tagName:match[1],attributes:{},children:[],textContent:'',getAttribute(name){return this.attributes[name]??null}};
   const attrs=match[2],re=/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let a;
   while((a=re.exec(attrs)))node.attributes[a[1]]=decodeXmlText(a[2]??a[3]??'');
   stack.at(-1).children.push(node);if(++count>500000)throw Error('Roblox XML contains too many nodes.');
   if(!/\/\s*>$/.test(token)){if(stack.length>128)throw Error('Roblox XML nesting is too deep.');stack.push(node)}
  }else stack.at(-1).textContent+=decodeXmlText(token);
 }
 if(stack.length!==1)throw Error('Roblox XML has unclosed tags.');
 const roots=root.children.filter(x=>x.tagName==='roblox');if(roots.length!==1)throw Error('Expected one Roblox XML document root.');
 return roots[0];
}
export function importRobloxXml(source,{filename='model.rbxmx'}={}){
 const root=parseRobloxXml(source);
 if(root.tagName!=='roblox')throw Error('Expected an RBXMX/RBXLX <roblox> document.');
 const roots=instanceItems(root),objects=[],warnings=[];
 let animation=null;
 for(const item of roots){
  const cls=item.getAttribute('class');
  if(cls==='KeyframeSequence'||cls==='CurveAnimation'){animation=readKeyframeSequence(item);continue}
  itemObject(item,null,objects,warnings);
 }
 if(!objects.length&&!animation)throw Error('The Roblox file contains no supported scene instances or animation clips.');
 return{objects,animation,warnings,source:filename,format:filename.toLowerCase().endsWith('.rbxlx')?'rbxlx':'rbxmx',stats:{instances:objects.length,meshes:objects.filter(o=>['Part','MeshPart','UnionOperation','SpecialMesh'].includes(o.className)).length}};
}
