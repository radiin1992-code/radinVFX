export const ROBLOX_MESH_TRIANGLE_LIMIT=20000;
export function isRobloxAssetUri(v){return typeof v==='string'&&(/^rbxasset(?:id)?:\/\/[A-Za-z0-9_./-]+$/.test(v)||/^https:\/\/(www\.)?roblox\.com\/asset\/?\?id=\d+$/i.test(v))}
export function getObjectMesh(o,radinMesh,options={}){const p=o?.properties||{},m=p.customMeshData||o?.meshData;let data=m?.positions&&m?.indices?m:null;if(!data){const t=p.proceduralType||p.meshType;if(!radinMesh?.createMeshData||!t)return null;data=radinMesh.createMeshData(t,p.meshDetail||24,p.meshModifiers||[])}if(!data)return null;if(options.blockify===true&&!data.blockified&&typeof radinMesh?.blockifyMeshData==='function')data=radinMesh.blockifyMeshData(data,options.resolution||16);return data}
export function assessMeshPart(o,radinMesh){const p=o?.properties||{},meshId=p.meshId||o?.meshId||'',mesh=getObjectMesh(o,radinMesh),triangles=mesh?.indices?.length?Math.floor(mesh.indices.length/3):0;if(isRobloxAssetUri(meshId))return{status:'has-asset',meshId,triangles,warnings:[]};if(!triangles)return{status:'no-geometry',meshId:'',triangles:0,warnings:['No valid geometry or Roblox MeshId']};const warnings=['Custom geometry is exported as OBJ; upload it in Roblox Studio and assign the resulting asset ID to MeshId'];if(triangles>ROBLOX_MESH_TRIANGLE_LIMIT)warnings.push('Mesh exceeds the configured 20,000-triangle advisory limit');return{status:'needs-asset-upload',meshId:'',triangles,warnings}}
// Build a bounded, tapered tube mesh from the editor's editable HairSystem strands.
// This geometry is exported as Roblox-native wedge fallbacks plus the full OBJ source.
export function hairSystemToMesh(object,options={}){
 const props=object?.properties||{},strands=Array.isArray(props.strands)?props.strands:[],maxStrands=Math.max(1,Math.min(64,Math.floor(Number(options.maxStrands)||64))),segments=Math.max(4,Math.min(128,Math.floor(Number(props.segmentsPerStrand)||48))),sides=6;
 if(!strands.length)throw new Error('HairSystem has no strands to export');
 const positions=[],indices=[],uvs=[];
 const vec=(value,fallback)=>Array.isArray(value)&&value.length===3&&value.every(v=>Number.isFinite(Number(v)))?value.map(Number):fallback;
 const add=(p)=>{positions.push(p[0],p[1],p[2]);return positions.length/3-1};
 const catmull=(p0,p1,p2,p3,t)=>{const t2=t*t,t3=t2*t;return [0,1,2].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3))};
 for(const strand of strands.slice(0,maxStrands)){
  const controls=(Array.isArray(strand.control_points)?strand.control_points:[]).map(v=>vec(v,null)).filter(Boolean);
  const points=[vec(strand.root,[0,0,0]),...controls,vec(strand.tip,[0,1,0])];
  if(points.length<2)continue;
  const sampled=[];
  const spans=points.length-1;
  for(let i=0;i<=segments;i++){
   const u=i/segments*spans,segment=Math.min(spans-1,Math.floor(u)),t=u-segment;
   sampled.push(catmull(points[Math.max(0,segment-1)],points[segment],points[segment+1],points[Math.min(points.length-1,segment+2)],t));
  }
  const baseRadius=Math.max(.001,Math.min(2,Number(strand.radius)||.035)),tipRadius=Math.max(0,Math.min(baseRadius,Number(strand.tip_radius??baseRadius*.08)));
  const start=positions.length/3;
  for(let i=0;i<=segments;i++){
   const point=sampled[i],before=sampled[Math.max(0,i-1)],after=sampled[Math.min(segments,i+1)];
   const tangent=after.map((v,k)=>v-before[k]),length=Math.hypot(...tangent)||1,dir=tangent.map(v=>v/length);
   const ref=Math.abs(dir[1])<.9?[0,1,0]:[1,0,0];
   let normal=[dir[1]*ref[2]-dir[2]*ref[1],dir[2]*ref[0]-dir[0]*ref[2],dir[0]*ref[1]-dir[1]*ref[0]];
   const nl=Math.hypot(...normal)||1;normal=normal.map(v=>v/nl);
   const binormal=[dir[1]*normal[2]-dir[2]*normal[1],dir[2]*normal[0]-dir[0]*normal[2],dir[0]*normal[1]-dir[1]*normal[0]];
   const t=i/segments,radius=baseRadius+(tipRadius-baseRadius)*t;
   for(let j=0;j<sides;j++){
    const angle=j/sides*Math.PI*2,c=Math.cos(angle),sn=Math.sin(angle);
    add(point.map((v,k)=>v+radius*(normal[k]*c+binormal[k]*sn)));uvs.push(t,j/sides);
   }
  }
  for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){
   const a=start+i*sides+j,b=start+i*sides+(j+1)%sides,c=start+(i+1)*sides+(j+1)%sides,d=start+(i+1)*sides+j;
   indices.push(a,b,d,b,c,d);
  }
  const firstCenter=add(sampled[0]),lastCenter=add(sampled[segments]);uvs.push(0,0,1,0);
  for(let j=0;j<sides;j++){const next=(j+1)%sides;indices.push(firstCenter,start+next,start+j);const end=start+segments*sides;indices.push(lastCenter,end+j,end+next)}
 }
 if(indices.length<3)throw new Error('HairSystem has no valid strand geometry');
 return{name:String(object?.name||'HairSystem'),positions,indices,uvs,vertexCount:positions.length/3,triangleCount:indices.length/3,blockified:false};
}
export function meshToObj(m,name='radinVFX_Mesh'){const p=m?.positions,ix=m?.indices;if(!p||!ix||p.length<9||p.length%3||ix.length<3||ix.length%3)throw Error('Mesh has no valid triangle geometry');const vc=p.length/3;if([...p].some(v=>!Number.isFinite(v)))throw Error('Mesh contains non-finite vertices');if([...ix].some(i=>!Number.isInteger(i)||i<0||i>=vc))throw Error('Mesh contains invalid triangle indices');const n=new Float64Array(p.length);for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],q=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];for(const k of [a,b,c])for(let j=0;j<3;j++)n[k+j]+=q[j]}for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let j=0;j<3;j++)n[i+j]/=l}const uv=Array.isArray(m.uvs)&&m.uvs.length===vc*2?m.uvs:null;if(uv&&uv.some(v=>!Number.isFinite(v)))throw Error('Mesh contains non-finite UV coordinates');const lines=['# radinVFX OBJ export','o '+String(name).replace(/[^A-Za-z0-9_-]+/g,'_')];for(let i=0;i<p.length;i+=3)lines.push('v '+p[i]+' '+p[i+1]+' '+p[i+2]);if(uv)for(let i=0;i<uv.length;i+=2)lines.push('vt '+uv[i]+' '+uv[i+1]);for(let i=0;i<n.length;i+=3)lines.push('vn '+n[i]+' '+n[i+1]+' '+n[i+2]);for(let i=0;i<ix.length;i+=3)lines.push('f '+[ix[i],ix[i+1],ix[i+2]].map(v=>uv?(v+1)+'/'+(v+1)+'/'+(v+1):(v+1)+'//'+(v+1)).join(' '));return lines.join('\n')+'\n'}


