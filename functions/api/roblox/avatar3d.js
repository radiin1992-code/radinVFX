export async function onRequest({request}) {
  if (request.method !== 'GET') return Response.json({error:'Method not allowed'}, {status:405});
  const authorization=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._~-]{20,}$/.test(authorization)) return Response.json({error:'Missing access token'}, {status:401});
  const id=new URL(request.url).searchParams.get('userId')||'';
  if(!/^\\d{1,20}$/.test(id)) return Response.json({error:'Invalid userId'}, {status:400});
  const upstream=await fetch('https://thumbnails.roblox.com/v1/users/avatar-3d?userId='+encodeURIComponent(id),{headers:{authorization,accept:'application/json'}});
  const raw=await upstream.text(); let data; try { data=JSON.parse(raw); } catch { data={error:'Roblox returned an unreadable avatar response'}; }
  return Response.json(data,{status:upstream.status,headers:{'cache-control':'no-store'}});
}