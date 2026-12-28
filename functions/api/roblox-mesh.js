const MAX_BYTES=128*1024*1024;
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store","Vary":"Origin"};
const reply=(body,status=200,headers={})=>new Response(body,{status,headers:{...cors,...headers}});
async function readBounded(response){
 const declared=Number(response.headers.get('content-length')||0);if(declared>MAX_BYTES)throw Object.assign(new Error('Roblox mesh asset exceeds the 128 MB limit'),{status:413});
 if(!response.body){const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>MAX_BYTES)throw Object.assign(new Error('Roblox mesh asset exceeds the 128 MB limit'),{status:413});return bytes}
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw Object.assign(new Error('Roblox mesh asset exceeds the 128 MB limit'),{status:413})}chunks.push(value)}}finally{reader.releaseLock?.()}
 const out=new Uint8Array(total);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength}return out;
}
export async function onRequest({request}){
 if(request.method==='OPTIONS')return reply(null,204,{'Access-Control-Max-Age':'86400'});
 if(request.method!=='GET')return reply(JSON.stringify({error:'Method not allowed'}),405,{'Content-Type':'application/json'});
 const id=new URL(request.url).searchParams.get('id')||'';
 if(!/^\d{1,20}$/.test(id)||/^0+$/.test(id))return reply(JSON.stringify({error:'A numeric Roblox asset ID is required'}),400,{'Content-Type':'application/json'});
 try{
  const upstream=await fetch('https://assetdelivery.roblox.com/v1/asset/?id='+encodeURIComponent(id),{method:'GET',redirect:'follow',headers:{Accept:'application/octet-stream'},signal:AbortSignal.timeout(15000)});
  if(!upstream.ok)return reply(JSON.stringify({error:'Roblox Asset Delivery returned HTTP '+upstream.status}),upstream.status===404?404:502,{'Content-Type':'application/json'});
  const type=upstream.headers.get('content-type')||'';
  if(type.includes('application/json'))return reply(JSON.stringify({error:'Roblox did not return a mesh file for this asset ID'}),422,{'Content-Type':'application/json'});
  const bytes=await readBounded(upstream);
  const signature=new TextDecoder().decode(bytes.subarray(0,8));
  if(bytes.length<13||signature!=='version ')return reply(JSON.stringify({error:'Roblox asset response is not a supported FileMesh container'}),422,{'Content-Type':'application/json'});
  return reply(bytes,200,{'Content-Type':'application/octet-stream','Content-Length':String(bytes.length),'Cache-Control':'public, max-age=3600, s-maxage=86400','X-Roblox-Asset-Id':id});
 }catch(error){return reply(JSON.stringify({error:error?.message||'Roblox mesh fetch failed'}),error?.status||502,{'Content-Type':'application/json'})}
}
