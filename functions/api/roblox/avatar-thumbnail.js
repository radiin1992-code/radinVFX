export async function onRequest({request}) {
  if (request.method !== 'GET') return Response.json({error:'Method not allowed'}, {status:405});
  const id=new URL(request.url).searchParams.get('userId')||'';
  if(!/^\d{1,20}$/.test(id)) return Response.json({error:'Invalid userId'}, {status:400});
  const url='https://thumbnails.roblox.com/v1/users/avatar?userIds='+encodeURIComponent(id)+'&size=420x420&format=Png&isCircular=false';
  const upstream=await fetch(url,{headers:{accept:'application/json'}});
  const raw=await upstream.text(); let data; try { data=JSON.parse(raw); } catch { data={error:'Roblox returned an unreadable thumbnail response'}; }
  return Response.json(data,{status:upstream.status,headers:{'cache-control':'public, max-age=300'}});
}