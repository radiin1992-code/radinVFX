const EPS=1e-8;
const vec=(v,f=[0,0,0])=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)?v.slice():f.slice();
const qnorm=q=>{if(!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite))throw Error('Bone rotation must be a finite XYZW quaternion');const n=Math.hypot(...q);if(n<EPS)throw Error('Bone rotation quaternion cannot be zero');return q.map(v=>v/n)};
const qmul=(a,b)=>{const [x,y,z,w]=a,[X,Y,Z,W]=b;return qnorm([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z])};
const qinv=q=>[-q[0],-q[1],-q[2],q[3]];
const rotate=(q,v)=>{const p=[v[0],v[1],v[2],0],r=qmulRaw(qmulRaw(q,p),qinv(q));return r.slice(0,3)};
const qmulRaw=(a,b)=>{const [x,y,z,w]=a,[X,Y,Z,W]=b;return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]};
const compose=(a,b)=>({p:add(a.p,rotate(a.q,b.p)),q:qmul(a.q,b.q)});
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const transform=(t,p)=>add(t.p,rotate(t.q,p));
const inverseTransform=(t,p)=>rotate(qinv(t.q),sub(p,t.p));
function worldTransforms(bones,pose={}){const map=new Map(bones.map(b=>[b.id,b])),cache=new Map(),active=new Set();const get=(id,posed)=>{const key=(posed?'p:':'r:')+id;if(cache.has(key))return cache.get(key);const b=map.get(id);if(!b)throw Error('Unknown bone '+id);if(active.has(key))throw Error('Bone hierarchy contains a cycle');active.add(key);const parent=b.parent?get(b.parent,posed):{p:[0,0,0],q:[0,0,0,1]},localP=vec(b.position),restQ=qnorm(b.rotation),delta=posed?qnorm(pose[id]?.rotation||[0,0,0,1]):[0,0,0,1],localQ=posed?qmul(restQ,delta):restQ,offset=posed?vec(pose[id]?.translation):[0,0,0],result=compose(parent,{p:add(localP,offset),q:localQ});active.delete(key);cache.set(key,result);return result};for(const b of bones){get(b.id,false);get(b.id,true)}return {rest:id=>cache.get('r:'+id),posed:id=>cache.get('p:'+id)}}
export function validateRig(rig,vertexCount){if(!rig||!Array.isArray(rig.bones)||!rig.bones.length||rig.bones.length>256)throw Error('Rig must contain 1–256 bones');const ids=new Set();for(const b of rig.bones){if(!b||typeof b.id!=='string'||!b.id||ids.has(b.id))throw Error('Rig has missing or duplicate bone IDs');ids.add(b.id);if(b.parent&&!rig.bones.some(x=>x.id===b.parent))throw Error('Rig has an unknown parent bone');if(!Array.isArray(b.position)||b.position.length!==3||!b.position.every(Number.isFinite))throw Error('Bone position must be finite XYZ');qnorm(b.rotation)}worldTransforms(rig.bones);if(!Number.isInteger(vertexCount)||vertexCount<0||vertexCount>200000)throw Error('Rig vertex count must be between zero and 200,000');if(!Array.isArray(rig.weights)||rig.weights.length!==vertexCount)throw Error('Rig weights must contain one entry per mesh vertex');for(const row of rig.weights){if(!Array.isArray(row)||row.length<1||row.length>4)throw Error('Each vertex must have one to four bone influences');let sum=0;const used=new Set();for(const w of row){if(!w||!ids.has(w.boneId)||used.has(w.boneId)||!Number.isFinite(w.weight)||w.weight<0)throw Error('Invalid or duplicate bone influence');used.add(w.boneId);sum+=w.weight}if(Math.abs(sum-1)>1e-4)throw Error('Each vertex influence row must be normalized to a sum of one')}return {valid:true,bones:rig.bones.length,vertices:vertexCount}}
export function normalizeWeights(weights,boneIds){if(!Array.isArray(boneIds)||!boneIds.length)throw Error('At least one bone ID is required');const allowed=new Set(boneIds);return weights.map(row=>{const merged=new Map();for(const w of Array.isArray(row)?row:[])if(w&&allowed.has(w.boneId)&&Number.isFinite(w.weight)&&w.weight>0)merged.set(w.boneId,(merged.get(w.boneId)||0)+w.weight);const clean=[...merged].map(([boneId,weight])=>({boneId,weight})).sort((a,b)=>b.weight-a.weight).slice(0,4),sum=clean.reduce((s,w)=>s+w.weight,0);if(!sum)return [{boneId:boneIds[0],weight:1}];return clean.map(w=>({boneId:w.boneId,weight:w.weight/sum}))})}
export function autoWeights(positions,bones){if(!Array.isArray(positions)||positions.length%3||positions.length/3>200000||!positions.every(Number.isFinite))throw Error('Mesh positions must be finite XYZ triples with at most 200,000 vertices');if(!Array.isArray(bones)||!bones.length||bones.length>256)throw Error('Create between one and 256 bones first');const worlds=worldTransforms(bones),ids=bones.map(b=>b.id),bonePositions=bones.map(b=>worlds.rest(b.id).p),count=positions.length/3,result=new Array(count);for(let i=0;i<count;i++){const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2],top=[];for(let j=0;j<bones.length;j++){const bp=bonePositions[j],dx=x-bp[0],dy=y-bp[1],dz=z-bp[2],weight=1/Math.max(.000625,dx*dx+dy*dy+dz*dz);if(top.length===4&&weight<=top[3].weight)continue;let at=top.length;while(at>0&&top[at-1].weight<weight)at--;top.splice(at,0,{boneId:ids[j],weight});if(top.length>4)top.pop()}const sum=top.reduce((n,item)=>n+item.weight,0);result[i]=top.map(item=>({boneId:item.boneId,weight:item.weight/sum}))}return result}
export function skinPositions(positions,rig,pose={}){if(!Array.isArray(positions)||positions.length%3||!positions.every(Number.isFinite))throw Error('Skin positions must be finite XYZ triples');const count=positions.length/3;validateRig(rig,count);const worlds=worldTransforms(rig.bones,pose),byId=new Map(rig.bones.map(b=>[b.id,b]));const out=new Array(positions.length);for(let i=0;i<count;i++){const p=positions.slice(i*3,i*3+3),weights=rig.weights[i];let result=[0,0,0],total=0;for(const w of weights){if(w.weight<=0)continue;const rest=worlds.rest(w.boneId),posed=worlds.posed(w.boneId),local=inverseTransform(rest,p),deformed=transform(posed,local);result=add(result,deformed.map(v=>v*w.weight));total+=w.weight}if(total<EPS)result=p;else result=result.map(v=>v/total);out[i*3]=result[0];out[i*3+1]=result[1];out[i*3+2]=result[2]}return out}
export function solveTwoBoneIK(root,target,upperLength,lowerLength,pole=[0,0,1]){if(![root,target,pole].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))throw Error('IK requires finite XYZ vectors');const r=vec(root),t=vec(target),p=vec(pole),a=Number(upperLength),b=Number(lowerLength);if(![a,b].every(Number.isFinite)||a<=0||b<=0)throw Error('IK requires positive finite bone lengths');const delta=sub(t,r),distance=Math.hypot(...delta),dir=distance<EPS?[0,1,0]:delta.map(v=>v/distance),d=Math.max(Math.abs(a-b)+EPS,Math.min(a+b-EPS,distance)),along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));let normal=[dir[1]*p[2]-dir[2]*p[1],dir[2]*p[0]-dir[0]*p[2],dir[0]*p[1]-dir[1]*p[0]],nl=Math.hypot(...normal);if(nl<EPS)normal=[1,0,0],nl=1;normal=normal.map(v=>v/nl);const mid=add(add(r,dir.map(v=>v*along)),normal.map(v=>v*height)),end=add(r,dir.map(v=>v*d));return {root:r,joint:mid,end,reachable:distance<=a+b&&distance>=Math.abs(a-b),clamped:Math.abs(d-distance)>1e-6}}


