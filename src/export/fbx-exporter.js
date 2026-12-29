const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const cleanName=value=>String(value||'Mesh').replace(/[\r\n\0]/g,' ').replace(/[^\w .-]/g,'_').trim()||'Mesh';
const quote=value=>'"'+String(value).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[\r\n]/g,' ')+'"';
const fmt=value=>{const n=finite(value);return Object.is(n,-0)?'0':Number(n.toFixed(7)).toString()};
const vector=(v,fallback)=>Array.isArray(v)&&v.length===3?v.map((x,i)=>finite(x,fallback[i])):fallback;
function arrayBlock(name,values){
 const chunks=[];for(let i=0;i<values.length;i+=12)chunks.push('        '+values.slice(i,i+12).map(fmt).join(', '));
 return '    '+name+': *'+values.length+' {\n'+(chunks.length?'        a: '+chunks.join(',\n        '):'        a:')+'\n    }';
}
function hexColor(value){
 const raw=String(value||'#9b83e8').replace('#','');
 if(!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw))return[.6078,.5137,.9098];
 const full=raw.length===3?raw.split('').map(x=>x+x).join(''):raw;
 return[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255);
}
function meshFor(object,meshResolver){
 const mesh=object?.properties?.customMeshData||object?.meshData||meshResolver?.(object);
 if(!mesh||!Array.isArray(mesh.positions)||!Array.isArray(mesh.indices))return null;
 const positions=mesh.positions.map(Number),indices=mesh.indices.map(Number),count=positions.length/3;
 if(positions.length<9||positions.length%3||positions.some(v=>!Number.isFinite(v)))throw Error((object.name||'Mesh')+' has invalid vertex data.');
 if(indices.length<3||indices.length%3||indices.some(v=>!Number.isInteger(v)||v<0||v>=count))throw Error((object.name||'Mesh')+' has invalid triangle indices.');
 return{positions,indices,uvs:Array.isArray(mesh.uvs)&&mesh.uvs.length===count*2&&mesh.uvs.every(Number.isFinite)?mesh.uvs:null};
}
function vertexNormals(positions,indices){
 const normals=new Float64Array(positions.length);
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
  const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
  const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
  for(const k of [a,b,c])for(let j=0;j<3;j++)normals[k+j]+=n[j];
 }
 for(let i=0;i<normals.length;i+=3){const length=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;for(let j=0;j<3;j++)normals[i+j]/=length}
 return Array.from(normals);
}
function specialMeshTransform(object,positions){
 if(object.className!=='SpecialMesh')return positions;
 const scale=vector(object.properties?.scale,[1,1,1]),offset=vector(object.properties?.offset,[0,0,0]),out=[];
 for(let i=0;i<positions.length;i+=3)out.push(positions[i]*scale[0]+offset[0],positions[i+1]*scale[1]+offset[1],positions[i+2]*scale[2]+offset[2]);
 return out;
}
/**
 * Independent ASCII FBX 7.4 writer for radinVFX.
 * Exports triangle geometry, normals, UVs, object transforms and basic materials.
 * Unsupported scene systems are reported instead of silently discarded.
 */
