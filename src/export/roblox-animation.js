import * as T from 'three';
const esc=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const num=value=>Number.isFinite(Number(value))?Number(value):0;
export function buildRobloxAnimationXml(clip={}){
 const tracks=clip.tracks&&typeof clip.tracks==='object'?clip.tracks:{};
 const valid=Object.entries(tracks).filter(([,keys])=>Array.isArray(keys)&&keys.length).map(([name,keys])=>[name,keys.filter(k=>Number.isFinite(Number(k.t))&&Array.isArray(k.r)&&k.r.length===3&&k.r.every(v=>Number.isFinite(Number(v))))]);
 if(!valid.length)throw Error('The character clip has no valid joint rotation keyframes.');
 const times=[...new Set(valid.flatMap(([,keys])=>keys.map(k=>Number(k.t))))].sort((a,b)=>a-b);
 const frames=times.map((time,index)=>{
  const poses=valid.map(([joint,keys])=>{
   const key=keys.reduce((best,k)=>Math.abs(Number(k.t)-time)<Math.abs(Number(best.t)-time)?k:best,keys[0]);
   const euler=new T.Euler(...key.r.map(num),'XYZ'),matrix=new T.Matrix4().makeRotationFromEuler(euler).elements;
   const p=(key.p||[0,0,0]).map(num);
   const fields={X:p[0],Y:p[1],Z:p[2],R00:matrix[0],R01:matrix[4],R02:matrix[8],R10:matrix[1],R11:matrix[5],R12:matrix[9],R20:matrix[2],R21:matrix[6],R22:matrix[10]};
   const cframe=Object.entries(fields).map(([k,v])=>'<'+k+'>'+num(v).toFixed(7)+'</'+k+'>').join('');
   return '<Item class="Pose" referent="RBX_POSE_'+index+'_'+esc(joint)+'"><Properties><string name="Name">'+esc(joint)+'</string><float name="Weight">1</float><CoordinateFrame name="CFrame">'+cframe+'</CoordinateFrame></Properties></Item>';
  }).join('');
  return '<Item class="Keyframe" referent="RBX_KEY_'+index+'"><Properties><string name="Name">Keyframe</string><float name="Time">'+time.toFixed(7)+'</float></Properties>'+poses+'</Item>';
 }).join('');
 return '<?xml version="1.0" encoding="utf-8"?>\n<roblox version="4"><Item class="KeyframeSequence" referent="RBX_ANIMATION"><Properties><string name="Name">'+esc(clip.name||'radinVFX Animation')+'</string><bool name="Loop">'+(clip.loop!==false?'true':'false')+'</bool><token name="Priority">1</token></Properties>'+frames+'</Item></roblox>';
}