/**
 * Paint one bone's influence over vertices inside a world/local-space brush.
 * Positions are XYZ triples. Smooth mode uses the supplied vertex adjacency;
 * all other modes use a deterministic radial falloff and preserve the 4-influence limit.
 */
export function paintWeights(positions, rig, brush) {
  const count=positions.length/3;
  validateRig(rig,count);
  if(!Array.isArray(positions)||positions.length%3||!positions.every(Number.isFinite)) throw Error('Mesh positions must be finite XYZ triples');
  const boneId=String(brush?.boneId||'');
  if(!rig.bones.some(b=>b.id===boneId)) throw Error('Unknown paint bone');
  const center=vec(brush?.center);
  if(!Array.isArray(brush?.center)||brush.center.length!==3||!brush.center.every(Number.isFinite)) throw Error('Brush center must be finite XYZ');
  const radius=Number(brush.radius),strength=clamp01(Number(brush.strength??1));
  if(!Number.isFinite(radius)||radius<=0) throw Error('Brush radius must be positive');
  const mode=brush.mode||'replace';
  if(!['replace','add','subtract','smooth'].includes(mode)) throw Error('Unsupported weight paint mode');
  const adjacency=Array.isArray(brush.adjacency)?brush.adjacency:null;
  if(mode==='smooth'&&(!adjacency||adjacency.length!==count)) throw Error('Smooth mode requires one adjacency list per vertex');
  const source=rig.weights.map(row=>row.map(w=>({...w})));
  const next=source.map(row=>row.map(w=>({...w})));
  const get=(row,id)=>row.find(w=>w.boneId===id)?.weight||0;
  let affected=0;
  for(let i=0;i<count;i++){
    const p=positions.slice(i*3,i*3+3),distance=Math.hypot(p[0]-center[0],p[1]-center[1],p[2]-center[2]);
    if(distance>radius) continue;
    const t=Math.max(0,1-distance/radius),falloff=t*t*(3-2*t),amount=strength*falloff;
    if(amount<=0) continue;
    let target=get(source[i],boneId),desired=target;
    if(mode==='replace'){const requested=Number.isFinite(brush.weight)?clamp01(brush.weight):1;desired=target+(requested-target)*amount;}
    else if(mode==='add') desired=clamp01(target+(Number.isFinite(brush.weight)?Math.abs(brush.weight):1)*amount);
    else if(mode==='subtract') desired=clamp01(target-(Number.isFinite(brush.weight)?Math.abs(brush.weight):1)*amount);
    else {
      const neighbors=adjacency[i].filter(j=>Number.isInteger(j)&&j>=0&&j<count&&j!==i);
      if(!neighbors.length) continue;
      const average=neighbors.reduce((sum,j)=>sum+get(source[j],boneId),0)/neighbors.length;
      desired=target+(average-target)*amount;
    }
    const row=source[i].filter(w=>w.boneId!==boneId);
    if(desired>1e-8) row.push({boneId,weight:desired});
    next[i]=row;
    affected++;
  }
  rig.weights=normalizeWeights(next,rig.bones.map(b=>b.id));
  return {affected,vertices:count,boneId,mode,maxInfluences:Math.max(0,...rig.weights.map(row=>row.length))};
}
const clamp01=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));

