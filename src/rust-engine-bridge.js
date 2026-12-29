const finite=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
export function toPolygonMesh(data){
 if(!data||!Array.isArray(data.positions)||!Array.isArray(data.indices)||data.positions.length%3||data.indices.length%3)throw new Error('Mesh buffers are malformed');
 const vertices=[];for(let i=0;i<data.positions.length;i+=3){const p=data.positions.slice(i,i+3).map(Number);if(p.some(v=>!Number.isFinite(v)))throw new Error('Mesh has a non-finite vertex');vertices.push(p)}
 const palette=Array.isArray(data.faceColors)?data.faceColors.slice():[],colorIndex=new Map(palette.map((c,i)=>[c,i]));
 const triangles=[];for(let i=0;i<data.indices.length;i+=3){const ids=data.indices.slice(i,i+3).map(Number);if(ids.some(v=>!Number.isInteger(v)||v<0||v>=vertices.length))throw new Error('Mesh index is out of range');triangles.push({vertices:ids,uvs:data.uvs?ids.map(id=>[finite(data.uvs[id*2]),finite(data.uvs[id*2+1])]):[[0,0],[0,0],[0,0]],material:colorIndex.get(palette[i/3])||0,color:palette[i/3]||null})}
 const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a,edgeMap=new Map();
 triangles.forEach((face,fi)=>face.vertices.forEach((a,i)=>{const b=face.vertices[(i+1)%3],key=edgeKey(a,b);if(!edgeMap.has(key))edgeMap.set(key,[]);edgeMap.get(key).push(fi)}));
 const normal=face=>{const a=vertices[face.vertices[0]],b=vertices[face.vertices[1]],c=vertices[face.vertices[2]],u=b.map((v,i)=>v-a[i]),v=c.map((x,i)=>x-a[i]);const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;return n.map(x=>x/len)};
 const used=new Set(),faces=[],triangleToFace=Array(triangles.length).fill(-1);
 for(const [key,adjacent] of edgeMap){if(adjacent.length!==2)continue;const [ia,ib]=adjacent;if(used.has(ia)||used.has(ib))continue;const a=triangles[ia],b=triangles[ib];if(a.material!==b.material||a.color!==b.color)continue;const na=normal(a),nb=normal(b);if(na.reduce((sum,v,i)=>sum+v*nb[i],0)<0.9999)continue;
  const [ea,eb]=key.split(':').map(Number);const uvFor=(face,id)=>face.uvs[face.vertices.indexOf(id)]||[0,0];if([ea,eb].some(id=>{const x=uvFor(a,id),y=uvFor(b,id);return Math.abs(x[0]-y[0])>1e-4||Math.abs(x[1]-y[1])>1e-4}))continue;
  const boundary=[];for(const face of [a,b])for(let i=0;i<3;i++){const x=face.vertices[i],y=face.vertices[(i+1)%3];if(edgeKey(x,y)!==key)boundary.push({a:x,b:y,uv:face.uvs[i]})}
  if(boundary.length!==4)continue;const ordered=[boundary[0]],seen=new Set([0]);while(ordered.length<4){const last=ordered[ordered.length-1].b;const next=boundary.findIndex((e,i)=>!seen.has(i)&&e.a===last);if(next<0)break;seen.add(next);ordered.push(boundary[next])}if(ordered.length!==4||ordered[3].b!==ordered[0].a)continue;
  const faceIndex=faces.length;faces.push({vertices:ordered.map(e=>e.a),uvs:ordered.map(e=>e.uv),material:a.material,smooth:false});triangleToFace[ia]=faceIndex;triangleToFace[ib]=faceIndex;used.add(ia);used.add(ib);
 }
 triangles.forEach((face,i)=>{if(!used.has(i)){triangleToFace[i]=faces.length;faces.push({vertices:face.vertices,uvs:face.uvs,material:face.material,smooth:false})}});
 return{mesh:{name:String(data.name||'Mesh'),vertices,faces,loose_edges:[]},palette,blockified:!!data.blockified,triangleToFace};
}
export function fromPolygonMesh(mesh,palette=[],original={}){
 if(!mesh||!Array.isArray(mesh.vertices)||!Array.isArray(mesh.faces))throw new Error('Rust engine returned malformed polygon mesh');
 const positions=[],indices=[],uvs=[],faceColors=[],vertexMap=new Map();let triCount=0;
 const cornerIndex=(vertexId,uv)=>{
  const id=Number(vertexId),p=mesh.vertices[id];if(!Number.isInteger(id)||id<0||id>=mesh.vertices.length||!Array.isArray(p)||p.length!==3||p.some(v=>!Number.isFinite(Number(v))))throw new Error('Rust engine returned invalid vertex data');
  const u=[finite(uv?.[0]),finite(uv?.[1])],key=id+':'+u[0]+':'+u[1];if(vertexMap.has(key))return vertexMap.get(key);
  const index=positions.length/3;positions.push(...p.map(Number));uvs.push(...u);vertexMap.set(key,index);return index;
 };
 for(const face of mesh.faces){
  const ids=face.vertices||[];if(ids.length<3)continue;
  const corners=ids.map((id,i)=>cornerIndex(id,face.uvs?.[i]));
  for(let j=1;j<corners.length-1;j++){
   indices.push(corners[0],corners[j],corners[j+1]);
   if(palette.length)faceColors.push(palette[Number(face.material)||0]||'#ffffff');triCount++;
  }
 }
 return{positions,indices,uvs,...(palette.length?{faceColors}:{}),vertexCount:positions.length/3,triangleCount:triCount,blockified:!!original.blockified};
}
function invokeEngine(core,request){
 let raw;if(core.radinvfx_engine_execute.length<=1){raw=core.radinvfx_engine_execute(JSON.stringify(request))}
 else{if(!core.memory||!core.radinvfx_alloc_bytes||!core.radinvfx_free_bytes)throw new Error('Rust engine memory ABI is unavailable');const input=new TextEncoder().encode(JSON.stringify(request)),inputPtr=core.radinvfx_alloc_bytes(input.length);if(!inputPtr)throw new Error('Could not allocate Rust engine input');let outputPtr=0,required=0;try{new Uint8Array(core.memory.buffer,inputPtr,input.length).set(input);required=core.radinvfx_engine_execute(inputPtr,input.length,0,0);if(!Number.isInteger(required)||required<2||required>16*1024*1024)throw new Error('Rust engine returned an invalid response size');outputPtr=core.radinvfx_alloc_bytes(required);if(!outputPtr)throw new Error('Could not allocate Rust engine output');const written=core.radinvfx_engine_execute(inputPtr,input.length,outputPtr,required);if(written!==required)throw new Error('Rust engine response was truncated');raw=new TextDecoder().decode(new Uint8Array(core.memory.buffer,outputPtr,written))}finally{if(outputPtr)core.radinvfx_free_bytes(outputPtr,required);core.radinvfx_free_bytes(inputPtr,input.length)}}
 const result=JSON.parse(raw);if(!result.ok)throw new Error(result.error||'Rust modeling operation failed');return result
}
export function booleanMesh(core,a,b,operation='union'){
 if(!core||typeof core.radinvfx_engine_execute!=='function')throw new Error('Rust modeling engine is not initialized');
 const left=toPolygonMesh(a),right=toPolygonMesh(b),palette=[...left.palette,...right.palette];
 for(const face of right.mesh.faces)face.material+=left.palette.length;
 const result=invokeEngine(core,{action:'boolean',mesh:left.mesh,other_mesh:right.mesh,operation});
 if(!result.ok)throw new Error(result.error||'Boolean operation failed');
 return fromPolygonMesh(result.mesh,palette,a);
}
const supported=(m)=>{
 const a=finite(m.amount,.25);if(m.brush&&['draw','clay','inflate','crease','smooth','flatten','pinch','grab','displace','twist','mask'].includes(m.brush))return{type:'sculpt',brush:m.brush,center:Array.isArray(m.center)?m.center:[0,0,0],radius:Math.max(.001,finite(m.radius,1)),strength:a,delta:[finite(m.offsetX),finite(m.offsetY),finite(m.offsetZ)]};
 const count=Math.max(1,Math.min(128,Math.round(finite(m.count,3)))),spacing=Math.max(.01,finite(m.spacing,1.25));
 switch(m.type){
 case'merge':case'weld':return{type:'weld',distance:Math.max(1e-7,a)};
  case'mirror':return{type:'mirror',axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,0)))),merge:Math.max(0,finite(m.merge,.0001))};
  case'array':return{type:'array',count,offset:Array.isArray(m.offset)?m.offset.map(v=>finite(v)): [spacing,0,0]};
 case'relax':return{type:'smooth',factor:Math.max(0,Math.min(1,a)),iterations:Math.max(1,Math.min(100,Math.round(finite(m.iterations,2))))};
 case'radialArray':return{type:'radial_array',count,axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,2)))),center:Array.isArray(m.center)?m.center:[0,0,0]};
 case'flipNormals':return{type:'flip_normals'};
 case'center':return{type:'center'};
 case'normalize':return{type:'normalize'};
 case'spherize':return{type:'spherize',amount:Math.max(0,Math.min(1,a))};
 case'skin':return{type:'skin',bones:Array.isArray(m.bones)?m.bones:[],poses:Array.isArray(m.poses)?m.poses:[]};
  case'extrude':return{type:'extrude',distance:a};
  case'bulge':return{type:'bulge',strength:a,radius:Math.max(.0001,finite(m.radius,1))};
  case'wave':return{type:'wave',amplitude:a,frequency:Math.max(.001,finite(m.frequency,2)),axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,2)))),radial:false};
  case'ripple':case'radialWave':return{type:'wave',amplitude:a,frequency:Math.max(.001,finite(m.frequency,4)),axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,2)))),radial:true};
  case'noise':return{type:'displace',strength:a,scale:Math.max(.001,finite(m.scale,1)),seed:Math.floor(finite(m.seed,1))};
 case'mirrorX':return{type:'mirror',axis:0,merge:.0001};
 case'mirrorY':return{type:'mirror',axis:1,merge:.0001};
 case'mirrorZ':return{type:'mirror',axis:2,merge:.0001};
 case'subdivide':return{type:'subdivide',levels:Math.max(1,Math.min(3,Math.round(a)||1))};
 case'subsurf':case'subdivisionSurface':return{type:'subsurf',levels:Math.max(1,Math.min(3,Math.round(finite(m.levels,a)||1)))};
 case'solidify':case'shell':return{type:'solidify',thickness:a};
 case'bevel':return{type:'bevel',width:a};
 case'loopCut':return{type:'loop_cut',edge:Array.isArray(m.edge)?m.edge:[],cuts:Math.max(1,Math.min(32,Math.round(finite(m.cuts,a)||1))),slide:Math.max(-1,Math.min(1,finite(m.slide,0)))};
 case'fillHoles':return{type:'fill_holes'};
 case'bridgeLoops':return{type:'bridge_loops',loop_a:Array.isArray(m.loop_a)?m.loop_a:[],loop_b:Array.isArray(m.loop_b)?m.loop_b:[],twist:Math.max(0,Math.floor(finite(m.twist,0)))};
 case'boolean':return{type:'boolean',operation:m.operation||'difference'};
 case'sculpt':case'draw':case'clay':case'inflate':case'crease':case'flatten':case'pinch':case'grab':case'mask':return{type:'sculpt',brush:m.brush||m.type,center:Array.isArray(m.center)?m.center:[0,0,0],radius:Math.max(.001,finite(m.radius,1)),strength:a,delta:[finite(m.offsetX),finite(m.offsetY),finite(m.offsetZ)]};
 case'smooth':return{type:'smooth',factor:Math.max(0,Math.min(1,a)),iterations:Math.max(1,Math.min(100,Math.round(finite(m.iterations,2))))};
 case'displace':case'displaceX':case'displaceY':case'displaceZ':return{type:'displace',strength:a,scale:Math.max(.001,finite(m.scale,1)),seed:Math.floor(finite(m.seed,1))};
 case'simpleDeform':return{type:'simple_deform',kind:String(m.kind||'twist'),axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,2)))),amount:a};
  case'twist':case'twistX':case'twistZ':case'bend':case'bendX':case'bendZ':case'taper':case'shearX':case'shearY':case'shearZ':case'squash':return{type:'simple_deform',kind:m.type.startsWith('twist')?'twist':m.type.startsWith('bend')?'bend':m.type.startsWith('shear')?'shear':m.type==='squash'?'squash':m.type==='taper'?'taper':'stretch',axis:m.type.endsWith('X')||m.type==='twistX'||m.type==='bendX'||m.type==='shearX'?0:m.type.endsWith('Y')||m.type==='shearY'?1:2,amount:(m.type.startsWith('shear')||m.type==='squash'||m.type==='taper')?a:a*(Math.abs(a)<=10?45:1)};
 case'wireframe':return{type:'wireframe',thickness:Math.max(.0001,a),sides:Math.max(3,Math.min(16,Math.round(finite(m.sides,4))))};
 case'screw':return{type:'screw',angle:finite(m.angle,360),steps:Math.max(1,Math.min(256,Math.round(finite(m.steps,32)))),height:finite(m.height,0),axis:Math.max(0,Math.min(2,Math.floor(finite(m.axis,2))))};
 case'skinSurface':case'pipeSkin':return{type:'skin_surface',radius:Math.max(.0001,a),sides:Math.max(3,Math.min(16,Math.round(finite(m.sides,8))))};
 case'cast':case'toSphere':return{type:'cast',factor:Math.max(0,Math.min(1,a))};
 case'triangulate':return{type:'triangulate'};case'trisToQuads':return{type:'tris_to_quads',angle:Math.max(0,Math.min(180,finite(m.angle,30)))};case'dissolveFlat':return{type:'dissolve_flat',angle:Math.max(0,Math.min(180,finite(m.angle,1)))};
 case'decimate':return{type:'decimate',ratio:Math.max(.02,Math.min(1,a))};
 case'arrayX':return{type:'array',count,offset:[spacing,0,0]};
 case'arrayY':return{type:'array',count,offset:[0,spacing,0]};
 case'arrayZ':return{type:'array',count,offset:[0,0,spacing]};
 default:return null;
 }
};
export function createRustEngineBridge(core){
 const ready=!!core&&typeof core.radinvfx_engine_execute==='function'&&typeof core.radinvfx_alloc_bytes==='function'&&typeof core.radinvfx_free_bytes==='function'&&!!core.memory;
 const runBoolean=(a,b,operation='union')=>booleanMesh(core,a,b,operation);
 const vfxPreset=name=>execute({action:'vfx_preset',name}).effect;
 const validateVfx=effect=>execute({action:'vfx_validate',effect});
 const sampleVfx=(effect,time,origin=[0,0,0],seed=1)=>execute({action:'vfx_sample',effect,time,origin,seed}).particles;
 const execute=request=>{if(!ready)throw new Error('Rust modeling engine is not initialized');return invokeEngine(core,request)};
 const meshAction=(action,data,args={})=>{const source=toPolygonMesh(data),mapped={...args};if(Array.isArray(args.faces))mapped.faces=[...new Set(args.faces.map(index=>source.triangleToFace[Number(index)]??Number(index)))];if(Number.isInteger(args.face))mapped.face=source.triangleToFace[args.face]??args.face;const result=execute({action,mesh:source.mesh,...mapped});return fromPolygonMesh(result.mesh,source.palette,data)};
 const modifierStack=(data,mods)=>{const source=toPolygonMesh(data),palette=[...source.palette],converted=[];for(const m of mods||[]){const item=supported(m);if(!item)return null;if(item.type==='boolean'){if(!m.other_mesh)return null;const other=toPolygonMesh(m.other_mesh);for(const face of other.mesh.faces)face.material+=palette.length;item.other_mesh=other.mesh;palette.push(...other.palette)}converted.push(item)}const result=execute({action:'apply_modifier_stack',mesh:source.mesh,modifiers:converted});return fromPolygonMesh(result.mesh,palette,data)};
 return Object.freeze({ready,execute,createPrimitive:(kind='cube',detail=24)=>{const result=execute({action:'create_primitive',kind:String(kind).toLowerCase(),detail:Math.max(6,Math.min(128,Math.floor(detail)||24))});return fromPolygonMesh(result.mesh,[],{})},meshAction,modifierStack,vfxPreset,validateVfx,sampleVfx,booleanMesh:runBoolean,validateMesh:data=>{const source=toPolygonMesh(data);return execute({action:'validate_mesh',mesh:source.mesh}).report},autoWeights:(data,bones)=>{const source=toPolygonMesh(data);return execute({action:'auto_weights',mesh:source.mesh,bones}).weights},skinMesh:(data,bones,weights,poses=[])=>{const source=toPolygonMesh(data);const result=execute({action:'skin_mesh',mesh:source.mesh,bones,weights,poses});return fromPolygonMesh(result.mesh,source.palette,data)},sampleAnimation:(clip,frame)=>execute({action:'animation_sample',clip,frame}).poses,validateAnimation:clip=>execute({action:'animation_validate',clip}),createRigActionClip:(bones,kind='Walk',{fps=30,durationFrames=60,amount=1}={})=>execute({action:'rig_action_clip',bones,kind,fps,duration_frames:durationFrames,amount}).clip,validateScene:scene=>execute({action:'validate_scene',scene}),sceneBounds:scene=>execute({action:'scene_bounds',scene}).bounds,uvProject:(data,{smart=true,margin=0.02}={})=>meshAction(smart?'uv_smart_project':'uv_box_project',data,smart?{margin}:{}),extrudeFaces:(data,faces,distance=.25)=>meshAction('extrude_faces',data,{faces,distance}),insetFace:(data,face,amount=.2)=>meshAction('inset_face',data,{face,amount}),extrudeIndividual:(data,faces,distance=.25)=>meshAction('extrude_individual',data,{faces,distance}),insetIndividual:(data,faces,amount=.2,depth=0)=>meshAction('inset_individual',data,{faces,amount,depth}),pokeFaces:(data,faces,offset=0)=>meshAction('poke_faces',data,{faces,offset}),connectVertices:(data,vertices)=>meshAction('connect_vertices',data,{vertices}),trisToQuads:(data,angle=30)=>meshAction('tris_to_quads',data,{angle}),dissolveFlat:(data,angle=1)=>meshAction('dissolve_flat',data,{angle}),smoothMesh:(data,factor=.5,iterations=1)=>meshAction('smooth_mesh',data,{factor,iterations}),shrinkFatten:(data,distance=.1)=>meshAction('shrink_fatten',data,{distance}),toSphere:(data,vertices,factor=1,radius=0)=>meshAction('to_sphere',data,{vertices,factor,radius}),randomize:(data,vertices,amount=.1,seed=1)=>meshAction('randomize',data,{vertices,amount,seed}),deleteFaces:(data,faces)=>meshAction('delete_faces',data,{faces}),flipNormals:(data,faces=null)=>meshAction('flip_normals',data,faces?{faces}:{}),mergeVertices:(data,vertices)=>meshAction('merge_vertices',data,{vertices}),transformVertices:(data,vertices,translation=[0,0,0],pivot=[0,0,0],scale=[1,1,1])=>meshAction('transform_selected',data,{vertices,translation,pivot,scale}),bisectPlane:(data,{point=[0,0,0],normal=[0,0,1],keepPositive=true,fill=true}={})=>meshAction('bisect_plane',data,{point,normal,keep_positive:keepPositive,fill}),recalculateNormals:(data,inside=false)=>meshAction('recalculate_normals',data,{inside}),uvPlane:(data,right=[1,0,0],up=[0,1,0])=>meshAction('uv_plane',data,{right,up}),uvRound:(data,sphere=false)=>meshAction('uv_round',data,{sphere}),sculptDab:(data,{brush='draw',center=[0,0,0],radius=1,strength=.2,delta=[0,0,0],mask=[]}={})=>{const source=toPolygonMesh(data);const result=execute({action:'sculpt_dab',mesh:source.mesh,brush,center,radius,strength,delta,mask});return{mesh:fromPolygonMesh(result.mesh,source.palette,data),mask:result.mask}},loopCut:(data,edge,cuts=1,slide=0)=>meshAction('loop_cut',data,{edge,cuts,slide}),fillHoles:data=>{const source=toPolygonMesh(data);const result=execute({action:'fill_holes',mesh:source.mesh});return{mesh:fromPolygonMesh(result.mesh,source.palette,data),filled:result.filled}},bridgeLoops:(data,loopA,loopB,twist=0)=>meshAction('bridge_loops',data,{loop_a:loopA,loop_b:loopB,twist}),evaluateSceneObject:(scene,objectId)=>{const result=execute({action:'evaluate_scene_object',scene,object_id:objectId});return fromPolygonMesh(result.mesh,[],{})}});
}
