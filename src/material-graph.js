const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finite=(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;
const color=(value,fallback='#808080')=>/^#[0-9a-f]{6}$/i.test(String(value))?String(value):fallback;
const scalar=value=>typeof value==='number'?value:finite(value?.value,0);
const NODE_TYPES=['RGB','Value','Multiply','Mix','Principled','Output','CheckerTexture','NoiseTexture','WaveTexture','VoronoiTexture'];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=values=>'#'+values.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
const hash=(x,y,seed)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed|0,1442695041);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};
const smooth=(a,b,t)=>{const x=clamp((t-a)/(b-a),0,1);return x*x*(3-2*x)};
function textureData(node){
 const width=128,height=128,scale=clamp(finite(node.inputs?.scale,5),.1,64),seed=finite(node.inputs?.seed,1),c1=rgb(color(node.inputs?.color1,'#202030')),c2=rgb(color(node.inputs?.color2,'#eeeeff')),data=new Uint8Array(width*height*4),kind=node.type;
 const valueNoise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(0,1,x-ix),fy=smooth(0,1,y-iy),a=hash(ix,iy,seed),b=hash(ix+1,iy,seed),c=hash(ix,iy+1,seed),d=hash(ix+1,iy+1,seed);return (a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy};
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x/width*scale,v=y/height*scale;let amount=0;
  if(kind==='CheckerTexture')amount=(Math.floor(u)+Math.floor(v))%2;
  else if(kind==='NoiseTexture'){let amp=.5,freq=1,total=0,norm=0;for(let octave=0;octave<4;octave++){total+=valueNoise(u*freq,v*freq)*amp;norm+=amp;amp*=.5;freq*=2}amount=total/norm}
  else if(kind==='WaveTexture')amount=.5+.5*Math.sin((u+v)*Math.PI*2+Math.sin(v*2.7)*.8);
  else {const gx=Math.floor(u),gy=Math.floor(v);let nearest=Infinity;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const cx=gx+ox+hash(gx+ox,gy+oy,seed),cy=gy+oy+hash(gx+ox+91,gy+oy+37,seed),dx=u-cx,dy=v-cy;nearest=Math.min(nearest,Math.hypot(dx,dy))}amount=clamp(nearest*1.6,0,1)}
  const i=(y*width+x)*4;for(let channel=0;channel<3;channel++)data[i+channel]=Math.round(c1[channel]+(c2[channel]-c1[channel])*clamp(amount,0,1));data[i+3]=255;
 }
 return {kind:'proceduralTexture',width,height,data,color1:color(node.inputs?.color1,'#202030')};
}
export function createDefaultMaterialGraph(){
 return {version:2,nodes:[
  {id:'base',type:'RGB',name:'Base Color',value:'#9b83e8',inputs:{}},
  {id:'rough',type:'Value',name:'Roughness',value:.48,inputs:{}},
  {id:'metal',type:'Value',name:'Metalness',value:.1,inputs:{}},
  {id:'shader',type:'Principled',name:'Principled BSDF',inputs:{baseColor:{node:'base'},roughness:{node:'rough'},metalness:{node:'metal'},emissive:'#000000',emissiveIntensity:0,clearcoat:0,transmission:0}},
  {id:'output',type:'Output',name:'Material Output',inputs:{surface:{node:'shader'}}}
 ],output:'output'};
}
export function evaluateMaterialGraph(graph){
 if(!graph||!Array.isArray(graph.nodes)||graph.nodes.length>256)throw new Error('Material graph must contain 1–256 nodes');
 const byId=new Map();for(const node of graph.nodes){if(!node||typeof node.id!=='string'||!node.id||byId.has(node.id))throw new Error('Material graph has a missing or duplicate node id');if(!NODE_TYPES.includes(node.type))throw new Error('Unsupported material node type: '+node.type);byId.set(node.id,node)}
 const cache=new Map(),visiting=new Set();
 const resolve=id=>{if(cache.has(id))return cache.get(id);const node=byId.get(id);if(!node)throw new Error('Material graph link points to missing node: '+id);if(visiting.has(id))throw new Error('Material graph contains a cycle');visiting.add(id);const get=(key,fallback)=>{const raw=node.inputs?.[key];if(raw&&typeof raw==='object'&&raw.node)return resolve(raw.node);return raw===undefined?fallback:raw};let result;
  if(node.type==='RGB')result=color(node.value);
  else if(node.type==='Value')result=finite(node.value,0);
  else if(['CheckerTexture','NoiseTexture','WaveTexture','VoronoiTexture'].includes(node.type))result=textureData(node);
  else if(node.type==='Multiply'){const a=get('a',0),b=get('b',1);result=typeof a==='string'?a:scalar(a)*scalar(b)}
  else if(node.type==='Mix'){const a=get('a',0),b=get('b',1),t=clamp(finite(get('factor',.5),.5),0,1);if(typeof a==='string'&&typeof b==='string'&&/^#[0-9a-f]{6}$/i.test(a)&&/^#[0-9a-f]{6}$/i.test(b)){const aa=rgb(a),bb=rgb(b);result=hex(aa.map((v,i)=>v+(bb[i]-v)*t))}else result=scalar(a)+(scalar(b)-scalar(a))*t}
  else if(node.type==='Principled'){const base=get('baseColor','#808080'),isTexture=base?.kind==='proceduralTexture';result={baseColor:isTexture?base.color1:color(base),...(isTexture?{baseColorTexture:base}:{}),roughness:clamp(finite(get('roughness',.5),.5),0,1),metalness:clamp(finite(get('metalness',0),0),0,1),emissiveColor:color(get('emissive','#000000'),'#000000'),emissiveIntensity:clamp(finite(get('emissiveIntensity',0),0),0,5),clearcoat:clamp(finite(get('clearcoat',0),0),0,1),transmission:clamp(finite(get('transmission',0),0),0,1)}}
  else result=get('surface',null);
  visiting.delete(id);cache.set(id,result);return result};
 const output=byId.get(graph.output||'output');if(!output||output.type!=='Output')throw new Error('Material graph needs a valid Output node');const surface=resolve(output.id);if(!surface||typeof surface!=='object')throw new Error('Material Output must be connected to a Principled node');return surface;
}
