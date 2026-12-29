const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finiteVec=(v,fallback)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)?v.slice():fallback.slice();
const len=v=>Math.hypot(v[0],v[1],v[2]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const smoothMin=(a,b,k)=>{if(!Number.isFinite(a))return b;if(!Number.isFinite(b))return a;if(k<=1e-6)return Math.min(a,b);const h=clamp(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)};
function shapeDistance(shape,p){
 const type=shape.type||'ellipsoid',at=finiteVec(shape.at,[0,0,0]);
 if(type==='capsule'||type==='limb'){
  const to=finiteVec(shape.to,at),ab=sub(to,at),den=Math.max(1e-12,dot(ab,ab)),t=clamp(dot(sub(p,at),ab)/den,0,1),center=at.map((v,i)=>v+ab[i]*t),r0=Math.max(.001,Number(shape.radius)||.25),r1=Math.max(.001,Number(shape.end_radius??r0));
  return len(sub(p,center))-(r0+(r1-r0)*t);
 }
 const size=finiteVec(shape.size,[1,1,1]).map(v=>Math.max(.001,Math.abs(v)));
 const q=sub(p,at);
 if(type==='box'){
  const h=size.map(v=>v*.5),round=clamp(Number(shape.round)||0,0,Math.min(...h)),d=q.map((v,i)=>Math.abs(v)-h[i]+round),outside=len(d.map(v=>Math.max(0,v)));
  return outside+Math.min(Math.max(...d),0)-round;
 }
 if(type==='torus'){
  const major=Math.max(.001,Number(shape.radius)||size[0]*.35),minor=Math.max(.001,Number(shape.tube_radius)||size[1]*.12);
  return Math.hypot(Math.hypot(q[0],q[2])-major,q[1])-minor;
 }
 const r=size.map(v=>v*.5),k0=Math.hypot(q[0]/r[0],q[1]/r[1],q[2]/r[2]),k1=Math.hypot(q[0]/(r[0]*r[0]),q[1]/(r[1]*r[1]),q[2]/(r[2]*r[2]));
 return k1<1e-9?-Math.min(...r):k0*(k0-1)/k1;
}
function fieldAt(shapes,p){
 let value=Infinity;
 for(const shape of shapes)if((shape.operation||'add')==='add')value=smoothMin(value,shapeDistance(shape,p),clamp(Number(shape.blend)||0,0,2));
 for(const shape of shapes)if(shape.operation==='cut')value=Math.max(value,-shapeDistance(shape,p));
 return value;
}
function boundsFor(shapes){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const s of shapes){if((s.operation||'add')!=='add')continue;const at=finiteVec(s.at,[0,0,0]);let ext;
  if(s.type==='capsule'||s.type==='limb'){const to=finiteVec(s.to,at),r=Math.max(.001,Number(s.radius)||.25,Number(s.end_radius??s.radius)||.25);ext=[r,r,r];for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],at[k],to[k])-ext[k];hi[k]=Math.max(hi[k],at[k],to[k])+ext[k]}}
  else if(s.type==='torus'){const r=Math.max(.001,Number(s.radius)||.5)+Math.max(.001,Number(s.tube_radius)||.1);ext=[r,r,r]}
  else ext=finiteVec(s.size,[1,1,1]).map(v=>Math.abs(v)*.5+Math.max(0,Number(s.blend)||0));
  if(!(s.type==='capsule'||s.type==='limb'))for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],at[k]-ext[k]);hi[k]=Math.max(hi[k],at[k]+ext[k])}
 }
 if(!Number.isFinite(lo[0]))throw Error('At least one additive shape is required');
 const span=hi.map((v,i)=>Math.max(.05,v-lo[i])),pad=Math.max(...span)*.035+.025;
 return{lo:lo.map(v=>v-pad),hi:hi.map(v=>v+pad)};
}
function edgeKey(a,b){return a<b?a+':'+b:b+':'+a}
function interpolate(a,b,va,vb){const t=clamp(va/(va-vb),0,1);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]}
function gradient(field,p,h){const e=h*.35;return[field([p[0]+e,p[1],p[2]])-field([p[0]-e,p[1],p[2]]),field([p[0],p[1]+e,p[2]])-field([p[0],p[1]-e,p[2]]),field([p[0],p[1],p[2]+e])-field([p[0],p[1],p[2]-e])]}
function nearestColor(shapes,p,fallback){let best=Infinity,color=fallback;for(const s of shapes){if((s.operation||'add')!=='add'||!s.color)continue;const d=shapeDistance(s,p);if(d<best){best=d;color=s.color}}return color}
export function buildOrganicMesh(input={}){
 const shapes=Array.isArray(input.shapes)?input.shapes:[];if(!shapes.length||shapes.length>72)throw Error('Organic sculpt needs 1–72 shapes');
 for(const [i,s] of shapes.entries()){
  if(!s||!['ellipsoid','capsule','limb','box','torus'].includes(s.type||'ellipsoid'))throw Error('Shape '+i+' has an unsupported type');
  if(s.at!==undefined&&(!Array.isArray(s.at)||s.at.length!==3||!s.at.every(Number.isFinite))||s.to!==undefined&&(!Array.isArray(s.to)||s.to.length!==3||!s.to.every(Number.isFinite)))throw Error('Shape '+i+' has invalid coordinates');
  if(s.size!==undefined&&(!Array.isArray(s.size)||s.size.length!==3||!s.size.every(v=>Number.isFinite(v)&&Math.abs(v)>.001)))throw Error('Shape '+i+' has invalid size');
  if(s.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(s.color))throw Error('Shape '+i+' color must be a six-digit hex value');
  if(s.operation!==undefined&&!['add','cut'].includes(s.operation))throw Error('Shape '+i+' operation must be add or cut');
 }
 const {lo,hi}=boundsFor(shapes),detail=clamp(Math.round(Number(input.detail)||28),12,48),span=hi.map((v,i)=>v-lo[i]),longest=Math.max(...span),dims=span.map(v=>Math.max(6,Math.ceil((v/longest)*detail))),[nx,ny,nz]=dims;
 const sx=span[0]/nx,sy=span[1]/ny,sz=span[2]/nz,step=Math.min(sx,sy,sz),count=(nx+1)*(ny+1)*(nz+1);
 if(count>150000)throw Error('Sculpt resolution is too high; reduce detail');
 const index=(x,y,z)=>(z*(ny+1)+y)*(nx+1)+x,points=new Array(count),values=new Float32Array(count);
 for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){const id=index(x,y,z),p=[lo[0]+x*sx,lo[1]+y*sy,lo[2]+z*sz];points[id]=p;values[id]=fieldAt(shapes,p)}
 const positions=[],indices=[],uvs=[],faceColors=[],vertexCache=new Map(),fallback=/^#[0-9a-f]{6}$/i.test(input.color||'')?input.color:'#b8b8c8',field=p=>fieldAt(shapes,p);
 const vertex=(a,b,va,vb)=>{const key=edgeKey(a,b);if(vertexCache.has(key))return vertexCache.get(key);const p=interpolate(points[a],points[b],va,vb),id=positions.length/3;positions.push(...p);uvs.push((p[0]-lo[0])/span[0],(p[2]-lo[2])/span[2]);vertexCache.set(key,id);return id};
 const tets=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]],corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
 const emit=(ids)=>{const a=positions.slice(ids[0]*3,ids[0]*3+3),b=positions.slice(ids[1]*3,ids[1]*3+3),c=positions.slice(ids[2]*3,ids[2]*3+3),ab=sub(b,a),ac=sub(c,a),normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],center=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3],g=gradient(field,center,step);if(dot(normal,g)<0)[ids[1],ids[2]]=[ids[2],ids[1]];indices.push(...ids);faceColors.push(nearestColor(shapes,center,fallback))};
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const ids=corners.map(c=>index(x+c[0],y+c[1],z+c[2])),cubeValues=ids.map(id=>values[id]);if(cubeValues.every(v=>v>=0)||cubeValues.every(v=>v<0))continue;
  for(const tet of tets){const inside=[],outside=[];for(const j of tet)(cubeValues[j]<0?inside:outside).push(j);if(!inside.length||!outside.length)continue;
   if(inside.length===1){const a=inside[0];emit(outside.map(b=>vertex(ids[a],ids[b],cubeValues[a],cubeValues[b])))}
   else if(inside.length===3){const a=outside[0];emit(inside.map(b=>vertex(ids[a],ids[b],cubeValues[a],cubeValues[b])))}
   else{const [a,b]=inside,[c,d]=outside,p0=vertex(ids[a],ids[c],cubeValues[a],cubeValues[c]),p1=vertex(ids[a],ids[d],cubeValues[a],cubeValues[d]),p2=vertex(ids[b],ids[c],cubeValues[b],cubeValues[c]),p3=vertex(ids[b],ids[d],cubeValues[b],cubeValues[d]);emit([p0,p1,p2]);emit([p1,p3,p2])}
  }
 }
 if(!indices.length)throw Error('Sculpt produced no surface; check shape positions and sizes');
 if(positions.length/3>150000||indices.length/3>300000)throw Error('Sculpt exceeds the 150,000 vertex / 300,000 triangle safety limit');
 return{positions,indices,uvs,faceColors,vertexCount:positions.length/3,triangleCount:indices.length/3,bounds:{min:lo,max:hi},detail,dims};
}
