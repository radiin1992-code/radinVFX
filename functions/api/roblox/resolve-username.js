export async function onRequest({request}) {
  if (request.method !== 'POST') return Response.json({error:'Method not allowed'}, {status:405});
  let body;
  try { body = await request.json(); } catch { return Response.json({error:'Invalid JSON body'}, {status:400}); }
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return Response.json({error:'Enter a valid Roblox username (3–20 letters, numbers or underscores).'}, {status:400});
  try {
    const upstream = await fetch('https://users.roblox.com/v1/usernames/users', {
      method:'POST',
      headers:{'content-type':'application/json',accept:'application/json'},
      body:JSON.stringify({usernames:[username],excludeBannedUsers:false})
    });
    const data = await upstream.json().catch(()=>({}));
    if (!upstream.ok) return Response.json({error:'Roblox username lookup failed (HTTP '+upstream.status+').'}, {status:upstream.status,headers:{'cache-control':'no-store'}});
    const user = Array.isArray(data.data) ? data.data[0] : null;
    if (!user?.id || !user?.name) return Response.json({error:'Roblox username was not found.'},{status:404,headers:{'cache-control':'no-store'}});
    return Response.json({user:{id:String(user.id),name:user.name,displayName:user.displayName||user.name}},{headers:{'cache-control':'public, max-age=300'}});
  } catch {
    return Response.json({error:'Could not reach Roblox username service. Try again.'},{status:502,headers:{'cache-control':'no-store'}});
  }
}
