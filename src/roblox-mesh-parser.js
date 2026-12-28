import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
const MAX_VERTICES=200000,MAX_FACES=200000,MAX_BONES=256,MAX_FILE_BYTES=128*1024*1024;
class MeshReader{
 constructor(bytes){this.bytes=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);this.view=new DataView(this.bytes.buffer,this.bytes.byteOffset,this.bytes.byteLength);this.offset=0}
 need(n){if(!Number.isSafeInteger(n)||n<0||this.offset+n>this.bytes.length)throw Error('Roblox mesh is truncated or contains an invalid offset')}
 seek(n){if(!Number.isSafeInteger(n)||n<0||n>this.bytes.length)throw Error('Roblox mesh offset is out of range');this.offset=n}
 skip(n){this.need(n);this.offset+=n}
 u8(){this.need(1);return this.view.getUint8(this.offset++)}
 u16(){this.need(2);const v=this.view.getUint16(this.offset,true);this.offset+=2;return v}
 u32(){this.need(4);const v=this.view.getUint32(this.offset,true);this.offset+=4;return v}
 f32(){this.need(4);const v=this.view.getFloat32(this.offset,true);this.offset+=4;if(!Number.isFinite(v))throw Error('Roblox mesh contains a non-finite float');return v}
 text(n){this.need(n);const s=new TextDecoder().decode(this.bytes.subarray(this.offset,this.offset+n));this.offset+=n;return s}
}
const checkedCount=(n,max,label)=>{if(!Number.isInteger(n)||n<0||n>max)throw Error('Roblox mesh '+label+' exceeds the safe import limit');return n};
function readHeader(r){
 if(r.text(8)!=='version ')throw Error('This is not a Roblox FileMesh asset');
 const version=r.text(4);if(!/^\d\.\d{2}$/.test(version))throw Error('Roblox mesh version header is malformed');
 const line=r.u8();if(line===13){if(r.u8()!==10)throw Error('Roblox mesh header has an invalid CRLF terminator')}else if(line!==10)throw Error('Roblox mesh header has an invalid line terminator');
 return version;
}
function matrixQuat(m){
 const a=m[0],b=m[1],c=m[2],d=m[3],e=m[4],f=m[5],g=m[6],h=m[7],i=m[8],trace=a+e+i;let x,y,z,w;
 if(trace>0){const s=Math.sqrt(trace+1)*2;w=.25*s;x=(h-f)/s;y=(c-g)/s;z=(d-b)/s}
 else if(a>e&&a>i){const s=Math.sqrt(1+a-e-i)*2;w=(h-f)/s;x=.25*s;y=(b+d)/s;z=(c+g)/s}
 else if(e>i){const s=Math.sqrt(1+e-a-i)*2;w=(c-g)/s;x=(b+d)/s;y=.25*s;z=(f+h)/s}
 else{const s=Math.sqrt(1+i-a-e)*2;w=(d-b)/s;x=(c+g)/s;y=(f+h)/s;z=.25*s}
 const n=Math.hypot(x,y,z,w)||1;return[x/n,y/n,z/n,w/n];
}
function readTextV1(bytes,version){
 const text=new TextDecoder().decode(bytes),lines=text.split(/\r?\n/);if(lines.length>4&&lines.at(-1)==='')lines.pop();
 if(lines.length!==3)throw Error('Roblox mesh v1 must contain exactly three text lines');
 const faceCount=checkedCount(Number(lines[1].trim()),MAX_FACES,'face count'),tokens=[...lines[2].matchAll(/\[([^\]]+)\]/g)].map(m=>m[1].split(',').map(Number));
 if(tokens.length!==faceCount*9||tokens.some(v=>v.some(n=>!Number.isFinite(n))))throw Error('Roblox mesh v1 vertex data is malformed');
 const positions=[],normals=[],uvs=[],indices=[];const scale=version==='1.00'?.5:1;
 for(let face=0;face<faceCount;face++)for(let corner=0;corner<3;corner++){const base=face*9+corner*3,p=tokens[base],uv=tokens[base+2];if(p.length<3||uv.length<2)throw Error('Roblox mesh v1 contains an invalid vertex');positions.push(p[0]*scale,p[1]*scale,p[2]*scale);normals.push(...tokens[base+1].slice(0,3));uvs.push(uv[0],uv[1]);indices.push(indices.length)}
 return{version,positions,normals,uvs,indices,faceColors:null,rigData:null,warnings:['Roblox FileMesh v1 is imported as an unskinned triangle mesh.']};
}
function readBones(r,count,nameTableStart){
 const bones=[];
 for(let index=0;index<count;index++){
  const nameOffset=r.u32(),parentIndex=r.u16(),lodParent=r.u16(),culling=r.f32();const matrix=[];for(let k=0;k<9;k++)matrix.push(r.f32());const position=[r.f32(),r.f32(),r.f32()];
  const nameStart=nameTableStart+nameOffset;if(nameStart<0||nameStart>=r.bytes.length)throw Error('Roblox mesh bone name offset is invalid');
  let end=nameStart;while(end<r.bytes.length&&r.bytes[end]!==0)end++;if(end===r.bytes.length)throw Error('Roblox mesh bone name is not terminated');
  const name=new TextDecoder().decode(r.bytes.subarray(nameStart,end))||'Bone_'+index;
  bones.push({id:'rbxmesh_bone_'+index,name,parent:parentIndex<index?'rbxmesh_bone_'+parentIndex:null,lodParent:lodParent<index?lodParent:null,culling,position,rotation:matrixQuat(matrix)});
 }
 return bones;
}
function readEnvelopes(r,count){const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);for(let i=0;i<count*4;i++)indices[i]=r.u8();for(let i=0;i<count*4;i++)weights[i]=r.u8()/255;return{indices,weights}}
function readSubsets(r,count,skinIndices){
 for(let subset=0;subset<count;subset++){
  r.u32();r.u32();const start=r.u32(),length=r.u32();r.u32();const map=[];for(let i=0;i<26;i++)map.push(r.u16());
  if(start>skinIndices.length/4||length>skinIndices.length/4-start)throw Error('Roblox mesh skin subset vertex range is invalid');
  for(let v=start;v<start+length;v++)for(let k=0;k<4;k++){const slot=v*4+k;skinIndices[slot]=map[skinIndices[slot]]??0}
 }
}
function parseBinaryV2to5(bytes,version){
 const r=new MeshReader(bytes);readHeader(r);const begin=r.offset;let headerSize,vertexSize,faceSize=12,lodSize=4,lodCount=0,nameTableSize=0,facsSize=0,boneCount=0,subsetCount=0,vertexCount,faceCount;
 if(version==='2.00'){headerSize=r.u16();vertexSize=r.u8();faceSize=r.u8();vertexCount=r.u32();faceCount=r.u32();if(headerSize<12)throw Error('Roblox mesh v2 header is invalid')}
 else if(version.startsWith('3.')){headerSize=r.u16();vertexSize=r.u8();faceSize=r.u8();lodSize=r.u16();lodCount=r.u16();vertexCount=r.u32();faceCount=r.u32();if(headerSize<16)throw Error('Roblox mesh v3 header is invalid')}
 else{const v5=version.startsWith('5.');headerSize=r.u16();if(headerSize<(v5?32:24))throw Error('Roblox mesh v4/v5 header is invalid');r.skip(2);vertexCount=r.u32();faceCount=r.u32();lodCount=r.u16();boneCount=r.u16();nameTableSize=r.u32();subsetCount=r.u16();r.skip(2);if(v5){r.skip(4);facsSize=r.u32()}vertexSize=40}
 vertexCount=checkedCount(vertexCount,MAX_VERTICES,'vertex count');faceCount=checkedCount(faceCount,MAX_FACES,'face count');boneCount=checkedCount(boneCount,MAX_BONES,'bone count');if(vertexSize<36||faceSize<12||lodSize<4)throw Error('Roblox mesh record sizes are invalid');
 const expected=r.offset-(begin+headerSize);if(expected>0)throw Error('Roblox mesh header size is smaller than its fields');r.seek(begin+headerSize);
 const envelopeBytes=boneCount?vertexCount*8:0,expectedEnd=r.offset+vertexCount*vertexSize+envelopeBytes+faceCount*faceSize+lodCount*lodSize+boneCount*60+nameTableSize+subsetCount*72+facsSize;
 if(expectedEnd!==bytes.length)throw Error('Roblox mesh declared structure sizes do not match the file length');
 const positions=[],normals=[],uvs=[],tangents=[],colors=[];
 for(let i=0;i<vertexCount;i++){
  for(let k=0;k<3;k++)positions.push(r.f32());for(let k=0;k<3;k++)normals.push(r.f32());uvs.push(r.f32(),1-r.f32());for(let k=0;k<4;k++)tangents.push(r.u8()/127-1);
  if(vertexSize>=40){for(let k=0;k<4;k++)colors.push(r.u8()/255);r.skip(vertexSize-40)}else r.skip(vertexSize-36);
 }
 let envelopes=null;if(boneCount)envelopes=readEnvelopes(r,vertexCount);
 const indices=[];for(let i=0;i<faceCount*3;i++)indices.push(r.u32());if(indices.some(i=>i>=vertexCount))throw Error('Roblox mesh face references a missing vertex');r.skip(faceCount*(faceSize-12));
 if(lodCount<=2)r.skip(lodCount*lodSize);else for(let i=0;i<lodCount;i++){r.u32();r.skip(lodSize-4)}
 let bones=[];if(boneCount){const namesStart=r.offset+boneCount*60;bones=readBones(r,boneCount,namesStart)}
 r.skip(nameTableSize);if(envelopes)readSubsets(r,subsetCount,envelopes.indices);r.skip(facsSize);
 const faceColors=colors.length?Array.from({length:faceCount},(_,face)=>{const channels=[0,0,0];for(let corner=0;corner<3;corner++){const vertex=indices[face*3+corner];for(let k=0;k<3;k++)channels[k]+=colors[vertex*4+k]/3}return'#'+channels.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')}):null;
 const rigData=envelopes?{bones,weights:Array.from({length:vertexCount},(_,v)=>Array.from({length:4},(_,k)=>({boneId:bones[envelopes.indices[v*4+k]]?.id,weight:envelopes.weights[v*4+k]})).filter(item=>item.boneId&&item.weight>0))}:null;
 return{version,positions,normals,uvs,indices,faceColors,rigData,warnings:[]};
}
async function decodeDracoCoreMesh(bitstream){
 const loader=new DRACOLoader();
 loader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/');
 try{
  const geometry=await loader.decodeDracoFile(bitstream.slice().buffer,null,{position:0,normal:1,uv:2,tangent:3,color:4},{position:'Float32Array',normal:'Float32Array',uv:'Float32Array',tangent:'Float32Array',color:'Uint8Array'});
  const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),color=geometry.getAttribute('color'),tangent=geometry.getAttribute('tangent'),index=geometry.getIndex();
  if(!position||position.itemSize!==3||!index)throw Error('Roblox Draco mesh is missing indexed position geometry');
  const positions=Array.from(position.array),indices=Array.from(index.array,Number);
  if(indices.length%3||indices.some(value=>!Number.isInteger(value)||value<0||value>=position.count))throw Error('Roblox Draco mesh has invalid triangle indices');
  const uvs=uv&&uv.itemSize>=2?Array.from({length:uv.count},(_,i)=>[uv.getX(i),1-uv.getY(i)]).flat():[];
  const colors=color?Array.from({length:color.count},(_,i)=>[color.getX(i),color.getY(i),color.getZ(i)].map(value=>Math.max(0,Math.min(255,Math.round(value*(color.array instanceof Uint8Array?1:255))))).flat():[];
  const faceColors=colors.length?Array.from({length:indices.length/3},(_,face)=>{const rgb=[0,0,0];for(let corner=0;corner<3;corner++){const vertex=indices[face*3+corner];for(let k=0;k<3;k++)rgb[k]+=colors[vertex*3+k]/3}return'#'+rgb.map(value=>Math.round(value).toString(16).padStart(2,'0')).join('')}):null;
  return{version:'7.00',positions,normals:normal?Array.from(normal.array):[],uvs,indices,faceColors,rigData:null,warnings:['Roblox FileMesh v7 Draco geometry was decoded using the Three.js Draco worker.']};
 }finally{loader.dispose()}
}
async function parseChunkedMesh(bytes,version){
 const r=new MeshReader(bytes);readHeader(r);let mesh=null,rigData=null;
 while(r.offset<bytes.length){
  if(bytes.length-r.offset<16)throw Error('Roblox mesh chunk header is truncated');
  const type=r.text(8),version=r.u32(),size=r.u32();r.need(size);const chunkBytes=r.bytes.subarray(r.offset,r.offset+size);r.skip(size);const c=new MeshReader(chunkBytes);
  if(type==='COREMESH'&&version===1){
   const count=checkedCount(c.u32(),MAX_VERTICES,'vertex count');if(count*40>c.bytes.length-c.offset)throw Error('Roblox COREMESH vertex block is truncated');
   const positions=[],normals=[],uvs=[],colors=[];
   for(let i=0;i<count;i++){for(let k=0;k<3;k++)positions.push(c.f32());for(let k=0;k<3;k++)normals.push(c.f32());uvs.push(c.f32(),1-c.f32());c.skip(4);for(let k=0;k<4;k++)colors.push(c.u8()/255)}
   const faces=checkedCount(c.u32(),MAX_FACES,'face count');if(faces*12>c.bytes.length-c.offset)throw Error('Roblox COREMESH face block is truncated');const indices=[];for(let i=0;i<faces*3;i++)indices.push(c.u32());if(indices.some(i=>i>=count))throw Error('Roblox mesh face references a missing vertex');
   const faceColors=Array.from({length:faces},(_,face)=>{const rgb=[0,0,0];for(let corner=0;corner<3;corner++){const v=indices[face*3+corner];for(let k=0;k<3;k++)rgb[k]+=colors[v*4+k]/3}return'#'+rgb.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')});
   mesh={version:'6.00',positions,normals,uvs,indices,faceColors,rigData:null,warnings:[]};
  }else if(type==='SKINNING'&&version===1){
   const count=checkedCount(c.u32(),MAX_VERTICES,'skinning vertex count');const env=readEnvelopes(c,count);const boneCount=checkedCount(c.u32(),MAX_BONES,'bone count');const namesStart=c.offset+boneCount*60+4;const bones=readBones(c,boneCount,namesStart);const nameSize=c.u32();c.skip(nameSize);const subsets=c.u32();readSubsets(c,subsets,env.indices);
   rigData={bones,weights:Array.from({length:count},(_,v)=>Array.from({length:4},(_,k)=>({boneId:bones[env.indices[v*4+k]]?.id,weight:env.weights[v*4+k]})).filter(item=>item.boneId&&item.weight>0))};
  }else if(type==='COREMESH'&&version===2){const bitstreamSize=checkedCount(c.u32(),MAX_FILE_BYTES,'Draco bitstream size');c.need(bitstreamSize);mesh=await decodeDracoCoreMesh(c.bytes.slice(c.offset,c.offset+bitstreamSize))}
 }
 if(!mesh)throw Error('Roblox mesh '+version+' does not contain a supported COREMESH chunk');
 if(rigData){if(rigData.weights.length!==mesh.positions.length/3)mesh.warnings.push('SKINNING vertex count does not match COREMESH geometry; skin data was ignored');else mesh.rigData=rigData}
 return mesh;
}
export async function parseRobloxMesh(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);if(bytes.length<13||bytes.length>MAX_FILE_BYTES)throw Error('Roblox mesh file is empty or exceeds the 128 MB import limit');
 const probe=new MeshReader(bytes),version=readHeader(probe);
 if(version==='1.00'||version==='1.01')return readTextV1(bytes,version);
 if(['2.00','3.00','3.01','4.00','4.01','5.00'].includes(version))return parseBinaryV2to5(bytes,version);
 if(version==='6.00'||version==='7.00')return await parseChunkedMesh(bytes,version);
 throw Error('Unsupported Roblox mesh version '+version);
}
