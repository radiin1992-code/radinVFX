const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finite=(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;
const color=(value,fallback='#808080')=>/^#[0-9a-f]{6}$/i.test(String(value))?String(value):fallback;
const scalar=(value)=>typeof value==='number'?value:finite(value?.value,0);
const inputValue=(node,key,resolve)=>{const input=node.inputs?.[key];if(input&&typeof input==='object'&&input.node)return resolve(input.node);return input};
export function createDefaultMaterialGraph(){
 return {version:1,nodes:[
  {id:'base',type:'RGB',name:'Base Color',value:'#9b83e8',inputs:{}},
  {id:'rough',type:'Value',name:'Roughness',value:.48,inputs:{}},
  {id:'metal',type:'Value',name:'Metalness',value:.1,inputs:{}},
  {id:'shader',type:'Principled',name:'Principled BSDF',inputs:{baseColor:{node:'base'},roughness:{node:'rough'},metalness:{node:'metal'},emissive:'#000000',emissiveIntensity:0,clearcoat:0,transmission:0}},
  {id:'output',type:'Output',name:'Material Output',inputs:{surface:{node:'shader'}}}
 ],output:'output'};
}
export function evaluateMaterialGraph(graph){
 if(!graph||!Array.isArray(graph.nodes)||graph.nodes.length>256)throw new Error('Material graph must contain 1–256 nodes');
 const byId=new Map();for(const node of graph.nodes){if(!node||typeof node.id!=='string'||!node.id||byId.has(node.id))throw new Error('Material graph has a missing or duplicate node id');if(!['RGB','Value','Multiply','Mix','Principled','Output'].includes(node.type))throw new Error('Unsupported material node type: '+node.type);byId.set(node.id,node)}
 const cache=new Map(),visiting=new Set();
 const resolve=id=>{if(cache.has(id))return cache.get(id);const node=byId.get(id);if(!node)throw new Error('Material graph link points to missing node: '+id);if(visiting.has(id))throw new Error('Material graph contains a cycle');visiting.add(id);const get=(key,fallback)=>{const raw=node.inputs?.[key];if(raw&&typeof raw==='object'&&raw.node)return resolve(raw.node);return raw===undefined?fallback:raw};let result;
  if(node.type==='RGB')result=color(node.value);
  else if(node.type==='Value')result=finite(node.value,0);
  else if(node.type==='Multiply'){const a=get('a',0),b=get('b',1);result=typeof a==='string'?a:scalar(a)*scalar(b)}
  else if(node.type==='Mix'){const a=get('a',0),b=get('b',1),t=clamp(finite(get('factor',.5),.5),0,1);if(typeof a==='string'&&typeof b==='string'&&/^#[0-9a-f]{6}$/i.test(a)&&/^#[0-9a-f]{6}$/i.test(b)){const aa=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)),bb=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));result='#'+aa.map((v,i)=>Math.round(v+(bb[i]-v)*t).toString(16).padStart(2,'0')).join('')}else result=scalar(a)+(scalar(b)-scalar(a))*t}
  else if(node.type==='Principled'){result={baseColor:color(get('baseColor','#808080')),roughness:clamp(finite(get('roughness',.5),.5),0,1),metalness:clamp(finite(get('metalness',0),0),0,1),emissiveColor:color(get('emissive','#000000'),'#000000'),emissiveIntensity:clamp(finite(get('emissiveIntensity',0),0),0,5),clearcoat:clamp(finite(get('clearcoat',0),0),0,1),transmission:clamp(finite(get('transmission',0),0),0,1)}}
  else result=get('surface',null);
  visiting.delete(id);cache.set(id,result);return result};
 const output=byId.get(graph.output||'output');if(!output||output.type!=='Output')throw new Error('Material graph needs a valid Output node');const surface=resolve(output.id);if(!surface||typeof surface!=='object')throw new Error('Material Output must be connected to a Principled node');return surface;
}