// Convert editable triangle meshes to Roblox-native WedgeParts. Roblox binary
// models cannot embed arbitrary editor vertex buffers as a MeshPart; this
// surface-shell fallback mirrors the practical strategy used by RuForma Studio.
// The caller supplies the scene transform and matrix-to-Euler conversion so
// this module stays independent of Three.js and can be unit-tested.
// The XML staging buffer is capped at 8 MiB; this cap keeps wedge expansion bounded.
export const ROBLOX_WEDGE_TRIANGLE_LIMIT = 3000;

export function simplifyMeshForRoblox(mesh,radinMesh,maxTriangles=ROBLOX_WEDGE_TRIANGLE_LIMIT){
 const originalTriangles=Math.floor((mesh?.indices?.length||0)/3),limit=Math.min(ROBLOX_WEDGE_TRIANGLE_LIMIT,Math.floor(Number(maxTriangles)||ROBLOX_WEDGE_TRIANGLE_LIMIT));
 if(originalTriangles<=limit)return{mesh,originalTriangles,triangles:originalTriangles,simplified:false};
 if(typeof radinMesh?.deform!=='function')throw new Error('Mesh has '+originalTriangles+' triangles; Roblox part fallback is limited to '+limit+' triangles and no mesh decimator is available');
 let reduced=mesh;
 for(let attempt=0;attempt<6;attempt++){
  const current=Math.floor((reduced?.indices?.length||0)/3);
  if(current<=limit)break;
  const keep=Math.max(.05,Math.min(.95,(limit/current)*.88));
  reduced=radinMesh.deform(reduced,[{type:'decimate',amount:1-keep,seed:17+attempt}]);
 }
 const triangles=Math.floor((reduced?.indices?.length||0)/3);
 if(!reduced||triangles<1||triangles>limit)throw new Error('Could not simplify mesh to the '+limit+'-triangle Roblox fallback limit; current mesh has '+triangles+' triangles');
 return{mesh:reduced,originalTriangles,triangles,simplified:true};
}