export function buildAsciiFbx(objects=[],{meshResolver=null,unitScale=1,maxTriangles=200000,sceneName='radinVFX Scene',tracks={},includeHidden=false}={}){
 if(!Array.isArray(objects))throw Error('FBX export expects a scene object array.');
 const scale=finite(unitScale,1),limit=Math.trunc(finite(maxTriangles,200000));
 if(scale<=0||scale>10000)throw Error('FBX unit scale must be greater than 0 and no more than 10000.');
 if(limit<1||limit>2000000)throw Error('FBX triangle limit must be between 1 and 2,000,000.');
 const rows=[],warnings=[],used=new Set();let totalTriangles=0;
 for(const object of objects){
  if(!object||(!includeHidden&&(object.visible===false||object.properties?.visible===false)))continue;
  if(!['Part','MeshPart','SpecialMesh'].includes(object.className))continue;
  const mesh=meshFor(object,meshResolver);if(!mesh)continue;
  const triangles=mesh.indices.length/3;totalTriangles+=triangles;
  if(totalTriangles>limit)throw Error('FBX export exceeds the '+limit.toLocaleString()+' triangle limit. Reduce mesh detail or export fewer objects.');
  let name=cleanName(object.name),base=name,suffix=2;while(used.has(name.toLowerCase()))name=base+'_'+suffix++;used.add(name.toLowerCase());
  const positions=specialMeshTransform(object,mesh.positions),indices=mesh.indices.slice();
  const normals=vertexNormals(positions,indices),uvs=mesh.uvs||new Array(positions.length/3*2).fill(0);
  const position=vector(object.position,[0,0,0]).map(v=>v*scale),rotation=vector(object.rotation,[0,0,0]).map(v=>v*180/Math.PI),size=vector(object.size,[1,1,1]);
  const color=hexColor(object.color),opacity=1-Math.max(0,Math.min(1,finite(object.transparency,0)));
  const roughness=Math.max(.04,Math.min(1,finite(object.properties?.roughness,.72)));
  const metalness=Math.max(0,Math.min(1,finite(object.properties?.metalness,0)));
  rows.push({object,name,positions,indices,normals,uvs,position,rotation,size,color,opacity,roughness,metalness,triangles});
 }
 if(!rows.length)throw Error('There are no visible mesh objects with valid local geometry to export.');
 const visible=includeHidden?objects.filter(Boolean):objects.filter(o=>o&&o.visible!==false&&o.properties?.visible!==false);
 const lights=visible.filter(o=>['PointLight','SpotLight','SurfaceLight'].includes(o.className)).length;
 const effects=visible.filter(o=>['ParticleEmitter','Beam','Trail'].includes(o.className)).length;
 const hasAnimation=Object.values(tracks||{}).some(keys=>Array.isArray(keys)&&keys.length>0);
 if(lights)warnings.push(lights+' light object(s) are not included in this static-mesh FBX.');
 if(effects)warnings.push(effects+' VFX object(s) are not included in this FBX.');
 if(hasAnimation)warnings.push('Animation tracks are not embedded in this FBX exporter; use GLB for supported scene animation.');
 if(rows.some(r=>r.object.properties?.textureData||r.object.properties?.textureId))warnings.push('Image textures are not embedded in this FBX export; diffuse material colors and basic surface values are included.');
 if(rows.some(r=>r.metalness>0||r.roughness!==.72))warnings.push('PBR roughness/metalness are written as FBX material properties; target applications may interpret them differently.');
 const ids=rows.map((_,i)=>({geometry:100000+i*3,model:100001+i*3,material:100002+i*3}));
 const count=rows.length,definitions=1+count*3;
 const out=[
 '; FBX 7.4.0 project file',
 '; Generated by radinVFX - independent ASCII FBX exporter',
 'FBXHeaderExtension:  {',
 ' FBXHeaderVersion: 1003',
 ' FBXVersion: 7400',
 ' Creator: '+quote('radinVFX'),
 '}',
 'GlobalSettings:  {',
 ' Version: 1000',
 ' Properties70:  {',
 '  P: "UpAxis", "int", "Integer", "", 1',
 '  P: "UpAxisSign", "int", "Integer", "", 1',
 '  P: "FrontAxis", "int", "Integer", "", 2',
 '  P: "FrontAxisSign", "int", "Integer", "", 1',
 '  P: "CoordAxis", "int", "Integer", "", 0',
 '  P: "CoordAxisSign", "int", "Integer", "", 1',
 '  P: "UnitScaleFactor", "double", "Number", "", 100',
 '  P: "OriginalUnitScaleFactor", "double", "Number", "", 100',
 ' }',
 '}',
 'Documents:  {',
 ' Count: 1',
 ' Document: 1, '+quote(cleanName(sceneName)) +', "Scene" {',
 '  Properties70:  { P: "SourceObject", "object", "", "", 0 }',
 '  RootNode: 0',
 ' }',
 '}',
 'References:  { }',
 'Definitions:  {',
 ' Version: 100',
 ' Count: '+definitions,
 ' ObjectType: "Model" { Count: '+(count+1)+' }',
 ' ObjectType: "Geometry" { Count: '+count+' }',
 ' ObjectType: "Material" { Count: '+count+' }',
 '}',
 'Objects:  {',
 ' Model: 0, "Model::Scene", "Null" {',
 '  Version: 232',
 '  Properties70:  {',
 '   P: "InheritType", "enum", "", "", 1',
 '   P: "RotationActive", "bool", "", "", 1',
 '   P: "DefaultAttributeIndex", "int", "Integer", "", 0',
 '  }',
 '  Shading: T',
 '  Culling: "CullingOff"',
 ' }'
 ];
 for(let index=0;index<rows.length;index++){
  const row=rows[index],id=ids[index],faceCount=row.indices.length/3;
  const polygonIndices=[];for(let i=0;i<row.indices.length;i+=3)polygonIndices.push(row.indices[i],row.indices[i+1],-row.indices[i+2]-1);
  const materialValues=new Array(faceCount).fill(0);
  out.push(
  ' Geometry: '+id.geometry+', '+quote('Geometry::'+row.name)+', "Mesh" {',
  '  GeometryVersion: 124',
  arrayBlock('Vertices',row.positions),
  arrayBlock('PolygonVertexIndex',polygonIndices),
  '  LayerElementNormal: 0 {',
  '   Version: 101',
  '   Name: ""',
  '   MappingInformationType: "ByVertice"',
  '   ReferenceInformationType: "Direct"',
  arrayBlock('Normals',row.normals),
  '  }',
  '  LayerElementUV: 0 {',
  '   Version: 101',
  '   Name: "UVMap"',
  '   MappingInformationType: "ByPolygonVertex"',
  '   ReferenceInformationType: "IndexToDirect"',
  arrayBlock('UV',row.uvs),
  arrayBlock('UVIndex',row.indices),
  '  }',
  '  LayerElementMaterial: 0 {',
  '   Version: 101',
  '   Name: ""',
  '   MappingInformationType: "ByPolygon"',
  '   ReferenceInformationType: "IndexToDirect"',
  arrayBlock('Materials',materialValues),
  '  }',
  '  Layer: 0 {',
  '   Version: 100',
  '   LayerElement: { Type: "LayerElementNormal" TypedIndex: 0 }',
  '   LayerElement: { Type: "LayerElementUV" TypedIndex: 0 }',
  '   LayerElement: { Type: "LayerElementMaterial" TypedIndex: 0 }',
  '  }',
  ' }',
  ' Model: '+id.model+', '+quote('Model::'+row.name)+', "Mesh" {',
  '  Version: 232',
  '  Properties70:  {',
  '   P: "Lcl Translation", "Lcl Translation", "", "A", '+row.position.map(fmt).join(', '),
  '   P: "Lcl Rotation", "Lcl Rotation", "", "A", '+row.rotation.map(fmt).join(', '),
  '   P: "Lcl Scaling", "Lcl Scaling", "", "A", '+row.size.map(fmt).join(', '),
  '   P: "Shading", "bool", "", "", 1',
  '   P: "Culling", "enum", "", "", 0',
  '  }',
  '  Shading: T',
  '  Culling: "CullingOff"',
  ' }',
  ' Material: '+id.material+', '+quote('Material::'+row.name)+', "" {',
  '  Version: 102',
  '  ShadingModel: "phong"',
  '  MultiLayer: 0',
  '  Properties70:  {',
  '   P: "DiffuseColor", "Color", "", "A", '+row.color.map(fmt).join(', '),
  '   P: "Opacity", "double", "Number", "", '+fmt(row.opacity),
  '   P: "Shininess", "double", "Number", "", '+fmt((1-row.roughness)*100),
  '   P: "Roughness", "double", "Number", "", '+fmt(row.roughness),
  '   P: "Metalness", "double", "Number", "", '+fmt(row.metalness),
  '  }',
  ' }'
  );
 }
 out.push('}', 'Connections:  {');
 for(let i=0;i<rows.length;i++){const id=ids[i];out.push(' C: "OO", '+id.geometry+', '+id.model,' C: "OO", '+id.model+', 0',' C: "OO", '+id.material+', '+id.model)}
 out.push('}', 'Takes:  { Current: "" }','');
 const bytes=new TextEncoder().encode(out.join('\n'));
 return{bytes,format:'fbx',stats:{meshes:rows.length,triangles:totalTriangles,materials:rows.length,bytes:bytes.byteLength,unitScale:scale},warnings};
}
