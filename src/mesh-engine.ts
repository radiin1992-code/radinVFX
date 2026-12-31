export type MeshModifier={type:string;amount?:number;seed?:number;radius?:number;center?:number[];delta?:number[];brush?:string};
export type MeshData={positions:number[];indices:number[];vertexCount:number;triangleCount:number;faceColors?:string[];uvs?:number[];blockified?:boolean;blockCount?:number;studCount?:number;blockPitch?:number};
const TAU=Math.PI*2;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const finite=(v:unknown,d:number)=>Number.isFinite(Number(v))?Number(v):d;
function pushQuad(indices:number[],a:number,b:number,c:number,d:number){indices.push(a,b,d,b,c,d)}
function lathe(profile:[number,number][],segments:number):MeshData{
 const positions:number[]=[],indices:number[]=[];
 for(let j=0;j<profile.length;j++){const [r,y]=profile[j];for(let i=0;i<=segments;i++){const a=i/segments*TAU;positions.push(Math.cos(a)*r,y,Math.sin(a)*r)}}
 const row=segments+1;for(let j=0;j<profile.length-1;j++)for(let i=0;i<segments;i++){const a=j*row+i,b=a+row;pushQuad(indices,a,b,b+1,a+1)}
 return finish(positions,indices);
}
function finish(positions:number[],indices:number[]):MeshData{return{positions,indices,vertexCount:positions.length/3,triangleCount:indices.length/3}}
function finishEdited(source:MeshData,positions=source.positions,indices=source.indices):MeshData{
 const result=finish(positions,indices);
 if(source.uvs&&source.uvs.length===positions.length/3*2)result.uvs=[...source.uvs];
 if(source.faceColors&&source.faceColors.length===indices.length/3)result.faceColors=[...source.faceColors];
 if(source.blockified){result.blockified=true;result.blockCount=source.blockCount;result.studCount=source.studCount;result.blockPitch=source.blockPitch}
 return result;
}
function icosphere(detail:number):MeshData{
 const t=(1+Math.sqrt(5))/2;
 let vertices:number[][]=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
 let faces:number[][]=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
 const normalize=(v:number[])=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
 vertices=vertices.map(normalize);
 const levels=clamp(Math.round(Math.log2(Math.max(8,detail)/8)),0,3);
 for(let level=0;level<levels;level++){
  const cache=new Map<string,number>(),mid=(a:number,b:number)=>{const key=a<b?a+":"+b:b+":"+a;if(cache.has(key))return cache.get(key)!;const v=normalize(vertices[a].map((x,i)=>(x+vertices[b][i])*.5));const id=vertices.length;vertices.push(v);cache.set(key,id);return id};
  const next:number[][]=[];for(const [a,b,c] of faces){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca])}faces=next;
 }
 return finish(vertices.flat(),faces.flat());
}
function sphere(detail:number,icosphere=false):MeshData{
 const seg=icosphere?Math.max(12,detail*2):detail*2,rings=detail;
 const positions:number[]=[],indices:number[]=[];
 for(let y=0;y<=rings;y++){const v=y/rings,phi=v*Math.PI;for(let x=0;x<=seg;x++){const u=x/seg*TAU;positions.push(Math.sin(phi)*Math.cos(u),Math.cos(phi),Math.sin(phi)*Math.sin(u))}}
 const row=seg+1;for(let y=0;y<rings;y++)for(let x=0;x<seg;x++){const a=y*row+x,b=a+row;pushQuad(indices,a,b,b+1,a+1)}
 return finish(positions,indices);
}
function torus(detail:number,minor=.28):MeshData{
 const radial=detail, tubular=detail*2,positions:number[]=[],indices:number[]=[];
 for(let i=0;i<=radial;i++){const u=i/radial*TAU;for(let j=0;j<=tubular;j++){const v=j/tubular*TAU;const r=1+minor*Math.cos(v);positions.push(r*Math.cos(u),minor*Math.sin(v),r*Math.sin(u))}}
 const row=tubular+1;for(let i=0;i<radial;i++)for(let j=0;j<tubular;j++){const a=i*row+j,b=a+row;pushQuad(indices,a,b,b+1,a+1)}
 return finish(positions,indices);
}
function cylinder(detail:number,top=1,bottom=1):MeshData{
 const profile:[number,number][]=[[0,-.5],[bottom,-.5],[bottom*.96,-.46],[top*.96,.46],[top,.5],[0,.5]];
 return lathe(profile,detail*2);
}
function plane(detail:number):MeshData{
 const n=detail,positions:number[]=[],indices:number[]=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)positions.push(x/n-0.5,0,z/n-0.5);
 const row=n+1;for(let z=0;z<n;z++)for(let x=0;x<n;x++){const a=z*row+x;pushQuad(indices,a,a+row,a+row+1,a+1)}
 return finish(positions,indices);
}
function helix(detail:number):MeshData{
 const turns=3,steps=detail*turns,radial=8,radius=.62,tube=.12,positions:number[]=[],indices:number[]=[];
 for(let i=0;i<=steps;i++){const t=i/steps*turns*TAU,center=[radius*Math.cos(t),i/steps-0.5,radius*Math.sin(t)];for(let j=0;j<=radial;j++){const a=j/radial*TAU;positions.push(center[0]+tube*Math.cos(a)*Math.cos(t),center[1]+tube*Math.sin(a),center[2]+tube*Math.cos(a)*Math.sin(t))}}
 const row=radial+1;for(let i=0;i<steps;i++)for(let j=0;j<radial;j++){const a=i*row+j,b=a+row;pushQuad(indices,a,b,b+1,a+1)}
 return finish(positions,indices);
}
function torusKnot(detail:number):MeshData{
 const steps=detail*4,radial=10,positions:number[]=[],indices:number[]=[],p=2,q=3;
 const point=(t:number)=>{const a=p*t,b=q*t;return[(2+Math.cos(b))*Math.cos(a)*.38,Math.sin(b)*.38,(2+Math.cos(b))*Math.sin(a)*.38]};
 for(let i=0;i<=steps;i++){
  const t=i/steps*TAU,center=point(t),before=point(t-.001),after=point(t+.001);
  let tx=after[0]-before[0],ty=after[1]-before[1],tz=after[2]-before[2],tl=Math.hypot(tx,ty,tz)||1;tx/=tl;ty/=tl;tz/=tl;
  let nx=-tz,ny=0,nz=tx,nl=Math.hypot(nx,ny,nz)||1;nx/=nl;nz/=nl;
  const bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx;
  for(let j=0;j<=radial;j++){const a=j/radial*TAU,c=Math.cos(a)*.09,ss=Math.sin(a)*.09;positions.push(center[0]+nx*c+bx*ss,center[1]+ny*c+by*ss,center[2]+nz*c+bz*ss)}
 }
 const row=radial+1;for(let i=0;i<steps;i++)for(let j=0;j<radial;j++){const a=i*row+j,b=a+row;pushQuad(indices,a,b,b+1,a+1)}
 return finish(positions,indices);
}
function gear(detail:number):MeshData{
 const teeth=clamp(Math.round(detail/2),6,32),profile:[number,number][]=[];
 for(let i=0;i<teeth*4;i++){const a=i/(teeth*4)*TAU;const k=i%4,r=k===0||k===3?.78:1;profile.push([r,.5*Math.cos(a)])}
 return lathe(profile,Math.max(24,teeth*4));
}
function star(detail:number):MeshData{
 const points=clamp(Math.round(detail/2),5,32),profile:[number,number][]=[];
 for(let i=0;i<=points*2;i++){const a=i/(points*2)*TAU, r=i%2===0?1:.42;profile.push([r,.5*Math.cos(a)])}
 return lathe(profile,Math.max(24,points*4));
}
function heart(detail:number):MeshData{
 const count=detail*4,positions:number[]=[],indices:number[]=[];
 for(let side=0;side<2;side++)for(let i=0;i<count;i++){const t=i/count*TAU,x=16*Math.pow(Math.sin(t),3)/18,y=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/18;positions.push(x,y,side?-.12:.12)}
 const front=count*2,back=front+1;positions.push(0,0,.12,0,0,-.12);
 for(let i=0;i<count;i++){const n=(i+1)%count;indices.push(front,n,i);indices.push(back,count+i,count+n);indices.push(i,count+i,count+n);indices.push(i,count+n,n)}
 return finish(positions,indices);
}


