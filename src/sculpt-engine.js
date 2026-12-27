const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite3=(v,fallback=[0,0,0])=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(Number(x)))?v.map(Number):fallback.slice();
function vertexNormals(positions,indices){
 const normals=new Float64Array(positions.length);
 for(let i=0;i+2<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  if(a<0||b<0||c<0||a+2>=positions.length||b+2>=positions.length||c+2>=positions.length)continue;
  const ab=[positions[b]-positions[a],positions[b+1]-positions[a+1],positions[b+2]-positions[a+2]];
  const ac=[positions[c]-positions[a],positions[c+1]-positions[a+1],positions[c+2]-positions[a+2]];
  const n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
  for(const id of [a,b,c])for(let k=0;k<3;k++)normals[id+k]+=n[k];
 }
 for(let i=0;i<normals.length;i+=3){const len=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;normals[i]/=len;normals[i+1]/=len;normals[i+2]/=len}
 return normals;
}
function makeAdjacency(vertexCount,indices){
 const sets=Array.from({length:vertexCount},()=>new Set());
 for(let i=0;i+2<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3);if([a,b,c].some(n=>!Number.isInteger(n)||n<0||n>=vertexCount))continue;sets[a].add(b);sets[a].add(c);sets[b].add(a);sets[b].add(c);sets[c].add(a);sets[c].add(b)}
 return sets.map(s=>[...s]);
}
function sculptMeshStroke(input,options={}){
 if(!input||!Array.isArray(input.positions)||!Array.isArray(input.indices)||input.positions.length<9||input.positions.length%3||input.indices.length<3||input.indices.length%3)throw new Error('Sculpt requires valid indexed triangle mesh data');
 const positions=input.positions.map(Number),indices=input.indices;
 if(positions.some(v=>!Number.isFinite(v))||indices.some(v=>!Number.isInteger(v)||v<0||v>=positions.length/3))throw new Error('Sculpt mesh contains invalid vertex or triangle data');
 const center=finite3(options.center),normal=finite3(options.normal,[0,1,0]),normalLength=Math.hypot(...normal)||1,n=normal.map(v=>v/normalLength);
 const radius=clamp(Number(options.radius)||.5,.001,10000),strength=clamp(Number(options.strength)||0,-1,1),mode=['inflate','smooth','flatten','noise','grab','pinch','twist'].includes(options.mode)?options.mode:'inflate',falloffMode=['smooth','linear','sharp','constant'].includes(options.falloff)?options.falloff:'smooth';
 const result={...input,positions:positions.slice(),indices:indices.slice()},p=result.positions,count=p.length/3,normals=vertexNormals(positions,indices),adjacency=mode==='smooth'?makeAdjacency(count,indices):null;
 const offset=finite3(options.offset),seed=(Math.trunc(Number(options.seed)||1)>>>0)||1,hash=i=>{let x=(i+seed)>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);x^=x>>>16;return (x>>>0)/4294967295};
 const before=positions.slice(),smoothTargets=mode==='smooth'?adjacency.map((neighbors,i)=>neighbors.length?[0,1,2].map(k=>neighbors.reduce((sum,id)=>sum+before[id*3+k],0)/neighbors.length):before.slice(i*3,i*3+3)):null;
 let affected=0;
 for(let i=0;i<count;i++){
  const j=i*3,dx=before[j]-center[0],dy=before[j+1]-center[1],dz=before[j+2]-center[2],distance=Math.hypot(dx,dy,dz);
  if(distance>=radius)continue;
  const falloff=brushFalloff(distance,radius,falloffMode),amount=strength*falloff;
  if(Math.abs(amount)<1e-10)continue;
  if(mode==='inflate'){p[j]+=normals[j]*amount;p[j+1]+=normals[j+1]*amount;p[j+2]+=normals[j+2]*amount}
  else if(mode==='smooth'){const target=smoothTargets[i];for(let k=0;k<3;k++)p[j+k]=before[j+k]+(target[k]-before[j+k])*Math.abs(amount)}
  else if(mode==='flatten'){const signed=dx*n[0]+dy*n[1]+dz*n[2];for(let k=0;k<3;k++)p[j+k]-=n[k]*signed*amount}
  else if(mode==='noise'){const value=(hash(i)*2-1)*amount;for(let k=0;k<3;k++)p[j+k]+=normals[j+k]*value}
  else if(mode==='grab'){for(let k=0;k<3;k++)p[j+k]+=offset[k]*falloff}
  else if(mode==='pinch'){const len=distance||1;for(let k=0;k<3;k++)p[j+k]-=(before[j+k]-center[k])/len*amount}
  else if(mode==='twist'){const angle=amount*Math.PI,cos=Math.cos(angle),sin=Math.sin(angle),dot=dx*n[0]+dy*n[1]+dz*n[2],cross=[n[1]*dz-n[2]*dy,n[2]*dx-n[0]*dz,n[0]*dy-n[1]*dx];for(let k=0;k<3;k++){const v=[dx,dy,dz][k];p[j+k]=center[k]+v*cos+cross[k]*sin+n[k]*dot*(1-cos)}}
  affected++;
 }
 if(!affected)return {...result,affectedVertices:0};
 return {...result,affectedVertices:affected};
}
function brushFalloff(distance,radius,mode='smooth'){if(!Number.isFinite(distance)||!Number.isFinite(radius)||radius<=0||distance<0||distance>=radius)return 0;const t=clamp(1-distance/radius,0,1);if(mode==='linear')return t;if(mode==='sharp')return t*t*t;if(mode==='constant')return 1;return t*t*(3-2*t)}
export { sculptMeshStroke, vertexNormals, makeAdjacency, brushFalloff };
