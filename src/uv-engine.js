const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finiteArray=(a)=>Array.isArray(a)&&a.every(Number.isFinite);
const find=(parent,x)=>parent[x]===x?x:(parent[x]=find(parent,parent[x]));
const join=(parent,a,b)=>{a=find(parent,a);b=find(parent,b);if(a!==b)parent[b]=a};
export function findUVIslands(mesh){
 const positions=mesh?.positions,indices=mesh?.indices,uvs=mesh?.uvs;
 if(!finiteArray(positions)||positions.length%3||!Array.isArray(indices)||indices.length%3||!finiteArray(uvs)||uvs.length!==positions.length/3*2)throw Error('UV island detection needs valid mesh positions, triangle indices and per-vertex UVs');
 const vertexCount=positions.length/3,triangleCount=indices.length/3;
 if(indices.some(v=>!Number.isInteger(v)||v<0||v>=vertexCount))throw Error('UV island mesh contains an out-of-range vertex index');
 const parent=Array.from({length:triangleCount},(_,i)=>i),edges=new Map();
 for(let t=0;t<triangleCount;t++){const tri=indices.slice(t*3,t*3+3);for(const [a,b] of [[tri[0],tri[1]],[tri[1],tri[2]],[tri[2],tri[0]]]){const key=a<b?a+':'+b:b+':'+a,prior=edges.get(key);if(prior!==undefined)join(parent,t,prior);else edges.set(key,t)}}
 const groups=new Map();for(let t=0;t<triangleCount;t++){const root=find(parent,t);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(t)}
 const islands=[...groups.values()].map((triangles,index)=>{const vertices=new Set();for(const t of triangles)for(let k=0;k<3;k++)vertices.add(indices[t*3+k]);let minU=Infinity,minV=Infinity,maxU=-Infinity,maxV=-Infinity;for(const v of vertices){const u=uvs[v*2],w=uvs[v*2+1];minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,w);maxV=Math.max(maxV,w)}return{id:index,triangles,vertices:[...vertices],bounds:{minU,minV,maxU,maxV,width:maxU-minU,height:maxV-minV}}});
 return {islandCount:islands.length,triangleCount,vertexCount,islands};
}
function shelfPack(items,scale,gap,rotate=true){
 let x=0,y=0,rowHeight=0;const placements=[];
 for(const item of items){
  const orientations=[false,...(rotate&&Math.abs(item.width-item.height)>1e-9?[true]:[])],candidates=[];
  for(const rotated of orientations){
   const w=Math.max(1e-7,(rotated?item.height:item.width)*scale)+gap*2,h=Math.max(1e-7,(rotated?item.width:item.height)*scale)+gap*2;
   if(w>1+1e-9||h>1+1e-9)continue;
   const nextRow=x+w>1+1e-9,nx=nextRow?0:x,ny=nextRow?y+rowHeight:y,nr=nextRow?0:rowHeight;
   if(ny+h>1+1e-9)continue;
   const height=ny+Math.max(nr,h),widthRemainder=1-(nx+w);
   candidates.push({rotated,w,h,x:nx,y:ny,rowHeight:Math.max(nr,h),score:height+widthRemainder*.0001});
  }
  if(!candidates.length)return null;
  candidates.sort((a,b)=>a.score-b.score||Number(a.rotated)-Number(b.rotated));
  const chosen=candidates[0];placements.push({id:item.id,x:chosen.x,y:chosen.y,width:chosen.w,height:chosen.h,rotated:chosen.rotated});
  x=chosen.x+chosen.w;y=chosen.y;rowHeight=chosen.rowHeight;
 }
 return placements;
}
export function packUVIslands(mesh,{padding=.01,rotate=true}={}){
 const detected=findUVIslands(mesh),gap=clamp(Number(padding)||0,0,.1),allowRotation=rotate!==false,items=detected.islands.map(island=>({id:island.id,width:Math.max(island.bounds.width,1e-5),height:Math.max(island.bounds.height,1e-5),island})).sort((a,b)=>Math.max(b.width,b.height)-Math.max(a.width,a.height));
 let low=0,high=1,best=shelfPack(items,0,gap,allowRotation);if(!best)throw Error('UV islands cannot fit with the requested padding');for(let i=0;i<36;i++){const mid=(low+high)/2,placed=shelfPack(items,mid,gap,allowRotation);if(placed){low=mid;best=placed}else high=mid}
 low=Math.max(0,low-1e-7);best=shelfPack(items,low,gap,allowRotation);if(!best)throw Error('UV islands cannot fit safely inside the 0–1 tile');
 const byId=new Map(best.map(p=>[p.id,p])),uvs=mesh.uvs.slice();
 for(const item of items){const place=byId.get(item.id),bounds=item.island.bounds;for(const vertex of item.island.vertices){const u=mesh.uvs[vertex*2]-bounds.minU,v=mesh.uvs[vertex*2+1]-bounds.minV;if(place.rotated){uvs[vertex*2]=place.x+gap+v*low;uvs[vertex*2+1]=place.y+gap+(bounds.width-u)*low}else{uvs[vertex*2]=place.x+gap+u*low;uvs[vertex*2+1]=place.y+gap+v*low}}}
 return {uvs,islandCount:detected.islandCount,scale:low,padding:gap,rotatedCount:best.filter(p=>p.rotated).length,placements:best.map(p=>({id:p.id,x:p.x,y:p.y,width:p.width,height:p.height,rotated:p.rotated,triangles:items.find(i=>i.id===p.id).island.triangles.length}))};
}
