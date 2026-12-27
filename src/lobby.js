
(()=> {
  const $ = s => document.querySelector(s);
  const lobby = $('#lobby');
  const modal = $('#modal');
  const setStatus = (msg) => { const el=$('#mcpStatus'); if(el) el.textContent=msg; };
  const showModal = () => { if(modal) modal.classList.add('open'); };
  const hideLobby = () => { if(lobby) lobby.classList.add('hidden'); };
  const setMcpVisual = (active) => {
    const card=document.querySelector('.mcp-card'), label=card?.querySelector('.card-live');
    if(card) card.classList.toggle('mcp-active',!!active);
    if(label){label.textContent=active?'● ACTIVE':'● INACTIVE';label.classList.toggle('is-active',!!active)}
    const glyph=document.querySelector('.mcp-glyph'); if(glyph) glyph.classList.toggle('is-active',!!active);
  };
  window.radinSetMcpVisual=setMcpVisual;
  (()=>{let saved='';try{saved=localStorage.getItem('radinvfx-mcp-token')||''}catch{}setMcpVisual(!!saved)})();
  const openMcp = async () => {
    showModal();
    const info=$('#mcpInfo'), field=$('#tokenField'), urlField=$('#mcpUrlField');
    const base='https://radinvfx-mcp-gateway.radiin1992.workers.dev';
    let token=''; try { token=localStorage.getItem('radinvfx-mcp-token')||''; } catch {}
    if(field) field.value=token;
    if(token) {
      window.radinMcpEndpoint=base+'/mcp';
      if(urlField) urlField.value=base+'/mcp';
      if(info) info.textContent='Saved project token loaded. No network request was made.';
      setStatus('Existing token loaded. Closing and reopening this panel will not create or rotate a key.');
      setMcpVisual(true);
    } else {
      if(urlField) urlField.value=base+'/mcp';
      if(info) info.textContent='No saved MCP token on this device.';
      setStatus('No key was generated. Tap New link only when you want to create one.');
      setMcpVisual(false);
    }
  };
  document.addEventListener('click', event => {
    const button=event.target.closest('#lobbyEnter,#lobbyResume,#lobbyNew,#lobbyMcp');
    if(!button) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if(button.id==='lobbyEnter'||button.id==='lobbyResume') {
      hideLobby();
      if(window.radinEditorBootError) {
        const status=$('#autosaveStatus');
        if(status) status.textContent='Editor startup warning: '+window.radinEditorBootError;
      }
    } else if(button.id==='lobbyNew') {
      window.radinNewProjectCancelled=false;
      const create=$('#new');
      if(create) {
        create.click();
        if(!window.radinNewProjectCancelled) hideLobby();
      } else {
        location.reload();
      }
    } else if(button.id==='lobbyMcp') {
      openMcp();
    }
  }, true);
  setTimeout(()=>{const view=document.querySelector('.view'),status=document.querySelector('#viewportBootStatus');if(view&&!view.dataset.engineReady){view.classList.add('viewport-boot-failed');if(status&&status.textContent==='3D ENGINE STARTING')status.textContent='3D ENGINE DID NOT START · check module/network error'}} ,12000);
  // MCP copy buttons are owned by src/app.js. A second capture-phase handler
  // here used to swallow those handlers and copy an invalid token-in-URL link.
  function reportEditorBootError(error,details='') {
    const message=error?.message||String(error||'Editor startup error');
    const stack=String(error?.stack||details||message);
    window.radinEditorBootError=message;
    window.radinEditorBootStack=stack;
    const view=document.querySelector('.view'),status=document.querySelector('#viewportBootStatus');
    if(view)view.classList.add('viewport-boot-failed');
    if(status){
      status.textContent='3D ENGINE ERROR · '+message+' · TAP TO COPY DETAILS';
      status.title=stack;
      status.dataset.errorStack=stack;
      status.style.whiteSpace='pre-wrap';
      status.style.overflowWrap='anywhere';
      status.onclick=()=>{
        const detail=status.dataset.errorStack||status.title||window.radinEditorBootStack||'';
        if(navigator.clipboard?.writeText)navigator.clipboard.writeText(detail).then(()=>{
          status.textContent='ERROR DETAILS COPIED · '+message;
        }).catch(()=>{status.textContent='COPY FAILED · '+message+' · PRESS AND HOLD TO SELECT'});
      };
    }
    const lead=$('.lobby-lead');
    if(lead)lead.textContent='Editor startup warning: '+message+'. Tap the red viewport error to copy the full technical details.';
    console.error('radinVFX editor startup failed',error);
  }
  window.addEventListener('error',event=>reportEditorBootError(event.error||event.message,event.filename?event.filename+':'+event.lineno+':'+event.colno:''));
  window.addEventListener('unhandledrejection',event=>reportEditorBootError(event.reason||'Unhandled promise rejection'));
})();