export function meshToRobloxWedges(mesh, options = {}) {
  const positions = mesh?.positions, indices = mesh?.indices;
  if ((!Array.isArray(positions) && !ArrayBuffer.isView(positions)) ||
      (!Array.isArray(indices) && !ArrayBuffer.isView(indices))) {
    throw new Error('Mesh positions and indices must be arrays');
  }
  if (positions.length < 9 || positions.length % 3 || indices.length < 3 || indices.length % 3) {
    throw new Error('Mesh must contain complete triangle geometry');
  }
  const vertexCount = positions.length / 3;
  for (const value of positions) if (!Number.isFinite(Number(value))) throw new Error('Mesh contains non-finite vertices');
  for (const index of indices) if (!Number.isInteger(Number(index)) || index < 0 || index >= vertexCount) throw new Error('Mesh contains invalid triangle indices');
  const triangleCount = indices.length / 3;
  const requestedLimit = options.maxTriangles == null ? ROBLOX_WEDGE_TRIANGLE_LIMIT : Math.floor(Number(options.maxTriangles));
  if (!Number.isFinite(requestedLimit) || requestedLimit < 1) throw new Error('maxTriangles must be a positive integer');
  const limit = Math.min(ROBLOX_WEDGE_TRIANGLE_LIMIT, requestedLimit);
  if (triangleCount > limit) throw new Error('Mesh has ' + triangleCount + ' triangles; Roblox part export is limited to ' + limit + ' triangles per object. Reduce mesh detail or simplify it before exporting.');
  const transformPoint = typeof options.transformPoint === 'function' ? options.transformPoint : point => point;
  const rotationFromBasis = options.rotationFromBasis;
  if (typeof rotationFromBasis !== 'function') throw new Error('A rotationFromBasis converter is required for Roblox part export');
  const sub = (a,b) => a.map((v,i)=>v-b[i]), add = (a,b) => a.map((v,i)=>v+b[i]);
  const mul = (a,k) => a.map(v=>v*k), dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const length = a => Math.hypot(...a), normalize = a => {const n=length(a);return n>1e-10?mul(a,1/n):[0,0,0]};
  const transformed = new Array(vertexCount), boundsMin=[Infinity,Infinity,Infinity], boundsMax=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<vertexCount;i++){
    const p=transformPoint([Number(positions[i*3]),Number(positions[i*3+1]),Number(positions[i*3+2])],i);
    if(!p||p.length!==3||p.some(v=>!Number.isFinite(Number(v))))throw new Error('Mesh transform produced invalid coordinates');
    transformed[i]=p.map(Number);
    for(let axis=0;axis<3;axis++){boundsMin[axis]=Math.min(boundsMin[axis],transformed[i][axis]);boundsMax[axis]=Math.max(boundsMax[axis],transformed[i][axis]);}
  }
  const maxDimension=Math.max(...boundsMax.map((v,i)=>v-boundsMin[i]),.001);
  const thickness=Math.max(.001,Math.min(.05,maxDimension*.02));
  const tolerance=Math.max(1e-5,maxDimension*1e-4);
  const triangles=[];
  for(let face=0;face<triangleCount;face++){
    const ids=[0,1,2].map(k=>Number(indices[face*3+k])),points=ids.map(i=>transformed[i]);
    const normal=normalize(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    if(length(normal)<1e-8)continue;
    triangles.push({face,ids,points,normal,color:Array.isArray(mesh.faceColors)?mesh.faceColors[face]:null});
  }
  if(!triangles.length)throw new Error('Mesh has no non-degenerate triangles to export');
  const edgeMap=new Map();
  for(let ti=0;ti<triangles.length;ti++){
    const ids=triangles[ti].ids;
    for(const [a,b,opposite] of [[ids[0],ids[1],ids[2]],[ids[1],ids[2],ids[0]],[ids[2],ids[0],ids[1]]]){
      const key=a<b?a+':'+b:b+':'+a,entry=edgeMap.get(key)||[];
      entry.push({triangle:ti,opposite,a,b});edgeMap.set(key,entry);
    }
  }
  const rectangles=[],wedges=[],consumed=new Set();
  const validRotation=basis=>{
    const rotation=rotationFromBasis(...basis);
    if(!Array.isArray(rotation)||rotation.length<3||rotation.slice(0,3).some(v=>!Number.isFinite(Number(v))))throw new Error('Rotation conversion returned invalid Euler angles');
    return rotation.slice(0,3).map(Number);
  };
  // Match RuForma's rectangular-face optimization: two coplanar triangles
  // forming a true rectangle become one thin Part instead of two wedge pairs.
  for(const adjacent of edgeMap.values()){
    if(adjacent.length!==2)continue;
    const [left,right]=adjacent,ta=triangles[left.triangle],tb=triangles[right.triangle];
    if(consumed.has(left.triangle)||consumed.has(right.triangle))continue;
    if(dot(ta.normal,tb.normal)<.9995)continue;
    if(ta.color&&tb.color&&ta.color!==tb.color)continue;
    const u=left.a,v=left.b,x=left.opposite,y=right.opposite;
    const candidates=[[transformed[x],transformed[u],transformed[y],transformed[v]],[transformed[x],transformed[v],transformed[y],transformed[u]]];
    let quad=null;
    for(const q of candidates){
      const a=sub(q[1],q[0]),b=sub(q[3],q[0]),expected=add(q[0],add(a,b));
      if(Math.abs(dot(normalize(a),normalize(b)))<1e-3&&length(sub(q[2],expected))<tolerance*Math.max(1,length(a),length(b))){quad=q;break}
    }
    if(!quad)continue;
    const normal=ta.normal;
    let [p0,p1,p2,p3]=quad,a=sub(p1,p0),b=sub(p3,p0);
    if(dot(cross(a,b),normal)<0){[p1,p3]=[p3,p1];a=sub(p1,p0);b=sub(p3,p0)}
    const xAxis=normalize(a),zAxis=normalize(b),yAxis=normalize(cross(zAxis,xAxis));
    if(length(yAxis)<1e-8)continue;
    const position=sub(mul(add(p0,p2),.5),mul(normal,thickness*.5));
    rectangles.push({position,rotation:validRotation([xAxis,yAxis,zAxis]),size:[length(a),thickness,length(b)],faceIndices:[ta.face,tb.face],color:ta.color||tb.color||null});
    consumed.add(left.triangle);consumed.add(right.triangle);
  }
  for(let ti=0;ti<triangles.length;ti++){
    if(consumed.has(ti))continue;
    const tri=triangles[ti],q=tri.points.slice(),edgeLengthSq=(a,b)=>dot(sub(q[a],q[b]),sub(q[a],q[b]));
    for(let turn=0;turn<3;turn++){if(edgeLengthSq(1,2)>=edgeLengthSq(0,1)&&edgeLengthSq(1,2)>=edgeLengthSq(0,2))break;q.push(q.shift())}
    const [a,b,c]=q,edge=normalize(sub(c,b)),projection=add(b,mul(edge,dot(sub(a,b),edge))),altitude=sub(a,projection),altitudeLength=length(altitude);
    if(altitudeLength<1e-5)continue;
    const yAxis=normalize(altitude);
    for(const endpoint of [b,c]){
      const side=sub(endpoint,projection),sideLength=length(side);
      if(sideLength<1e-5)continue;
      const zAxis=mul(normalize(side),-1),xAxis=normalize(cross(yAxis,zAxis));
      if(length(xAxis)<1e-8)continue;
      const position=sub(mul(add(a,endpoint),.5),mul(tri.normal,thickness*.5));
      wedges.push({position,rotation:validRotation([xAxis,yAxis,zAxis]),size:[thickness,altitudeLength,sideLength],faceIndex:tri.face,color:tri.color||null});
    }
  }
  if(!rectangles.length&&!wedges.length)throw new Error('Mesh has no non-degenerate faces to export');
  return {rectangles,wedges,triangleCount,exportedTriangles:triangles.length,skippedDegenerate:triangleCount-triangles.length,partCount:rectangles.length+wedges.length,thickness};
}