function poly(vertices:number[][],faces:number[][]):MeshData{
 const positions:number[]=[],indices:number[]=[];
 for(const face of faces){if(face.length<3)continue;const base=positions.length/3;for(const id of face)positions.push(...vertices[id]);for(let i=1;i<face.length-1;i++)indices.push(base,base+i,base+i+1)}
 return finish(positions,indices);
}
function pyramid(detail:number,octa=false):MeshData{
 if(octa)return poly([[0,1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,-1,0]],[[0,1,2],[0,2,3],[0,3,4],[0,4,1],[5,2,1],[5,3,2],[5,4,3],[5,1,4]]);
 const n=clamp(Math.round(detail/2),3,32),v:number[][]=[[0,.5,0]],faces:number[][]=[];
 for(let i=0;i<n;i++){const a=i/n*TAU;v.push([Math.cos(a)*.5,-.5,Math.sin(a)*.5])}
 for(let i=0;i<n;i++)faces.push([0,1+i,1+(i+1)%n]);
 faces.push(Array.from({length:n},(_,i)=>n-i));
 return poly(v,faces);
}
function mobius(detail:number):MeshData{
 const seg=detail*3,width=12,p:number[]=[],idx:number[]=[];
 for(let i=0;i<=seg;i++){const u=i/seg*TAU;for(let j=0;j<=width;j++){const v=(j/width-.5)*.55,half=u/2,r=1+v*Math.cos(half);p.push(r*Math.cos(u),v*Math.sin(half),r*Math.sin(u))}}
 const row=width+1;for(let i=0;i<seg;i++)for(let j=0;j<width;j++){const a=i*row+j;pushQuad(idx,a,a+row,a+row+1,a+1)}
 return finish(p,idx);
}
function terrain(detail:number):MeshData{
 const n=Math.max(12,detail*2),p:number[]=[],idx:number[]=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){const u=x/n*4-2,v=z/n*4-2,h=.11*Math.sin(u*2.7)*Math.cos(v*2.2)+.055*Math.sin(u*6+v*3);p.push(u*.25,h,v*.25)}
 const row=n+1;for(let z=0;z<n;z++)for(let x=0;x<n;x++){const a=z*row+x;pushQuad(idx,a,a+row,a+row+1,a+1)}
 return finish(p,idx);
}
function stairs(detail:number):MeshData{
 const count=clamp(Math.round(detail/3),3,18),p:number[]=[],idx:number[]=[];
 for(let s=0;s<count;s++){const x0=-.5+s/count,x1=-.5+(s+1)/count,y0=-.5+s/count,y1=-.5+(s+1)/count,z0=-.22,z1=.22,base=p.length/3;
  p.push(x0,y0,z0,x1,y0,z0,x1,y1,z0,x0,y1,z0,x0,y0,z1,x1,y0,z1,x1,y1,z1,x0,y1,z1);
  const f=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
  for(const q of f)for(let k=1;k<q.length-1;k++)idx.push(base+q[0],base+q[k],base+q[k+1]);
 }
 return finish(p,idx);
}
function arrow(detail:number):MeshData{
 const shaft=lathe([[0,-.5],[.13,-.5],[.13,.18],[.3,.18],[0,.5]],detail*2);
 return shaft;
}


