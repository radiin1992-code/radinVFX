
(()=> {
  const $ = s => document.querySelector(s);
  const lobby = $('#lobby');
  const modal = $('#modal');
  const setStatus = (msg) => { const el=$('#mcpStatus'); if(el) el.textContent=msg; };
  const showModal = () => { if(modal) modal.classList.add('open'); };
  const hideLobby = () => { if(lobby) lobby.classList.add('hidden'); window.radinCloseMobilePanels?.(); document.body.classList.remove('mobile-panel-open','mobile-dock-open'); };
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
      if(typeof window.radinOpenMcp==='function') window.radinOpenMcp();
      else openMcp();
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
      status.textContent='3D ENGINE ERROR · '+message+' · OPEN ERROR DETAILS';
      status.title='Tap to show technical details';
      status.onclick=()=>showEditorErrorDetails();
    }
    const lead=$('.lobby-lead');
    if(lead)lead.textContent='Editor startup warning: '+message+'. Open Error Details to view the technical report.';
    showEditorErrorDetails();
    console.error('radinVFX editor startup failed',error);
  }
  function showEditorErrorDetails(){
    const existing=document.getElementById('radinErrorDetails');
    if(existing){existing.hidden=false;return;}
    const panel=document.createElement('section');
    panel.id='radinErrorDetails';
    panel.style.cssText='position:fixed;z-index:2147483000;inset:12px;background:#111923;color:#f5f7fb;border:2px solid #ff5364;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 12px 50px #000b;font:14px system-ui;max-height:calc(100dvh - 24px);';
    const heading=document.createElement('div');
    heading.textContent='radinVFX · ENGINE ERROR DETAILS';
    heading.style.cssText='font-weight:800;color:#ff7180;';
    const summary=document.createElement('div');
    summary.textContent=String(window.radinEditorBootError||'Unknown startup error');
    summary.style.cssText='overflow-wrap:anywhere;font-weight:700;';
    const area=document.createElement('textarea');
    area.id='radinErrorDetailsText';
    area.readOnly=true;
    area.value=String(window.radinEditorBootStack||window.radinEditorBootError||'No stack trace was captured.');
    area.setAttribute('aria-label','Technical error details');
    area.style.cssText='display:block;box-sizing:border-box;width:100%;min-height:180px;flex:1;resize:vertical;background:#080d14;color:#e5edf8;border:1px solid #536274;border-radius:8px;padding:10px;font:12px/1.45 monospace;white-space:pre;overflow:auto;user-select:text;-webkit-user-select:text;';
    const hint=document.createElement('div');
    hint.textContent='متن داخل کادر را لمس طولانی کن و Select all / Copy را بزن.';
    hint.style.cssText='color:#c4cfdd;font-size:12px;';
    const buttons=document.createElement('div');
    buttons.style.cssText='display:flex;gap:8px;flex-wrap:wrap;';
    const select=document.createElement('button');
    select.type='button';select.textContent='انتخاب همه متن';
    select.style.cssText='padding:10px 14px;border:0;border-radius:8px;background:#ff5364;color:#fff;font-weight:800;';
    select.onclick=()=>{area.focus();area.select();area.setSelectionRange(0,area.value.length);};
    const close=document.createElement('button');
    close.type='button';close.textContent='بستن';
    close.style.cssText='padding:10px 14px;border:1px solid #65758a;border-radius:8px;background:#253244;color:#fff;font-weight:700;';
    close.onclick=()=>{panel.hidden=true;};
    buttons.append(select,close);
    panel.append(heading,summary,area,hint,buttons);
    document.body.appendChild(panel);
    area.focus();
    area.select();
  }
  window.addEventListener('error',event=>reportEditorBootError(event.error||event.message,event.filename?event.filename+':'+event.lineno+':'+event.colno:''));
  window.addEventListener('unhandledrejection',event=>reportEditorBootError(event.reason||'Unhandled promise rejection'));
})();
