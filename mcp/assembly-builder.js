import { randomUUID } from 'node:crypto';
import { createMeshData, MESH_TYPES, validateMesh } from './mesh-generator.js';

const MAX_SOURCE_PARTS=300;
const MAX_SCENE_OBJECTS=2000;
function finiteVector(value,fallback,label){
 const v=Array.isArray(value)?value.map(Number):fallback;
 if(v.length!==3||v.some(n=>!Number.isFinite(n)))throw new Error(label+' must contain three finite numbers');
 return v;
}
function safeName(value,fallback){
 const name=String(value||fallback).trim().replace(/[^\p{L}\p{N}_ -]+/gu,'').slice(0,64);
 return name||fallback;
}
export function buildAssembly(scene,input){
 if(!Array.isArray(scene))throw new Error('Scene storage is unavailable');
 if(!input||!Array.isArray(input.parts)||input.parts.length<1)throw new Error('At least one assembly part is required');
 if(input.parts.length>MAX_SOURCE_PARTS)throw new Error('An assembly can contain at most '+MAX_SOURCE_PARTS+' source parts per build');
 if(scene.length+input.parts.length>MAX_SCENE_OBJECTS)throw new Error('The scene has insufficient capacity for this assembly');
 const assemblyId=randomUUID(),assemblyName=safeName(input.name,'GeneratedAsset'),created=[];
 let triangleCount=0;
 for(let index=0;index<input.parts.length;index++){
  const spec=input.parts[index]||{},partName=safeName(spec.name,'Part_'+(index+1));
  const position=finiteVector(spec.position,[0,1,0],partName+' position');
  const rotation=finiteVector(spec.rotation,[0,0,0],partName+' rotation');
  const size=finiteVector(spec.size,[1,1,1],partName+' size');
  if(size.some(n=>n<=0||n>2048))throw new Error(partName+' size values must be greater than 0 and no larger than 2048');
  const shape=String(spec.shape||'sphere').toLowerCase();
  const meshType=shape==='block'?'Cube':(MESH_TYPES.find(v=>v.toLowerCase()===shape)||shape[0].toUpperCase()+shape.slice(1));
  if(!['block','sphere','cylinder',...MESH_TYPES.map(v=>v.toLowerCase())].includes(shape))throw new Error(partName+' has an unsupported shape');
  const meshOptions={segments:Math.max(6,Math.min(128,Math.round(Number(spec.segments)||48))),rings:Math.max(3,Math.min(96,Math.round(Number(spec.rings)||24))),thickness:Math.max(.02,Math.min(.8,Number(spec.thickness)||.25)),topRadius:Math.max(0,Math.min(1.5,Number(spec.topRadius??(meshType==='Cone'?0:1)))),bottomRadius:Math.max(0,Math.min(1.5,Number(spec.bottomRadius)||1)),innerRadius:Math.max(.02,Math.min(.49,Number(spec.innerRadius)||.34))};const meshData=createMeshData(meshType,24,meshOptions),meshStats=validateMesh(meshData);
  const color=/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(spec.color||''))?spec.color:'#9b83e8';
  const object={
   id:randomUUID(),name:assemblyName+'_'+partName,className:'MeshPart',
   position,rotation,size,color,transparency:0,
   properties:{
    anchored:true,canCollide:spec.canCollide!==false,canTouch:true,canQuery:true,
    internalAssemblyId:assemblyId,internalAssemblyRole:'assembly-part',
    proceduralType:meshType,meshDetail:24,meshOptions,customMeshData:meshData,
    meshValidation:meshStats
   }
  };
  scene.push(object);created.push(object);
  triangleCount+=meshStats.triangles;
 }
 return{
  assemblyId,name:assemblyName,sourcePartCount:input.parts.length,
  generatedObjectCount:created.length,triangleCount,
  geometryMode:'continuous-mesh',objects:created
 };
}