export function blockifyMeshData(mesh:MeshData,resolution=16):MeshData{
 if(mesh.blockified)return mesh;
 const src=mesh.positions,idx=mesh.indices;if(src.length<9||idx.length<3||src.length%3||idx.length%3)throw Error("Cannot blockify invalid mesh geometry");
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<src.length;i+=3)for(let k=0;k<3;k++){const v=src[i+k];if(!Number.isFinite(v))throw Error("Mesh contains non-finite vertices");min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v)}
 const span=Math.max(max[0]-min[0],max[1]-min[1],max[2]-min[2],1e-5),res=clamp(Math.round(finite(resolution,16)),8,18),pitch=span/res,cells=new Set<string>(),cellColors=new Map<string,string>(),sourceFaceColors=Array.isArray(mesh.faceColors)&&mesh.faceColors.length===idx.length/3,key=(x:number,y:number,z:number)=>x+","+y+","+z,cellOf=(v:number,k:number)=>clamp(Math.floor((v-min[k])/pitch),0,res-1);
 for(let t=0;t<idx.length;t+=3){const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;if(a<0||b<0||c<0||a+2>=src.length||b+2>=src.length||c+2>=src.length)continue;const A=[src[a],src[a+1],src[a+2]],B=[src[b],src[b+1],src[b+2]],C=[src[c],src[c+1],src[c+2]],edge=(u:number[],v:number[])=>Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]),steps=clamp(Math.ceil(Math.max(edge(A,B),edge(B,C),edge(C,A))/pitch*1.8),1,32);for(let i=0;i<=steps&&cells.size<10000;i++)for(let j=0;j<=steps-i&&cells.size<10000;j++){const u=i/steps,v=j/steps,w=1-u-v,x=A[0]*w+B[0]*u+C[0]*v,y=A[1]*w+B[1]*u+C[1]*v,z=A[2]*w+B[2]*u+C[2]*v;{const cell=key(cellOf(x,0),cellOf(y,1),cellOf(z,2));cells.add(cell);if(sourceFaceColors&&!cellColors.has(cell))cellColors.set(cell,mesh.faceColors![t/3]||'#ffffff')}}if(cells.size>=10000)break}
 if(!cells.size)cells.add(key(Math.floor(res/2),Math.floor(res/2),Math.floor(res/2)));
 const positions:number[]=[],indices:number[]=[],uvs:number[]=[],faceColors:string[]=[],face=(q:number[][],color?:string)=>{const base=positions.length/3;for(const p of q)positions.push(...p);uvs.push(0,0,1,0,1,1,0,1);indices.push(base,base+1,base+2,base,base+2,base+3);if(sourceFaceColors)faceColors.push(color||'#ffffff',color||'#ffffff')},has=(x:number,y:number,z:number)=>cells.has(key(x,y,z)),dirs:number[][]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];let studs=0;
 for(const entry of cells){const [ix,iy,iz]=entry.split(",").map(Number),x0=min[0]+ix*pitch,x1=x0+pitch,y0=min[1]+iy*pitch,y1=y0+pitch,z0=min[2]+iz*pitch,z1=z0+pitch,faces:number[][][]=[[[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]],[[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[x0,y0,z0]],[[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],[[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]];for(let f=0;f<6;f++){const d=dirs[f];if(!has(ix+d[0],iy+d[1],iz+d[2]))face(faces[f],cellColors.get(entry))}if(!has(ix,iy+1,iz)){const w=pitch*.44,h=pitch*.18,cx=(x0+x1)/2,cz=(z0+z1)/2,sx0=cx-w/2,sx1=cx+w/2,sz0=cz-w/2,sz1=cz+w/2,sy0=y1,sy1=y1+h;face([[sx1,sy0,sz0],[sx1,sy1,sz0],[sx1,sy1,sz1],[sx1,sy0,sz1]],cellColors.get(entry));face([[sx0,sy0,sz1],[sx0,sy1,sz1],[sx0,sy1,sz0],[sx0,sy0,sz0]],cellColors.get(entry));face([[sx0,sy1,sz1],[sx1,sy1,sz1],[sx1,sy1,sz0],[sx0,sy1,sz0]],cellColors.get(entry));face([[sx0,sy0,sz1],[sx1,sy0,sz1],[sx1,sy1,sz1],[sx0,sy1,sz1]],cellColors.get(entry));face([[sx1,sy0,sz0],[sx0,sy0,sz0],[sx0,sy1,sz0],[sx1,sy1,sz0]],cellColors.get(entry));studs++}}
 return{...finish(positions,indices),uvs,...(sourceFaceColors?{faceColors}:{}),blockified:true,blockCount:cells.size,studCount:studs,blockPitch:pitch};
}

export function createMeshData(type:string,requestedDetail=24,modifiers:MeshModifier[]=[]):MeshData{
 const detail=clamp(Math.round(finite(requestedDetail,24)),6,64);
 let data:MeshData;
 switch(type){
 case "Sphere":case "Head":case "UVSphere":data=sphere(detail);break;
 case "Icosphere":data=icosphere(detail);break;
 case "Torus":data=torus(detail);break;
 case "TorusKnot":data=torusKnot(detail);break
 case "Cylinder":case "Tube":data=cylinder(detail);break;
 case "Cone":data=cylinder(detail,0,1);break;
 case "Capsule":{const p:[number,number][]=[];for(let i=0;i<=detail;i++){const a=i/detail*Math.PI;p.push([Math.sin(a)*.5,.5+Math.cos(a)*.5])}for(let i=0;i<=detail;i++){const a=i/detail*Math.PI;p.push([Math.sin(a)*.5,-.5+Math.cos(a)*.5])}data=lathe(p,detail*2);break}
 case "Plane":case "Grid":data=plane(detail);break;
 case "Pyramid":data=pyramid(detail);break;
 case "Octahedron":case "Diamond":data=pyramid(detail,true);break;
 case "Prism":data=cylinder(detail,1,1);break;
 case "Pipe":data=lathe([[.5,-.5],[.5,.5],[.34,.5],[.34,-.5],[.5,-.5]],detail*2);break;
 case "Dome":{const profile:[number,number][]=[];for(let i=0;i<=detail;i++){const a=i/detail*Math.PI/2;profile.push([Math.cos(a),Math.sin(a)*.5])}data=lathe([[0,0],...profile,[0,.5]],detail*2);break}
 case "Bowl":{const profile:[number,number][]=[[0,-.5],[.5,-.5]];for(let i=1;i<=detail;i++){const a=i/detail*Math.PI/2;profile.push([.5*Math.cos(a),-.5+.5*Math.sin(a)])}data=lathe(profile,detail*2);break}
 case "Vase":data=lathe([[.18,-.5],[.24,-.35],[.48,-.05],[.42,.22],[.2,.35],[.28,.5],[.2,.5]],detail*2);break;
 case "Mobius":data=mobius(detail);break;
 case "Terrain":data=terrain(detail);break;
 case "Stairs":data=stairs(detail);break;
 case "Arrow":data=arrow(detail);break;
 case "Ring":data=torus(detail,.07);break;
 case "Helix":data=helix(detail);break;
 case "Gear":data=gear(detail);break;
 case "Star":data=star(detail);break;
 case "Heart":data=heart(detail);break;
 case "Crystal":{data=cylinder(detail,.05,1);data=deform(data,[{type:"taper",amount:.9},{type:"noise",amount:.08,seed:7}]);break}
 case "Wedge":data=finish([-.5,-.5,-.5,.5,-.5,-.5,-.5,-.5,.5,.5,-.5,.5,-.5,.5,.5,.5,.5,.5],[0,2,1,1,2,3,0,1,5,0,5,4,0,4,2,2,4,5,1,3,5,3,4,5]);break;
 case "Brick":data=finish([-.5,-.5,-.5,.5,-.5,-.5,.5,.5,-.5,-.5,.5,-.5,-.5,-.5,.5,.5,-.5,.5,.5,.5,.5,-.5,.5,.5],[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0]);break;
 default:data=sphere(detail);break;
 }
 const modified=modifiers.length?deform(data,modifiers):data;return blockifyMeshData(modified,Math.min(18,Math.max(10,detail)));
}
export function deform(input:MeshData,modifiers:MeshModifier[]):MeshData{
 const report=validateMeshData(input);if(!report.valid)throw Error('Cannot deform invalid mesh data: '+JSON.stringify({invalidVertices:report.invalidVertices,invalidIndices:report.invalidIndices}));
 let p=input.positions.slice(),indices=input.indices.slice();
 for(const m of modifiers){
  const amount=clamp(finite(m.amount,.2),-4,4);
  if(m.brush){
   const mode=m.brush,center=(m.center||[0,0,0]).map(Number),radius=Math.max(1e-4,Math.abs(Number(m.radius)||1)),strength=clamp(Number(m.amount)||0,-2,2),old=p.slice(),adj=Array.from({length:p.length/3},()=>new Set()),normals=Array.from({length:p.length/3},()=>[0,0,0]);
   for(let q=0;q<indices.length;q+=3){const ia=indices[q],ib=indices[q+1],ic=indices[q+2],A=old.slice(ia*3,ia*3+3),B=old.slice(ib*3,ib*3+3),C=old.slice(ic*3,ic*3+3),ab=B.map((v,k)=>v-A[k]),ac=C.map((v,k)=>v-A[k]),n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(const id of [ia,ib,ic]){adj[id].add(ia);adj[id].add(ib);adj[id].add(ic);for(let k=0;k<3;k++)normals[id][k]+=n[k]}}
   const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)},delta=(m.delta||[0,strength,0]).map(Number),falloff=d=>{const t=clamp(1-d/radius,0,1);return t*t*(3-2*t)};
   const avgNormal=unit(normals.reduce((sum,n)=>sum.map((v,k)=>v+n[k]),[0,0,0]));
   for(let v=0;v<p.length/3;v++){const off=v*3,pos=old.slice(off,off+3),rel=pos.map((x,k)=>x-center[k]),dist=Math.hypot(...rel);if(dist>=radius)continue;const w=falloff(dist)*strength,n=unit(normals[v]),neighbors=[...adj[v]];
    if(mode==='smooth'){if(neighbors.length){const mean=[0,1,2].map(k=>neighbors.reduce((s,id)=>s+old[id*3+k],0)/neighbors.length);for(let k=0;k<3;k++)p[off+k]=pos[k]+(mean[k]-pos[k])*clamp(w,0,1)}}
    else if(mode==='inflate'){for(let k=0;k<3;k++)p[off+k]=pos[k]+n[k]*w}
    else if(mode==='flatten'){const distance=(pos[0]-center[0])*avgNormal[0]+(pos[1]-center[1])*avgNormal[1]+(pos[2]-center[2])*avgNormal[2];for(let k=0;k<3;k++)p[off+k]=pos[k]-avgNormal[k]*distance*clamp(w,0,1)}
    else if(mode==='grab'){for(let k=0;k<3;k++)p[off+k]=pos[k]+delta[k]*falloff(dist)}
    else if(mode==='pinch'){const toward=unit(rel);for(let k=0;k<3;k++)p[off+k]=pos[k]-toward[k]*w}
    else if(mode==='twist'){const angle=w,c=Math.cos(angle),s=Math.sin(angle),x=rel[0],z=rel[2];p[off]=center[0]+x*c-z*s;p[off+2]=center[2]+x*s+z*c}
    else if(mode==='noise'){const seed=Number(m.seed)||17,noise=Math.sin(v*12.9898+seed)*43758.5453,amount=(noise-Math.floor(noise))*2-1;for(let k=0;k<3;k++)p[off+k]=pos[k]+n[k]*amount*w}
   }continue;
  }
  if(m.type==="subdivide"){
   const rustSubdivide=typeof window!=="undefined"?(window as any).radinRustMeshSubdivide:null;
   const rustResult=typeof rustSubdivide==="function"?rustSubdivide(p,indices):null;
   if(rustResult){p=rustResult.positions;indices=rustResult.indices;continue}
   if(p.length/3>25000)continue;
   const nextP=p.slice(),cache=new Map<string,number>(),mid=(a:number,b:number)=>{const key=a<b?a+":"+b:b+":"+a;if(cache.has(key))return cache.get(key)!;const id=nextP.length/3;for(let k=0;k<3;k++)nextP.push((p[a*3+k]+p[b*3+k])*.5);cache.set(key,id);return id};
   const nextI:number[]=[];for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2],ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);nextI.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca)}
   p=nextP;indices=nextI;continue;
  }
  if(m.type==="merge"){
   const map=new Map<string,number>(),nextP:number[]=[],remap:number[]=[];
   for(let i=0;i<p.length;i+=3){const key=[p[i],p[i+1],p[i+2]].map(v=>Math.round(v*10000)).join(",");let id=map.get(key);if(id===undefined){id=nextP.length/3;map.set(key,id);nextP.push(p[i],p[i+1],p[i+2])}remap.push(id)}
   const nextI:number[]=[];for(let i=0;i<indices.length;i+=3){const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];if(a!==b&&b!==c&&c!==a)nextI.push(a,b,c)}
   p=nextP;indices=nextI;continue;
  }

  if(["mirrorX","mirrorY","mirrorZ"].includes(m.type)){
   const axis=m.type==="mirrorX"?0:m.type==="mirrorY"?1:2,original=p.slice(),baseCount=original.length/3,baseIndices=indices.slice();
   for(let i=0;i<original.length;i+=3){const v=[original[i],original[i+1],original[i+2]];v[axis]*=-1;p.push(...v)}
   for(let i=0;i<baseIndices.length;i+=3)indices.push(baseIndices[i]+baseCount,baseIndices[i+2]+baseCount,baseIndices[i+1]+baseCount);
   continue;
  }
  if(m.type==="flipNormals"){const rustFlip=typeof window!=="undefined"?(window as any).radinRustMeshFlipNormals:null;if(typeof rustFlip==="function"&&rustFlip(indices))continue;for(let i=0;i<indices.length;i+=3){const t=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=t}continue}
  if(m.type==="decimate"){const keep=clamp(1-Math.abs(amount),.05,1),next:number[]=[];for(let i=0;i<indices.length;i+=3){const h=Math.abs(Math.sin((i+1)*(finite(m.seed,17)+.123))*43758.5453)%1;if(h<keep||i===0)next.push(indices[i],indices[i+1],indices[i+2])}indices=next;continue}
  if(m.type==="center"||m.type==="normalize"){const rustTransform=typeof window!=="undefined"?(window as any).radinRustMeshTransform:null;if(typeof rustTransform==="function"&&rustTransform(p,m.type))continue;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[i+k]);max[k]=Math.max(max[k],p[i+k])}const mid=min.map((v,k)=>(v+max[k])*.5),span=Math.max(...max.map((v,k)=>v-min[k]),1e-8),scale=m.type==="normalize"?1/span:1;for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)p[i+k]=(p[i+k]-mid[k])*scale;continue}
  if(m.type==="shell"){
   const normals=new Array(p.length).fill(0);for(let i=0;i<indices.length;i+=3){const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,ab=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],ac=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]],n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(const q of [a,b,c])for(let k=0;k<3;k++)normals[q+k]+=n[k]}
   const original=p.slice(),base=original.length/3,thickness=Math.max(.001,Math.abs(amount));for(let i=0;i<original.length;i+=3){const n=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;p.push(original[i]-normals[i]/n*thickness,original[i+1]-normals[i+1]/n*thickness,original[i+2]-normals[i+2]/n*thickness)}const old=indices.slice();for(let i=0;i<old.length;i+=3)indices.push(old[i]+base,old[i+2]+base,old[i+1]+base);continue;
  }
  if(m.type==="extrude"){
   const normals=new Array(p.length).fill(0);
   for(let i=0;i<indices.length;i+=3){const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,ab=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],ac=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]],n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(const k of [a,b,c])for(let j=0;j<3;j++)normals[k+j]+=n[j]}
   for(let i=0;i<p.length;i+=3){const n=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;p[i]+=normals[i]/n*amount;p[i+1]+=normals[i+1]/n*amount;p[i+2]+=normals[i+2]/n*amount}continue;
  }
  if(m.type==="smooth"||m.type==="relax"){
   const rustSmooth=typeof window!=="undefined"?(window as any).radinRustMeshSmooth:null;
   if(typeof rustSmooth==="function"&&rustSmooth(p,indices,amount))continue;
  }
  const rustModifier=typeof window!=="undefined"?(window as any).radinRustMeshDeform:null;
  if(typeof rustModifier==="function"&&rustModifier(p,m.type,amount,finite(m.seed,13)))continue;
  const adj:Array<Set<number>>=Array.from({length:p.length/3},()=>new Set<number>());
  for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];adj[a].add(b);adj[a].add(c);adj[b].add(a);adj[b].add(c);adj[c].add(a);adj[c].add(b)}
  if(m.type==="smooth"||m.type==="relax"){const old=p.slice();for(let i=0;i<adj.length;i++){const ns=[...adj[i]];if(!ns.length)continue;for(let k=0;k<3;k++){let sum=0;for(const n of ns)sum+=old[n*3+k];p[i*3+k]=old[i*3+k]*(1-amount)+sum/ns.length*amount}}}
  else for(let i=0;i<p.length;i+=3){const x=p[i],y=p[i+1],z=p[i+2],r=Math.hypot(x,y,z)||1;
   switch(m.type){
    case "spherize":{const n=Math.hypot(x,y,z)||1,f=clamp(amount,0,1);p[i]=x*(1-f)+x/n*f;p[i+1]=y*(1-f)+y/n*f;p[i+2]=z*(1-f)+z/n*f;break}
    case "flatten":p[i+1]*=1-clamp(Math.abs(amount),0,1);break;
    case "displace":{const seed=finite(m.seed,13),v=Math.sin(x*12.9898+y*78.233+z*37.719+seed)*43758.5453;p[i+1]+=(v-Math.floor(v))*2*amount;break}
    case "twistX":{const a=x*amount,c=Math.cos(a),ss=Math.sin(a);p[i+1]=y*c-z*ss;p[i+2]=y*ss+z*c;break}
    case "twistZ":{const a=z*amount,c=Math.cos(a),ss=Math.sin(a);p[i]=x*c-y*ss;p[i+1]=x*ss+y*c;break}
    case "inflate":p[i]=x+x/r*amount;p[i+1]=y+y/r*amount;p[i+2]=z+z/r*amount;break;
    case "twist":{const a=y*amount,c=Math.cos(a),s=Math.sin(a);p[i]=x*c-z*s;p[i+2]=x*s+z*c;break}
    case "bend":{const a=x*amount,c=Math.cos(a),s=Math.sin(a);p[i+1]=y*c-z*s;p[i+2]=y*s+z*c;break}
    case "taper":{const f=clamp(1+y*amount,.08,4);p[i]*=f;p[i+2]*=f;break}
    case "wave":p[i+1]+=Math.sin(x*5+z*4)*amount;break;
    case "noise":{const seed=finite(m.seed,13),q=Math.sin((i+seed)*12.9898)*43758.5453,n=(q-Math.floor(q))*2-1;p[i]+=n*amount;p[i+1]+=Math.sin((i+seed)*78.233)*amount;p[i+2]+=Math.cos((i+seed)*31.71)*amount;break}
   }
  }
 }
 return{positions:p,indices,vertexCount:p.length/3,triangleCount:indices.length/3};
}


