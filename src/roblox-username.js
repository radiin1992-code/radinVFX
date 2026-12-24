
(()=>{
 const $=q=>document.querySelector(q),modal=$('#robloxAuthModal'),status=$('#robloxStatus');
 const gate=$('#robloxStartGate'),gateStatus=$('#robloxGateStatus'),gateProfile=$('#robloxGateProfile'),gateAvatar=$('#robloxGateAvatar'),gateName=$('#robloxGateName'),gateSearch=$('#robloxGateSignIn'),gateEnter=$('#robloxGateEnter'),gateInput=$('#robloxGateUsername');
 const show=()=>modal.classList.add('open'),hide=()=>modal.classList.remove('open');
 const setStatus=(message,type='')=>{status.textContent=message;status.className='status '+type};
 const gateMessage=message=>{gateStatus.textContent=message};
 function setAccountButton(user){const button=$('#robloxAccountBtn');button.textContent=user?'@'+user.name:'Set Avatar';$('#robloxSignIn').textContent=user?'CHANGE AVATAR':'SET AVATAR'}
 async function resolveUsername(value){
  const username=String(value||'').trim();
  if(!/^[A-Za-z0-9_]{3,20}$/.test(username))throw new Error('Enter a valid Roblox username (3–20 letters, numbers or underscores).');
  let response;
  try{
   response=await fetch('https://radinvfx-mcp-gateway.radiin1992.workers.dev/api/roblox/resolve-username',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username}),cache:'no-store'});
  }catch{
   throw new Error('Cannot reach the radinVFX Cloudflare service. Check your internet connection and try again.');
  }
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.user?.id)throw new Error(data.error||'Roblox username was not found.');
  return {sub:String(data.user.id),name:data.user.name,preferred_username:data.user.name,displayName:data.user.displayName||data.user.name};
 }
 async function unlockGate(user){
  window.radinRobloxUser=user;
  try{localStorage.setItem('radinvfx-roblox-avatar-user',JSON.stringify(user))}catch{}
  gateName.textContent='@'+user.name;gateProfile.hidden=false;gateSearch.hidden=true;gateInput.hidden=true;gateEnter.hidden=false;
  gateMessage('Avatar found. Press Enter to open radinVFX.');
  try{
   const response=await fetch('https://radinvfx-mcp-gateway.radiin1992.workers.dev/api/roblox/avatar-thumbnail?userId='+encodeURIComponent(user.sub),{cache:'no-store'});
   if(response.ok){const data=await response.json(),url=data.data?.[0]?.imageUrl;if(url)gateAvatar.src=url}
  }catch(error){console.warn('[radinVFX] Avatar thumbnail unavailable; profile selection is still valid.',error)}
  setAccountButton(user);
  window.dispatchEvent(new CustomEvent('radin:roblox-user',{detail:user}));
 }
 async function choose(value,source='modal'){
  const button=source==='gate'?gateSearch:$('#robloxStart');
  const input=source==='gate'?gateInput:$('#robloxUsername');
  const message=source==='gate'?gateMessage:setStatus;
  button.disabled=true;message('Looking up public Roblox profile…');
  try{const user=await resolveUsername(value);await unlockGate(user);if(source!=='gate')hide();if(input)input.value=user.name}
  catch(error){message(error.message,'bad')}
  finally{button.disabled=false}
 }
 function showGate(){gate.classList.remove('hidden');if(window.radinRobloxUser){gateProfile.hidden=false;gateName.textContent='@'+window.radinRobloxUser.name;gateSearch.hidden=true;gateInput.hidden=true;gateEnter.hidden=false;gateMessage('Avatar selected. Press Enter to continue.')}else{gateProfile.hidden=true;gateSearch.hidden=false;gateInput.hidden=false;gateEnter.hidden=true;gateMessage('Enter a Roblox username. No login required.')}}
 gateSearch.addEventListener('click',()=>choose(gateInput.value,'gate'));
 gateInput.addEventListener('keydown',e=>{if(e.key==='Enter')choose(gateInput.value,'gate')});
 gateEnter.addEventListener('click',()=>{if(!window.radinRobloxUser?.sub){showGate();return}gate.classList.add('hidden')});
 $('#robloxSignIn').addEventListener('click',()=>{if(window.radinRobloxUser)$('#robloxUsername').value=window.radinRobloxUser.name;show()});
 $('#robloxAccountBtn').addEventListener('click',()=>{if(window.radinRobloxUser)$('#robloxUsername').value=window.radinRobloxUser.name;show()});
 $('#robloxStart').addEventListener('click',()=>choose($('#robloxUsername').value,'modal'));
 $('#robloxUsername').addEventListener('keydown',e=>{if(e.key==='Enter')choose($('#robloxUsername').value,'modal')});
 $('#robloxSignOut').addEventListener('click',()=>{window.radinRobloxUser=null;try{localStorage.removeItem('radinvfx-roblox-avatar-user')}catch{}setAccountButton(null);setStatus('Avatar selection cleared. No Roblox account was signed out.');showGate();});
 $('#robloxClose').addEventListener('click',hide);
 modal.addEventListener('click',e=>{if(e.target===modal)hide()});
 try{const saved=JSON.parse(localStorage.getItem('radinvfx-roblox-avatar-user')||'null');if(saved?.sub&&saved?.name){window.radinRobloxUser=saved;$('#robloxUsername').value=saved.name;setAccountButton(saved)}}catch{}
 showGate();
 if(window.radinRobloxUser)unlockGate(window.radinRobloxUser);
})();