/** Interpolate two bone-pose snapshots using linear translation and shortest-path quaternion slerp. */
export function interpolateRigPose(from={},to={},amount=0){
 const t=Math.max(0,Math.min(1,Number.isFinite(Number(amount))?Number(amount):0)),out={},ids=new Set([...Object.keys(from||{}),...Object.keys(to||{})]);
 const identity=[0,0,0,1],normalize=q=>{const values=Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)?q:identity,n=Math.hypot(...values)||1;return values.map(v=>v/n)};
 const slerp=(left,right)=>{let a=normalize(left),b=normalize(right),dot=a.reduce((sum,v,i)=>sum+v*b[i],0);if(dot<0){b=b.map(v=>-v);dot=-dot}if(dot>.9995)return normalize(a.map((v,i)=>v+(b[i]-v)*t));const theta=Math.acos(Math.max(-1,Math.min(1,dot))),sin=Math.sin(theta);if(Math.abs(sin)<1e-8)return a;const wa=Math.sin((1-t)*theta)/sin,wb=Math.sin(t*theta)/sin;return normalize(a.map((v,i)=>v*wa+b[i]*wb))};
 for(const id of ids){const a=from?.[id]||{},b=to?.[id]||a,translationA=vec(a.translation),translationB=vec(b.translation),translation=translationA.map((v,i)=>v+(translationB[i]-v)*t);out[id]={rotation:slerp(a.rotation||identity,b.rotation||identity),...(a.translation!==undefined||b.translation!==undefined?{translation}:{})}}
 return out;
}