export type UVProjection="planarXY"|"planarXZ"|"planarYZ"|"box";
export function generateUV(data:MeshData,projection:UVProjection="box",options:{preserveTopology?:boolean}={}):MeshData{
 const report=validateMeshData(data);if(!report.valid)throw Error("Cannot unwrap an invalid mesh");
 if(!["planarXY","planarXZ","planarYZ","box"].includes(projection))throw Error("Unknown UV projection");
 const rust=typeof window!=="undefined"?(window as any).radinRustMeshGenerateUV:null;
 let cornerUVs:number[]|null=typeof rust==="function"?rust(data.positions,data.indices,projection):null;
 if(!Array.isArray(cornerUVs)||cornerUVs.length!==data.indices.length*2){
  const axes:Record<string,[number,number]>={planarXY:[0,1],planarXZ:[0,2],planarYZ:[1,2]};
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<data.positions.length;i+=3)for(let k=0;k<3;k++){min[k]=Math.min(min[k],data.positions[i+k]);max[k]=Math.max(max[k],data.positions[i+k])}
  cornerUVs=[];
  for(let face=0;face<data.indices.length;face+=3){
   const ids=data.indices.slice(face,face+3),A=data.positions.slice(ids[0]*3,ids[0]*3+3),B=data.positions.slice(ids[1]*3,ids[1]*3+3),C=data.positions.slice(ids[2]*3,ids[2]*3+3),ab=B.map((v,k)=>v-A[k]),ac=C.map((v,k)=>v-A[k]),normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
   let [u,v]=axes[projection]||[0,1];if(projection==="box"){const n=normal.map(Math.abs);if(n[0]>=n[1]&&n[0]>=n[2]){u=2;v=1}else if(n[1]>=n[2]){u=0;v=2}}
   for(const id of ids)for(const axis of [u,v]){const span=max[axis]-min[axis];cornerUVs.push(Math.abs(span)<1e-8?.5:(data.positions[id*3+axis]-min[axis])/span)}
  }
 }
 if(options.preserveTopology){const result=finishEdited(data,[...data.positions],[...data.indices]);result.uvs=cornerUVs;return result}
 const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
 for(let corner=0;corner<data.indices.length;corner++){const id=data.indices[corner];positions.push(...data.positions.slice(id*3,id*3+3));uvs.push(cornerUVs[corner*2],cornerUVs[corner*2+1]);indices.push(corner)}
 const result=finishEdited(data,positions,indices);result.uvs=uvs;return result;
}

