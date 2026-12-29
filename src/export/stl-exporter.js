import * as T from 'three';

const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
const vector3=(value,fallback)=>new T.Vector3(
  finite(value?.[0],fallback[0]),
  finite(value?.[1],fallback[1]),
  finite(value?.[2],fallback[2])
);

/** Build a standards-compliant binary STL from visible scene meshes. STL keeps geometry only. */
export function buildBinaryStl(objects=[],{
  meshResolver,
  onlyIds=null,
  unitScale=1,
  maxTriangles=200000
}={}){
  const scale=finite(unitScale,1),limit=Math.trunc(finite(maxTriangles,200000));
  if(scale<=0||scale>10000)throw new Error('STL unit scale must be greater than 0 and no more than 10000.');
  if(limit<1||limit>2000000)throw new Error('STL triangle limit must be between 1 and 2,000,000.');
  const selected=onlyIds?new Set([...onlyIds].map(String)):null;
  const triangles=[];
  let sourceMeshes=0,skippedMeshes=0;
  for(const object of Array.isArray(objects)?objects:[]){
    if(!object||object.visible===false||object.properties?.visible===false)continue;
    if(selected&&!selected.has(String(object.id)))continue;
    const mesh=meshResolver?.(object);
    const positions=mesh?.positions,indices=mesh?.indices;
    if(!Array.isArray(positions)||!Array.isArray(indices)||positions.length<9||positions.length%3||indices.length<3||indices.length%3){skippedMeshes++;continue}
    const vertexCount=positions.length/3;
    if(positions.some(value=>!Number.isFinite(Number(value))))throw new Error((object.name||'Mesh')+' contains non-finite vertex coordinates.');
    if(indices.some(index=>!Number.isInteger(index)||index<0||index>=vertexCount))throw new Error((object.name||'Mesh')+' contains an out-of-range triangle index.');
    const position=vector3(object.position,[0,0,0]);
    const rotation=vector3(object.rotation,[0,0,0]);
    const size=vector3(object.size,[1,1,1]);
    const matrix=new T.Matrix4().compose(position,new T.Quaternion().setFromEuler(new T.Euler(rotation.x,rotation.y,rotation.z,'XYZ')),size);
    const points=new T.Vector3();
    const world=(index)=>points.fromArray(positions,index*3).applyMatrix4(matrix).clone();
    sourceMeshes++;
    for(let i=0;i<indices.length;i+=3){
      const a=world(indices[i]),b=world(indices[i+1]),c=world(indices[i+2]);
      const normal=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a));
      if(normal.lengthSq()<1e-18)continue;
      normal.normalize();
      triangles.push({normal,a,b,c});
      if(triangles.length>limit)throw new Error('STL export exceeds the '+limit.toLocaleString()+' triangle limit. Reduce mesh detail or export fewer objects.');
    }
  }
  if(!triangles.length)throw new Error('Nothing to export: no visible mesh triangles were found.');
  const buffer=new ArrayBuffer(84+triangles.length*50),bytes=new Uint8Array(buffer),view=new DataView(buffer);
  const header=new TextEncoder().encode('radinVFX binary STL · geometry-only export');
  bytes.set(header.slice(0,80),0);
  view.setUint32(80,triangles.length,true);
  let offset=84;
  const write=(v)=>{view.setFloat32(offset,Number(v)*scale,true);offset+=4};
  for(const tri of triangles){
    for(const v of tri.normal.toArray())write(v/scale);
    for(const p of [tri.a,tri.b,tri.c])for(const v of p.toArray())write(v);
    view.setUint16(offset,0,true);offset+=2;
  }
  return {bytes:new Uint8Array(buffer),format:'stl',stats:{meshes:sourceMeshes,skippedMeshes,triangles:triangles.length,bytes:buffer.byteLength,unitScale:scale},warnings:['STL stores geometry only; materials, textures, rigging, animation, lights and effects are not included.']};
}
