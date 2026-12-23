export async function onRequest({request}) {
  if (request.method !== 'POST') return Response.json({error:'Method not allowed'}, {status:405});
  let body={}; try { body=await request.json(); } catch { return Response.json({error:'Invalid JSON'}, {status:400}); }
  const {code,code_verifier,client_id,redirect_uri}=body;
  if(typeof code!=='string'||code.length>4096||typeof code_verifier!=='string'||code_verifier.length<43||code_verifier.length>128||typeof client_id!=='string'||client_id.length<5||client_id.length>128||typeof redirect_uri!=='string') return Response.json({error:'Invalid OAuth parameters'}, {status:400});
  const appOrigin=new URL(request.url).origin;
  let redirect; try { redirect=new URL(redirect_uri); } catch { return Response.json({error:'Invalid redirect URI'}, {status:400}); }
  if(redirect.origin!==appOrigin||redirect.pathname!=='/'||redirect.search||redirect.hash) return Response.json({error:'Redirect URI must be this radinVFX origin root'}, {status:400});
  const form=new URLSearchParams({grant_type:'authorization_code',code,code_verifier,client_id,redirect_uri});
  const upstream=await fetch('https://apis.roblox.com/oauth/v1/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:form.toString()});
  const raw=await upstream.text();
  let data; try { data=JSON.parse(raw); } catch { data={error:'Roblox returned an unreadable response'}; }
  return Response.json(data,{status:upstream.status,headers:{'cache-control':'no-store'}});
}