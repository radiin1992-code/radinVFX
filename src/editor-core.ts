export type EffectNode={id:string;type:string;enabled?:boolean;[key:string]:unknown};
export type EffectLink={from:string;to:string};
export type GraphIssue={code:string;message:string};
export const SUPPORTED_NODE_TYPES=["Force","Gravity","Spring","PlaneCollision","SineForce","VelocityOverLife","RotationOverLife","Turbulence","VelocityScale","Drag","Attractor","Repulsor","RadialForce","Vortex","Tornado","Dampen","SpeedLimit","Noise","CurlNoise","Wind","Orbit","Collision","ColorOverLife","SizeOverLife","AlphaOverLife"] as const;
export function validateGraph(nodes:unknown,links:unknown):GraphIssue[]{
 const issues:GraphIssue[]=[];
 if(!Array.isArray(nodes))return[{code:"nodes",message:"Graph nodes must be an array."}];
 if(!Array.isArray(links))return[{code:"links",message:"Graph links must be an array."}];
 if(nodes.length>128)issues.push({code:"node-limit",message:"Graph cannot exceed 128 nodes."});
 if(links.length>512)issues.push({code:"link-limit",message:"Graph cannot exceed 512 links."});
 const ids=new Set<string>();
 for(const [i,raw] of nodes.entries()){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)){issues.push({code:"node-shape",message:`Node ${i+1} must be an object.`});continue}
  const n=raw as Partial<EffectNode>;
  if(typeof n.id!=="string"||!n.id.trim())issues.push({code:"node-id",message:`Node ${i+1} needs an ID.`});
  else if(ids.has(n.id))issues.push({code:"duplicate-id",message:`Duplicate node ID: ${n.id}.`});else ids.add(n.id);
  if(!SUPPORTED_NODE_TYPES.includes(n.type as typeof SUPPORTED_NODE_TYPES[number]))issues.push({code:"node-type",message:`Unsupported node type: ${String(n.type)}.`});
 }
 const adj=new Map<string,string[]>(),degree=new Map<string,number>();for(const id of ids){adj.set(id,[]);degree.set(id,0)}
 for(const [i,raw] of links.entries()){
  if(!raw||typeof raw!=="object"){issues.push({code:"link-shape",message:`Link ${i+1} must be an object.`});continue}
  const l=raw as Partial<EffectLink>;
  if(typeof l.from!=="string"||typeof l.to!=="string"||!ids.has(l.from)||!ids.has(l.to)){issues.push({code:"dangling-link",message:`Link ${i+1} references a missing node.`});continue}
  adj.get(l.from)!.push(l.to);degree.set(l.to,degree.get(l.to)!+1);
 }
 const q=[...degree].filter(([,d])=>d===0).map(([id])=>id);let visited=0;
 while(q.length){const id=q.shift()!;visited++;for(const next of adj.get(id)!){const d=degree.get(next)!-1;degree.set(next,d);if(d===0)q.push(next)}}
 if(visited!==ids.size)issues.push({code:"cycle",message:"Effect graph contains a cycle."});
 return issues;
}
export function orderedGraph<T extends EffectNode>(nodes:T[],links:EffectLink[]=[]):T[]{
 if(!Array.isArray(nodes)||!Array.isArray(links)||!links.length)return nodes;
 const byId=new Map(nodes.map(n=>[n.id,n])),degree=new Map(nodes.map(n=>[n.id,0])),adj=new Map(nodes.map(n=>[n.id,[] as string[]]));
 for(const l of links)if(byId.has(l.from)&&byId.has(l.to)){adj.get(l.from)!.push(l.to);degree.set(l.to,degree.get(l.to)!+1)}
 const q=nodes.filter(n=>degree.get(n.id)===0).map(n=>n.id),out:T[]=[];
 while(q.length){const id=q.shift()!;out.push(byId.get(id)!);for(const next of adj.get(id)!){const d=degree.get(next)!-1;degree.set(next,d);if(d===0)q.push(next)}}
 return out.length===nodes.length?out:nodes;
}
export function clampFinite(v:unknown,fallback:number,min:number,max:number):number{const n=Number(v);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback}
