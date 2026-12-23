function cdnUrl(hash) {
  if (typeof hash !== 'string' || hash.length < 32 || hash.length > 128 || !/^[A-Za-z0-9._-]+$/.test(hash)) throw new Error('Invalid Roblox asset hash');
  let shard = 31;
  for (let i = 0; i < Math.min(38, hash.length); i++) shard ^= hash.charCodeAt(i);
  return 'https://t' + (shard % 8) + '.rbxcdn.com/' + encodeURIComponent(hash);
}
async function readText(url, headers = {}) {
  const response = await fetch(url, {headers});
  if (!response.ok) throw new Error('Roblox asset request failed: HTTP ' + response.status);
  const text = await response.text();
  if (text.length > 12_000_000) throw new Error('Roblox avatar asset is too large');
  return text;
}
export async function onRequest({request}) {
  if (request.method !== 'GET') return Response.json({error:'Method not allowed'}, {status:405});
  const authorization=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._~-]{20,}$/.test(authorization)) return Response.json({error:'Missing access token'}, {status:401});
  const id=new URL(request.url).searchParams.get('userId')||'';
  if(!/^\\d{1,20}$/.test(id)) return Response.json({error:'Invalid userId'}, {status:400});
  try {
    const avatarResponse=await fetch('https://thumbnails.roblox.com/v1/users/avatar-3d?userId='+encodeURIComponent(id),{headers:{authorization,accept:'application/json'}});
    const avatarText=await avatarResponse.text();
    let avatar; try { avatar=JSON.parse(avatarText); } catch { avatar={}; }
    if(!avatarResponse.ok) return Response.json({error:avatar.errors?.[0]?.message||'Roblox avatar API returned HTTP '+avatarResponse.status,upstreamStatus:avatarResponse.status},{status:avatarResponse.status,headers:{'cache-control':'no-store'}});
    if(avatar.state!=='Completed'||!avatar.imageUrl) return Response.json({state:avatar.state||'Pending',error:'Roblox is still generating this avatar preview. Try again shortly.'},{status:202,headers:{'cache-control':'no-store'}});
    const metadataText=await readText(avatar.imageUrl);
    const metadata=JSON.parse(metadataText);
    if(typeof metadata.obj!=='string'||typeof metadata.mtl!=='string') throw new Error('Roblox avatar metadata did not contain OBJ and MTL assets');
    const [obj,mtl]=await Promise.all([readText(cdnUrl(metadata.obj)),readText(cdnUrl(metadata.mtl))]);
    return Response.json({state:'Completed',obj,mtl,camera:metadata.camera||null,aabb:metadata.aabb||null,textureHashes:Array.isArray(metadata.textures)?metadata.textures:[]},{headers:{'cache-control':'private, no-store'}});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:'Unable to load Roblox avatar'},{status:502,headers:{'cache-control':'no-store'}});
  }
}