export function copyMesh(data:MeshData):MeshData{const report=validateMeshData(data);if(!report.valid)throw Error('Cannot copy invalid mesh data');return finishEdited(data,[...data.positions],[...data.indices])}
export function meshStats(data:MeshData){const report=validateMeshData(data);if(!report.valid)throw Error('Cannot calculate statistics for invalid mesh data');const edges=new Set<string>();for(let i=0;i<data.indices.length;i+=3){const tri=data.indices.slice(i,i+3);for(const [x,y] of [[tri[0],tri[1]],[tri[1],tri[2]],[tri[2],tri[0]]])edges.add(x<y?x+":"+y:y+":"+x)}return{vertices:data.positions.length/3,edges:edges.size,faces:data.indices.length/3,triangles:data.indices.length/3,degenerateTriangles:report.degenerateTriangles,coloredFaces:Array.isArray(data.faceColors)?data.faceColors.filter(Boolean).length:0}}

export function moveVertex(data:MeshData,index:number,delta:number[]):MeshData{const d=copyMesh(data),i=Math.trunc(index);if(i<0||i>=d.vertexCount)throw Error("Vertex index is out of range");for(let k=0;k<3;k++)d.positions[i*3+k]+=finite(delta[k],0);return finishEdited(d)}
export function setVertex(data:MeshData,index:number,position:number[]):MeshData{const d=copyMesh(data),i=Math.trunc(index);if(i<0||i>=d.vertexCount)throw Error("Vertex index is out of range");for(let k=0;k<3;k++)d.positions[i*3+k]=finite(position[k],0);return finishEdited(d)}
function faceAt(data:MeshData,index:number):number[]{const i=Math.trunc(index),start=i*3;if(i<0||start+2>=data.indices.length)throw Error("Face index is out of range");return data.indices.slice(start,start+3)}
export function extrudeFace(data:MeshData,index:number,distance=.25):MeshData{const d=copyMesh(data),f=faceAt(d,index),p=d.positions,point=(n:number)=>[p[n*3],p[n*3+1],p[n*3+2]],A=point(f[0]),B=point(f[1]),C=point(f[2]),u=B.map((v,k)=>v-A[k]),v=C.map((x,k)=>x-A[k]),normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...normal)||1,off=normal.map(x=>x/len*finite(distance,.25)),base=p.length/3;for(let n=0;n<3;n++){const q=[A,B,C][n];p.push(q[0]+off[0],q[1]+off[1],q[2]+off[2]);if(d.uvs)d.uvs.push(...d.uvs.slice(f[n]*2,f[n]*2+2))}const next=d.indices.slice(0,index*3).concat(d.indices.slice(index*3+3));next.push(base,base+1,base+2,f[0],f[1],base+1,f[0],base+1,base,f[1],f[2],base+2,f[1],base+2,base+1,f[2],f[0],base,f[2],base,base+2);const colors=d.faceColors?[...d.faceColors.slice(0,index),...d.faceColors.slice(index+1),...Array(7).fill(d.faceColors[index]||'#ffffff')]:undefined;return finishEdited({...d,faceColors:colors},p,next)}
export function insetFace(data:MeshData,index:number,factor=.25):MeshData{const d=copyMesh(data),f=faceAt(d,index),p=d.positions,pts=f.map(n=>[p[n*3],p[n*3+1],p[n*3+2]]),center=[0,1,2].map(k=>(pts[0][k]+pts[1][k]+pts[2][k])/3),t=clamp(finite(factor,.25),.02,.9),base=p.length/3;for(let n=0;n<3;n++){const q=pts[n];for(let k=0;k<3;k++)p.push(q[k]*(1-t)+center[k]*t);if(d.uvs)d.uvs.push(...d.uvs.slice(f[n]*2,f[n]*2+2))}const next=d.indices.slice(0,index*3).concat(d.indices.slice(index*3+3));next.push(base,base+1,base+2,f[0],f[1],base+1,f[0],base+1,base,f[1],f[2],base+2,f[1],base+2,base+1,f[2],f[0],base,f[2],base,base+2);const colors=d.faceColors?[...d.faceColors.slice(0,index),...d.faceColors.slice(index+1),...Array(7).fill(d.faceColors[index]||'#ffffff')]:undefined;return finishEdited({...d,faceColors:colors},p,next)}
export function mergeVertices(data:MeshData,indices:number[]):MeshData{const d=copyMesh(data),ids=[...new Set(indices.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<d.vertexCount))];if(ids.length<2)throw Error("Select at least two valid vertices");const center=[0,1,2].map(k=>ids.reduce((s,n)=>s+d.positions[n*3+k],0)/ids.length),keep=ids[0],removed=new Set(ids.slice(1));for(let k=0;k<3;k++)d.positions[keep*3+k]=center[k];for(let i=0;i<d.indices.length;i++)if(removed.has(d.indices[i]))d.indices[i]=keep;const remap:number[]=[],p:number[]=[];for(let i=0;i<d.positions.length;i+=3){if(removed.has(i/3)){remap.push(-1);continue}remap.push(p.length/3);p.push(...d.positions.slice(i,i+3))}const ix:number[]=[];for(let i=0;i<d.indices.length;i+=3){const tri=d.indices.slice(i,i+3).map(n=>remap[n]);if(new Set(tri).size===3)ix.push(...tri)}return finishEdited(d,p,ix)}
export function dissolveFace(data:MeshData,index:number):MeshData{const d=copyMesh(data),i=Math.trunc(index);faceAt(d,i);d.indices.splice(i*3,3);d.faceColors?.splice(i,1);return finishEdited(d)}
export function triangulate(data:MeshData):MeshData{const d=copyMesh(data);if(d.indices.length%3)throw Error("Mesh index buffer is invalid");return finishEdited(d)}
export function getFaceInfo(data:MeshData,index:number){
 const d=copyMesh(data),face=faceAt(d,index),points=face.map(n=>d.positions.slice(n*3,n*3+3)),ab=points[1].map((v,k)=>v-points[0][k]),ac=points[2].map((v,k)=>v-points[0][k]),cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],length=Math.hypot(...cross),normal=cross.map(v=>v/(length||1)),center=[0,1,2].map(k=>(points[0][k]+points[1][k]+points[2][k])/3);
 return{index:Math.trunc(index),vertices:face,points,normal,center,area:length*.5,color:d.faceColors?.[Math.trunc(index)]||null};
}
function isolateFace(data:MeshData,index:number){const d=copyMesh(data),f=faceAt(d,index),shared=d.indices.some((vertex,offset)=>Math.floor(offset/3)!==index&&f.includes(vertex));if(!shared)return{d,face:f};const base=d.positions.length/3;for(const id of f){d.positions.push(...d.positions.slice(id*3,id*3+3));if(d.uvs)d.uvs.push(...d.uvs.slice(id*2,id*2+2))}d.indices.splice(index*3,3,base,base+1,base+2);return{d,face:[base,base+1,base+2]}}
export function transformFace(data:MeshData,index:number,transform:{translation?:number[];rotation?:number[];scale?:number[];pivot?:number[]}={}):MeshData{
 const {d,face}=isolateFace(data,index),points=face.map(id=>d.positions.slice(id*3,id*3+3)),pivot=Array.isArray(transform.pivot)&&transform.pivot.length===3?transform.pivot.map((v,k)=>finite(v,points.reduce((s,p)=>s+p[k],0)/3)):points[0].map((_,k)=>points.reduce((s,p)=>s+p[k],0)/3),translation=(transform.translation||[0,0,0]).map(v=>finite(v,0)),rotation=(transform.rotation||[0,0,0]).map(v=>finite(v,0)),scale=(transform.scale||[1,1,1]).map(v=>clamp(finite(v,1),-1000,1000)),[rx,ry,rz]=rotation,cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
 for(let n=0;n<3;n++){let [x,y,z]=points[n].map((v,k)=>(v-pivot[k])*scale[k]);let y1=y*cx-z*sx,z1=y*sx+z*cx,x2=x*cy+z1*sy,z2=-x*sy+z1*cy,x3=x2*cz-y1*sz,y3=x2*sz+y1*cz;const result=[x3+pivot[0]+translation[0],y3+pivot[1]+translation[1],z2+pivot[2]+translation[2]];for(let k=0;k<3;k++)d.positions[face[n]*3+k]=result[k]}
 return finishEdited(d);
}
export function setFaceVertices(data:MeshData,index:number,points:number[][]):MeshData{
 if(!Array.isArray(points)||points.length!==3||points.some(p=>!Array.isArray(p)||p.length!==3||p.some(v=>!Number.isFinite(Number(v)))))throw Error('A triangle requires exactly three finite XYZ vertex positions');
 const {d,face}=isolateFace(data,index);for(let n=0;n<3;n++)for(let k=0;k<3;k++)d.positions[face[n]*3+k]=Number(points[n][k]);
 return finishEdited(d);
}
export function subdivideFace(data:MeshData,index:number):MeshData{
 const d=copyMesh(data),f=faceAt(d,index),p=d.positions,point=(id:number)=>p.slice(id*3,id*3+3),mid=(a:number,b:number)=>{const A=point(a),B=point(b),id=p.length/3;p.push((A[0]+B[0])*.5,(A[1]+B[1])*.5,(A[2]+B[2])*.5);if(d.uvs){const ia=a*2,ib=b*2;d.uvs.push((d.uvs[ia]+d.uvs[ib])*.5,(d.uvs[ia+1]+d.uvs[ib+1])*.5)}return id},[a,b,c]=f,ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
 d.indices.splice(index*3,3,a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
 if(d.faceColors){const color=d.faceColors[index]||'#ffffff';d.faceColors.splice(index,1,color,color,color,color)}
 return finishEdited(d);
}
export function flipFace(data:MeshData,index:number):MeshData{const d=copyMesh(data),start=Math.trunc(index)*3;faceAt(d,index);[d.indices[start+1],d.indices[start+2]]=[d.indices[start+2],d.indices[start+1]];return finishEdited(d)}
export function deleteFace(data:MeshData,index:number):MeshData{const d=copyMesh(data);faceAt(d,index);d.indices.splice(index*3,3);d.faceColors?.splice(index,1);return{...finish(d.positions,d.indices),...(d.faceColors?{faceColors:d.faceColors}:{})}}
export function setFaceColor(data:MeshData,index:number,color:string):MeshData{const d=copyMesh(data);faceAt(d,index);if(!/^#[0-9a-f]{6}$/i.test(String(color)))throw Error('Triangle color must be a six-digit hex color');d.faceColors??=Array(d.indices.length/3).fill('#ffffff');d.faceColors[index]=color.toLowerCase();return finishEdited(d)}



export function splitMeshEdge(data:MeshData,a:number,b:number,t=.5):MeshData{
 const d=copyMesh(data),u=Math.trunc(a),v=Math.trunc(b),f=clamp(finite(t,.5),.001,.999);
 if(u===v||u<0||v<0||u>=d.vertexCount||v>=d.vertexCount)throw Error("Edge endpoints are invalid");
 let found=false;for(let i=0;i<d.indices.length;i+=3){const tri=d.indices.slice(i,i+3);if(tri.includes(u)&&tri.includes(v))found=true}
 if(!found)throw Error("Selected edge does not exist");
 const id=d.positions.length/3;for(let k=0;k<3;k++)d.positions.push(d.positions[u*3+k]*(1-f)+d.positions[v*3+k]*f);
 if(d.uvs)for(let k=0;k<2;k++)d.uvs.push(d.uvs[u*2+k]*(1-f)+d.uvs[v*2+k]*f);
 const next:number[]=[],colors:string[]=[];
 for(let i=0;i<d.indices.length;i+=3){const tri=d.indices.slice(i,i+3),color=d.faceColors?.[i/3]||'#ffffff',ia=tri.indexOf(u),ib=tri.indexOf(v);
  if(ia<0||ib<0){next.push(...tri);if(d.faceColors)colors.push(color);continue}
  const other=tri.find(n=>n!==u&&n!==v)!;
  const cyclic=tri[0]===u&&tri[1]===v||tri[1]===u&&tri[2]===v||tri[2]===u&&tri[0]===v;
  if(cyclic)next.push(u,id,other,id,v,other);else next.push(v,id,other,id,u,other);
  if(d.faceColors)colors.push(color,color);
 }
 return finishEdited({...d,faceColors:d.faceColors?colors:undefined},d.positions,next);
}
export function loopCut(data:MeshData,edges:number[][],t=.5):MeshData{
 if(!Array.isArray(edges)||!edges.length||edges.length>20000)throw Error("Loop cut requires one or more explicit mesh edges");
 let result=copyMesh(data);for(const edge of edges){if(!Array.isArray(edge)||edge.length!==2)throw Error("Each loop-cut edge needs two vertex indices");result=splitMeshEdge(result,Number(edge[0]),Number(edge[1]),t)}
 return result;
}
export function bridgeBoundaryLoops(data:MeshData,loopA:number[],loopB:number[]):MeshData{
 const d=copyMesh(data),a=loopA.map(Number),b=loopB.map(Number);
 if(a.length<3||a.length!==b.length||a.length>10000)throw Error("Bridge loops must have the same count of at least three vertices");
 for(const loop of [a,b])if(new Set(loop).size!==loop.length||loop.some(n=>!Number.isInteger(n)||n<0||n>=d.vertexCount))throw Error("Bridge loop contains duplicate or invalid vertices");
 const edges=new Map<string,number>();for(let i=0;i<d.indices.length;i+=3){const tri=d.indices.slice(i,i+3);for(const [x,y] of [[tri[0],tri[1]],[tri[1],tri[2]],[tri[2],tri[0]]]){const key=x<y?x+":"+y:y+":"+x;edges.set(key,(edges.get(key)||0)+1);}}
 for(const loop of [a,b])for(let i=0;i<loop.length;i++){const x=loop[i],y=loop[(i+1)%loop.length],key=x<y?x+":"+y:y+":"+x;if(edges.get(key)!==1)throw Error("Bridge inputs must be ordered boundary loops");}
 const indices=[...d.indices],colors=d.faceColors?[...d.faceColors]:undefined;
 for(let i=0;i<a.length;i++){const j=(i+1)%a.length;indices.push(a[i],a[j],b[j],a[i],b[j],b[i]);if(colors)colors.push('#ffffff','#ffffff')}
 return finishEdited({...d,faceColors:colors},d.positions,indices);
}
export function bevelMeshEdge(data:MeshData,a:number,b:number,amount=.1):MeshData{
 const d=copyMesh(data),u=Math.trunc(a),v=Math.trunc(b),t=clamp(Math.abs(finite(amount,.1)),.001,.45);
 if(u===v||u<0||v<0||u>=d.vertexCount||v>=d.vertexCount)throw Error("Bevel edge endpoints are invalid");
 const incident:number[]=[];for(let i=0;i<d.indices.length;i+=3){const tri=d.indices.slice(i,i+3);if(tri.includes(u)&&tri.includes(v))incident.push(i/3)}
 if(incident.length!==2)throw Error("Bevel requires a manifold edge shared by exactly two triangles");
 const p=d.positions,point=(id:number)=>p.slice(id*3,id*3+3),lerp=(x:number[],y:number[])=>x.map((v,k)=>v*(1-t)+y[k]*t),faces=incident.map(face=>d.indices.slice(face*3,face*3+3)),third=faces.map(f=>f.find(n=>n!==u&&n!==v)!),newPairs=third.map(c=>{const base=p.length/3,pu=lerp(point(u),point(c)),pv=lerp(point(v),point(c));p.push(...pu,...pv);if(d.uvs){const cu=d.uvs.slice(c*2,c*2+2);for(const id of [u,v])for(let k=0;k<2;k++)d.uvs.push(d.uvs[id*2+k]*(1-t)+cu[k]*t)}return[base,base+1]});
 const remove=new Set(incident),indices:number[]=[],colors:string[]=[];
 for(let i=0;i<d.indices.length;i+=3){const face=i/3;if(remove.has(face))continue;indices.push(...d.indices.slice(i,i+3));if(d.faceColors)colors.push(d.faceColors[face]||'#ffffff')}
 for(let n=0;n<2;n++){const [x,y]=newPairs[n],c=third[n];indices.push(x,y,c);if(d.faceColors)colors.push(d.faceColors[incident[n]]||'#ffffff')}
 const [a0,b0]=newPairs[0],[a1,b1]=newPairs[1];indices.push(a0,b0,b1,a0,b1,a1);if(d.faceColors)colors.push('#ffffff','#ffffff');
 return finishEdited({...d,faceColors:d.faceColors?colors:undefined},p,indices);
}

export type MeshTopologyReport={vertices:number;edges:number;faces:number;components:number;boundaryEdges:number;boundaryLoops:number;openBoundaryChains:number;branchingBoundaryVertices:number;nonManifoldEdges:number;windingConflicts:number;isolatedVertices:number;degenerateFaces:number;watertight:boolean};
export function analyzeMeshTopology(data:MeshData):MeshTopologyReport{
 const validation=validateMeshData(data);if(!validation.valid)throw Error("Cannot analyze invalid mesh data");
 const edgeFaces=new Map<string,{a:number;b:number;faces:number;directions:number[]}>(),parent=Array.from({length:data.vertexCount},(_,i)=>i),root=(n:number):number=>{while(parent[n]!==n){parent[n]=parent[parent[n]];n=parent[n]}return n},join=(a:number,b:number)=>{const x=root(a),y=root(b);if(x!==y)parent[y]=x};
 for(let i=0;i<data.indices.length;i+=3){const tri=data.indices.slice(i,i+3);for(const [a,b] of [[tri[0],tri[1]],[tri[1],tri[2]],[tri[2],tri[0]]]){join(a,b);const key=a<b?a+":"+b:b+":"+a;let e=edgeFaces.get(key);if(!e){e={a:Math.min(a,b),b:Math.max(a,b),faces:0,directions:[]};edgeFaces.set(key,e)}e.faces++;e.directions.push(a<b?1:-1)}}
 const all=[...edgeFaces.values()],boundary=all.filter(e=>e.faces===1),nonManifold=all.filter(e=>e.faces>2),winding=all.filter(e=>e.faces===2&&e.directions[0]===e.directions[1]),adj=new Map<number,Set<number>>();for(const e of boundary){if(!adj.has(e.a))adj.set(e.a,new Set());if(!adj.has(e.b))adj.set(e.b,new Set());adj.get(e.a)!.add(e.b);adj.get(e.b)!.add(e.a)}
 let loops=0,chains=0,branching=0;for(const ns of adj.values())if(ns.size>2)branching++;const seen=new Set<number>();for(const start of adj.keys()){if(seen.has(start))continue;const stack=[start],component:number[]=[];seen.add(start);while(stack.length){const v=stack.pop()!;component.push(v);for(const n of adj.get(v)||[])if(!seen.has(n)){seen.add(n);stack.push(n)}}if(component.every(v=>(adj.get(v)?.size||0)===2))loops++;else chains++}
 const used=new Set(data.indices),components=new Set<number>();for(const v of used)components.add(root(v));let isolated=0;for(let v=0;v<data.vertexCount;v++)if(!used.has(v))isolated++;
 return{vertices:data.vertexCount,edges:edgeFaces.size,faces:data.indices.length/3,components:components.size,boundaryEdges:boundary.length,boundaryLoops:loops,openBoundaryChains:chains,branchingBoundaryVertices:branching,nonManifoldEdges:nonManifold.length,windingConflicts:winding.length,isolatedVertices:isolated,degenerateFaces:validation.degenerateTriangles,watertight:boundary.length===0&&nonManifold.length===0&&winding.length===0&&isolated===0&&validation.degenerateTriangles===0};
}

export type MeshValidation={valid:boolean;vertexCount:number;triangleCount:number;invalidVertices:number;invalidIndices:number;degenerateTriangles:number;bounds:{min:[number,number,number];max:[number,number,number]}};
export function validateMeshData(input:unknown):MeshValidation{
 const data=input as Partial<MeshData>|null;
 const positions=Array.isArray(data?.positions)?data!.positions!:[],indices=Array.isArray(data?.indices)?data!.indices!:[];
 let invalidVertices=0,invalidIndices=0,degenerateTriangles=0;
 const min:[number,number,number]=[Infinity,Infinity,Infinity],max:[number,number,number]=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<positions.length;i+=3){
  const x=Number(positions[i]),y=Number(positions[i+1]),z=Number(positions[i+2]);
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)){invalidVertices++;continue}
  min[0]=Math.min(min[0],x);min[1]=Math.min(min[1],y);min[2]=Math.min(min[2],z);
  max[0]=Math.max(max[0],x);max[1]=Math.max(max[1],y);max[2]=Math.max(max[2],z);
 }
 const vertexCount=Math.floor(positions.length/3),triangleCount=Math.floor(indices.length/3);
 for(const index of indices)if(!Number.isInteger(index)||index<0||index>=vertexCount)invalidIndices++;
 for(let i=0;i+2<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  if([a,b,c].some(v=>!Number.isInteger(v)||v<0||v+2>=positions.length))continue;
  const abx=positions[b]-positions[a],aby=positions[b+1]-positions[a+1],abz=positions[b+2]-positions[a+2];
  const acx=positions[c]-positions[a],acy=positions[c+1]-positions[a+1],acz=positions[c+2]-positions[a+2];
  const cx=aby*acz-abz*acy,cy=abz*acx-abx*acz,cz=abx*acy-aby*acx;
  if(!Number.isFinite(cx*cx+cy*cy+cz*cz)||(cx*cx+cy*cy+cz*cz)<1e-18)degenerateTriangles++;
 }
 const bounds={min:min.every(Number.isFinite)?min:[0,0,0] as [number,number,number],max:max.every(Number.isFinite)?max:[0,0,0] as [number,number,number]};
 const valid=positions.length>=9&&positions.length%3===0&&indices.length>=3&&indices.length%3===0&&invalidVertices===0&&invalidIndices===0;
 return{valid,vertexCount,triangleCount,invalidVertices,invalidIndices,degenerateTriangles,bounds};
}
export const MESH_TYPES=["Sphere","Icosphere","UVSphere","Torus","TorusKnot","Cylinder","Cone","Capsule","Plane","Grid","Ring","Helix","Gear","Star","Heart","Crystal","Wedge","Brick","Pyramid","Octahedron","Prism","Pipe","Dome","Bowl","Vase","Mobius","Terrain","Stairs","Arrow","Diamond"] as const;
export const MESH_FACE_OPERATIONS=["move","rotate","scale","set_vertices","subdivide","extrude","inset","flip","delete","set_color"] as const;
export const MESH_MODIFIERS=["subdivide","merge","extrude","shell","mirrorX","mirrorY","mirrorZ","smooth","relax","inflate","spherize","flatten","twist","twistX","twistZ","bend","taper","wave","noise","displace","decimate","flipNormals","center","normalize"] as const;
