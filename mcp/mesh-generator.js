const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function finish(positions,indices,uvs=[]){return{positions,indices,uvs,vertexCount:positions.length/3,triangleCount:indices.length/3}}
function box(){return finish([-.5,-.5,-.5,.5,-.5,-.5,.5,.5,-.5,-.5,.5,-.5,-.5,-.5,.5,.5,-.5,.5,.5,.5,.5,-.5,.5,.5],[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7])}
function uvSphere(d){const p=[],i=[],uv=[],seg=d*2;for(let y=0;y<=d;y++){const v=y/d;for(let x=0;x<=seg;x++){const u=x/seg,a=u*TAU,b=v*Math.PI;p.push(Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a));uv.push(u,1-v)}}const row=seg+1;for(let y=0;y<d;y++)for(let x=0;x<seg;x++){const a=y*row+x,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function lathe(profile,seg){const p=[],i=[],uv=[];for(let y=0;y<profile.length;y++)for(let x=0;x<=seg;x++){const u=x/seg,a=u*TAU,r=profile[y][0];p.push(Math.cos(a)*r,profile[y][1],Math.sin(a)*r);uv.push(u,y/(profile.length-1))}const row=seg+1;for(let y=0;y<profile.length-1;y++)for(let x=0;x<seg;x++){const a=y*row+x,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function torus(d,minor=.25){const p=[],i=[],uv=[],row=d+1;for(let x=0;x<=d;x++)for(let y=0;y<=d;y++){const u=x/d,v=y/d,a=u*TAU,b=v*TAU,r=1+minor*Math.cos(b);p.push(r*Math.cos(a),minor*Math.sin(b),r*Math.sin(a));uv.push(u,v)}for(let x=0;x<d;x++)for(let y=0;y<d;y++){const a=x*row+y,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function prism(sides,d){const p=[],i=[],uv=[],h=d/2;for(let y=0;y<2;y++)for(let k=0;k<sides;k++){const a=k/sides*TAU;p.push(Math.cos(a)*.5,y-.5,Math.sin(a)*.5);uv.push(k/sides,y)}for(let k=0;k<sides;k++){const n=(k+1)%sides;i.push(k,n,sides+k,n,sides+n,sides+k)}const top=p.length/3;p.push(0,.5,0);uv.push(.5,.5);const bot=p.length/3;p.push(0,-.5,0);uv.push(.5,.5);for(let k=0;k<sides;k++){const n=(k+1)%sides;i.push(top,sides+k,sides+n,bot,n,k)}return finish(p,i,uv)}
function gear(d,teeth=12){const profile=[];for(let k=0;k<teeth*4;k++){const a=k/(teeth*4)*TAU,r=k%4<2?1:.78;profile.push([r,.5*Math.cos(a)])}return lathe(profile,d*2)}

export function blockifyMeshData(mesh,resolution=16){
  if(mesh?.blockified===true)return mesh;
  const src=mesh?.positions||[],idx=mesh?.indices||[];
  if(src.length<9||idx.length<3||src.length%3||idx.length%3)throw new Error('Cannot blockify invalid mesh geometry');
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<src.length;i+=3)for(let k=0;k<3;k++){const v=Number(src[i+k]);if(!Number.isFinite(v))throw new Error('Mesh contains non-finite vertices');min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v)}
  const span=Math.max(max[0]-min[0],max[1]-min[1],max[2]-min[2],1e-5),res=clamp(Math.round(Number(resolution)||16),8,18),pitch=span/res,cells=new Set(),key=(x,y,z)=>x+','+y+','+z;
  const cellOf=(v,k)=>clamp(Math.floor((v-min[k])/pitch),0,res-1);
  for(let t=0;t<idx.length;t+=3){
    const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;if(a<0||b<0||c<0||a+2>=src.length||b+2>=src.length||c+2>=src.length)continue;
    const A=[src[a],src[a+1],src[a+2]],B=[src[b],src[b+1],src[b+2]],C=[src[c],src[c+1],src[c+2]];
    const edge=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]),steps=clamp(Math.ceil(Math.max(edge(A,B),edge(B,C),edge(C,A))/pitch*1.8),1,36);
    for(let i=0;i<=steps&&cells.size<14000;i++)for(let j=0;j<=steps-i&&cells.size<14000;j++){
      const u=i/steps,v=j/steps,w=1-u-v,x=A[0]*w+B[0]*u+C[0]*v,y=A[1]*w+B[1]*u+C[1]*v,z=A[2]*w+B[2]*u+C[2]*v;
      cells.add(key(cellOf(x,0),cellOf(y,1),cellOf(z,2)));
    }
    if(cells.size>=14000)break;
  }
  if(!cells.size)cells.add(key(Math.floor(res/2),Math.floor(res/2),Math.floor(res/2)));
  const positions=[],indices=[],uvs=[];
  const face=q=>{const base=positions.length/3;for(const p of q)positions.push(...p);uvs.push(0,0,1,0,1,1,0,1);indices.push(base,base+1,base+2,base,base+2,base+3)};
  const has=(x,y,z)=>cells.has(key(x,y,z)),dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  let studs=0;
  for(const entry of cells){
    const [ix,iy,iz]=entry.split(',').map(Number),x0=min[0]+ix*pitch,x1=x0+pitch,y0=min[1]+iy*pitch,y1=y0+pitch,z0=min[2]+iz*pitch,z1=z0+pitch;
    const faces=[
      [[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]],
      [[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[x0,y0,z0]],
      [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],
      [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],
      [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],
      [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]
    ];
    for(let f=0;f<6;f++){const d=dirs[f];if(!has(ix+d[0],iy+d[1],iz+d[2]))face(faces[f])}
    if(!has(ix,iy+1,iz)){
      const w=pitch*.44,h=pitch*.18,cx=(x0+x1)/2,cz=(z0+z1)/2,sx0=cx-w/2,sx1=cx+w/2,sz0=cz-w/2,sz1=cz+w/2,sy0=y1,sy1=y1+h;
      face([[sx1,sy0,sz0],[sx1,sy1,sz0],[sx1,sy1,sz1],[sx1,sy0,sz1]]);
      face([[sx0,sy0,sz1],[sx0,sy1,sz1],[sx0,sy1,sz0],[sx0,sy0,sz0]]);
      face([[sx0,sy1,sz1],[sx1,sy1,sz1],[sx1,sy1,sz0],[sx0,sy1,sz0]]);
      face([[sx0,sy0,sz1],[sx1,sy0,sz1],[sx1,sy1,sz1],[sx0,sy1,sz1]]);
      face([[sx1,sy0,sz0],[sx0,sy0,sz0],[sx0,sy1,sz0],[sx1,sy1,sz0]]);
      studs++;
    }
  }
  return {...finish(positions,indices,uvs),blockified:true,blockCount:cells.size,studCount:studs,blockPitch:pitch};
}

export function createMeshData(type='Cube',detail=24){
  const d=clamp(Math.round(Number(detail)||24),6,64),seg=d*2;let mesh;
  switch(type){
    case'Cube':case'Box':case'Brick':mesh=box();break;
    case'Sphere':case'UVSphere':case'Icosphere':mesh=uvSphere(d);break;
    case'Torus':mesh=torus(d,.25);break;
    case'Ring':mesh=torus(d,.07);break;
    case'Cylinder':mesh=lathe([[.5,-.5],[.5,.5]],seg);break;
    case'Cone':mesh=lathe([[.5,-.5],[.5,.25],[.001,.5]],seg);break;
    case'Capsule':{const q=[];for(let j=0;j<=d;j++){const a=j/d*Math.PI,r=.5*Math.sin(a);q.push([r,-.5+.5*(1-Math.cos(a))])}mesh=lathe(q,seg);break}
    case'Pipe':mesh=lathe([[.5,-.5],[.5,.5],[.32,.5],[.32,-.5],[.5,-.5]],seg);break;
    case'Pyramid':mesh=prism(4,d);break;case'Prism':mesh=prism(6,d);break;
    case'Octahedron':case'Diamond':mesh=finish([0,.5,0,.5,0,0,0,0,.5,-.5,0,0,0,0,-.5,0,-.5,0],[0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4]);break;
    case'Wedge':mesh=finish([-.5,-.5,-.5,.5,-.5,-.5,-.5,-.5,.5,.5,-.5,.5,-.5,.5,.5,.5,.5,.5],[0,2,1,1,2,3,0,1,5,0,5,4,0,4,2,2,4,5,1,3,5,3,4,5]);break;
    case'Gear':mesh=gear(d);break;
    case'Star':{const prof=[];for(let k=0;k<20;k++){const a=k/20*TAU;prof.push([k%2?.42:1,.5*Math.cos(a)])}mesh=lathe(prof,seg);break}
    case'Helix':{const p=[],i=[],uv=[],steps=d*3,rad=8;for(let x=0;x<=steps;x++)for(let y=0;y<=rad;y++){const t=x/steps*TAU*3,a=y/rad*TAU,cx=.42*Math.cos(t),cz=.42*Math.sin(t);p.push(cx+.09*Math.cos(a)*Math.cos(t),x/steps-.5+.09*Math.sin(a),cz+.09*Math.cos(a)*Math.sin(t));uv.push(x/steps,y/rad)}for(let x=0;x<steps;x++)for(let y=0;y<rad;y++){const a=x*(rad+1)+y,b=a+rad+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i,uv);break}
    case'Plane':{const p=[],i=[],uv=[];for(let z=0;z<=d;z++)for(let x=0;x<=d;x++){p.push(x/d-.5,0,z/d-.5);uv.push(x/d,z/d)}for(let z=0;z<d;z++)for(let x=0;x<d;x++){const a=z*(d+1)+x,b=a+d+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i,uv);break}
    case'Heart':{const p=[],i=[];for(let y=0;y<=d;y++){const t=y/d*Math.PI;for(let x=0;x<=seg;x++){const a=x/seg*TAU,r=.32*(1-Math.sin(t));p.push(r*Math.cos(a),.5*Math.cos(t),r*Math.sin(a))}}for(let y=0;y<d;y++)for(let x=0;x<seg;x++){const a=y*(seg+1)+x,b=a+seg+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i);break}
    default:throw new Error('Unsupported mesh type: '+type);
  }
  return blockifyMeshData(mesh,Math.min(18,Math.max(10,d)));
}
export const MESH_TYPES=['Cube','Box','Brick','Sphere','Icosphere','UVSphere','Torus','Cylinder','Cone','Capsule','Plane','Ring','Helix','Gear','Star','Heart','Wedge','Pyramid','Octahedron','Prism','Pipe','Diamond'];
export function validateMesh(mesh){const p=mesh?.positions||[],i=mesh?.indices||[],u=mesh?.uvs||[],vertices=p.length/3;if(!Array.isArray(p)||p.length<9||p.length%3||!Array.isArray(i)||i.length<3||i.length%3||p.some(v=>!Number.isFinite(v))||i.some(v=>!Number.isInteger(v)||v<0||v>=vertices))throw new Error('Generated mesh failed geometry validation');if(u.length&&u.length!==vertices*2)throw new Error('Generated mesh UV count does not match vertices');return{vertices,triangles:i.length/3,uvCoordinates:u.length/2}}
