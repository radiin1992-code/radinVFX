const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function finish(positions,indices,uvs=[]){return{positions,indices,uvs,vertexCount:positions.length/3,triangleCount:indices.length/3}}
function box(){return finish([-.5,-.5,-.5,.5,-.5,-.5,.5,.5,-.5,-.5,.5,-.5,-.5,-.5,.5,.5,-.5,.5,.5,.5,.5,-.5,.5,.5],[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7])}
function uvSphere(d,rings=d,seg=d*2){const p=[],i=[],uv=[];for(let y=0;y<=rings;y++){const v=y/rings;for(let x=0;x<=seg;x++){const u=x/seg,a=u*TAU,b=v*Math.PI;p.push(Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a));uv.push(u,1-v)}}const row=seg+1;for(let y=0;y<rings;y++)for(let x=0;x<seg;x++){const a=y*row+x,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function lathe(profile,seg){const p=[],i=[],uv=[];for(let y=0;y<profile.length;y++)for(let x=0;x<=seg;x++){const u=x/seg,a=u*TAU,r=profile[y][0];p.push(Math.cos(a)*r,profile[y][1],Math.sin(a)*r);uv.push(u,y/(profile.length-1))}const row=seg+1;for(let y=0;y<profile.length-1;y++)for(let x=0;x<seg;x++){const a=y*row+x,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function torus(d,minor=.25,tubular=d*2){const p=[],i=[],uv=[],row=tubular+1;for(let x=0;x<=d;x++)for(let y=0;y<=tubular;y++){const u=x/d,v=y/tubular,a=u*TAU,b=v*TAU,r=1+minor*Math.cos(b);p.push(r*Math.cos(a),minor*Math.sin(b),r*Math.sin(a));uv.push(u,v)}for(let x=0;x<d;x++)for(let y=0;y<tubular;y++){const a=x*row+y,b=a+row;i.push(a,b,a+1,b,b+1,a+1)}return finish(p,i,uv)}
function prism(sides,d){const p=[],i=[],uv=[],h=d/2;for(let y=0;y<2;y++)for(let k=0;k<sides;k++){const a=k/sides*TAU;p.push(Math.cos(a)*.5,y-.5,Math.sin(a)*.5);uv.push(k/sides,y)}for(let k=0;k<sides;k++){const n=(k+1)%sides;i.push(k,n,sides+k,n,sides+n,sides+k)}const top=p.length/3;p.push(0,.5,0);uv.push(.5,.5);const bot=p.length/3;p.push(0,-.5,0);uv.push(.5,.5);for(let k=0;k<sides;k++){const n=(k+1)%sides;i.push(top,sides+k,sides+n,bot,n,k)}return finish(p,i,uv)}
function gear(d,teeth=12){const profile=[];for(let k=0;k<teeth*4;k++){const a=k/(teeth*4)*TAU,r=k%4<2?1:.78;profile.push([r,.5*Math.cos(a)])}return lathe(profile,d*2)}

export function createMeshData(type='Cube',detail=24,options={}){
  const d=clamp(Math.round(Number(detail)||24),6,64),segments=clamp(Math.round(Number(options.segments)||d*2),6,128),rings=clamp(Math.round(Number(options.rings)||d),3,96),thickness=clamp(Number(options.thickness)||(type==='Ring'?.07:.25),.02,.8),topRadius=clamp(Number.isFinite(Number(options.topRadius))?Number(options.topRadius):(type==='Cone'?0:1),0,1.5),bottomRadius=clamp(Number(options.bottomRadius)||1,0,1.5),innerRadius=clamp(Number(options.innerRadius)||.34,.02,.49);
  let mesh;
  switch(type){
    case'Cube':case'Box':case'Brick':mesh=box();break;
    case'Sphere':case'UVSphere':case'Icosphere':mesh=uvSphere(d,rings,segments);break;
    case'Torus':mesh=torus(segments,thickness,rings);break;
    case'Ring':mesh=torus(segments,thickness,rings);break;
    case'Cylinder':mesh=lathe([[0,-.5],[bottomRadius,-.5],[bottomRadius*.96,-.46],[topRadius*.96,.46],[topRadius,.5],[0,.5]],segments);break;
    case'Cone':mesh=lathe([[0,-.5],[bottomRadius,-.5],[bottomRadius*.96,-.46],[topRadius*.96,.46],[topRadius,.5],[0,.5]],segments);break;
    case'Capsule':{const q=[];for(let j=0;j<=d;j++){const a=j/d*Math.PI,r=.5*Math.sin(a);q.push([r,-.5+.5*(1-Math.cos(a))])}mesh=lathe(q,segments);break}
    case'Pipe':mesh=lathe([[.5,-.5],[.5,.5],[innerRadius,.5],[innerRadius,-.5],[.5,-.5]],segments);break;
    case'Pyramid':mesh=prism(4,d);break;case'Prism':mesh=prism(6,d);break;
    case'Octahedron':case'Diamond':mesh=finish([0,.5,0,.5,0,0,0,0,.5,-.5,0,0,0,0,-.5,0,-.5,0],[0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4]);break;
    case'Wedge':mesh=finish([-.5,-.5,-.5,.5,-.5,-.5,-.5,-.5,.5,.5,-.5,.5,-.5,.5,.5,.5,.5,.5],[0,2,1,1,2,3,0,1,5,0,5,4,0,4,2,2,4,5,1,3,5,3,4,5]);break;
    case'Gear':mesh=gear(d);break;
    case'Star':{const prof=[];for(let k=0;k<20;k++){const a=k/20*TAU;prof.push([k%2?.42:1,.5*Math.cos(a)])}mesh=lathe(prof,segments);break}
    case'Helix':{const p=[],i=[],uv=[],steps=d*3,rad=8;for(let x=0;x<=steps;x++)for(let y=0;y<=rad;y++){const t=x/steps*TAU*3,a=y/rad*TAU,cx=.42*Math.cos(t),cz=.42*Math.sin(t);p.push(cx+.09*Math.cos(a)*Math.cos(t),x/steps-.5+.09*Math.sin(a),cz+.09*Math.cos(a)*Math.sin(t));uv.push(x/steps,y/rad)}for(let x=0;x<steps;x++)for(let y=0;y<rad;y++){const a=x*(rad+1)+y,b=a+rad+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i,uv);break}
    case'Plane':{const p=[],i=[],uv=[];for(let z=0;z<=d;z++)for(let x=0;x<=d;x++){p.push(x/d-.5,0,z/d-.5);uv.push(x/d,z/d)}for(let z=0;z<d;z++)for(let x=0;x<d;x++){const a=z*(d+1)+x,b=a+d+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i,uv);break}
    case'Heart':{const p=[],i=[];for(let y=0;y<=d;y++){const t=y/d*Math.PI;for(let x=0;x<=segments;x++){const a=x/segments*TAU,r=.32*(1-Math.sin(t));p.push(r*Math.cos(a),.5*Math.cos(t),r*Math.sin(a))}}for(let y=0;y<d;y++)for(let x=0;x<segments;x++){const a=y*(segments+1)+x,b=a+segments+1;i.push(a,b,a+1,b,b+1,a+1)}mesh=finish(p,i);break}
    default:throw new Error('Unsupported mesh type: '+type);
  }
  return mesh;
}
export const MESH_TYPES=['Cube','Box','Brick','Sphere','Icosphere','UVSphere','Torus','Cylinder','Cone','Capsule','Plane','Ring','Helix','Gear','Star','Heart','Wedge','Pyramid','Octahedron','Prism','Pipe','Diamond'];
export function validateMesh(mesh){const p=mesh?.positions||[],i=mesh?.indices||[],u=mesh?.uvs||[],vertices=p.length/3;if(!Array.isArray(p)||p.length<9||p.length%3||!Array.isArray(i)||i.length<3||i.length%3||p.some(v=>!Number.isFinite(v))||i.some(v=>!Number.isInteger(v)||v<0||v>=vertices))throw new Error('Generated mesh failed geometry validation');if(u.length&&u.length!==vertices*2)throw new Error('Generated mesh UV count does not match vertices');return{vertices,triangles:i.length/3,uvCoordinates:u.length/2}}
