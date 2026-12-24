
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
      try { localStorage.removeItem('radinvfx-project'); } catch {}
      hideLobby();
      const create=$('#new');
      if(create) create.click();
      else location.reload();
    } else if(button.id==='lobbyMcp') {
      openMcp();
    }
  }, true);
  async function radinCopyText(value) {
    if(!value) return false;
    try { if(navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(value); return true; } } catch {}
    let area;
    try { area=document.createElement('textarea'); area.value=value; area.setAttribute('readonly',''); area.style.position='fixed'; area.style.top='0'; area.style.left='-9999px'; document.body.appendChild(area); area.focus(); area.select(); area.setSelectionRange(0,area.value.length); return !!document.execCommand('copy'); }
    catch { return false; }
    finally { if(area) area.remove(); }
  }
  document.addEventListener('click', async event => {
    const button=event.target.closest('#copyFullUrl,#copyEndpoint');
    if(!button) return;
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    const token=$('#tokenField')?.value?.trim();
    if(!token) { setStatus('There is no token to copy yet. Tap New link first.'); return; }
    const full=new URL('https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp');
    full.searchParams.set('access_token',token);
    const fullUrl=full.toString();
    const preview=$('#mcpUrlField'); if(preview) preview.value=fullUrl;
    if(await radinCopyText(fullUrl)) setStatus('Full MCP URL + access token copied. Keep this link private.');
    else { if(preview){preview.focus();preview.select();preview.setSelectionRange(0,preview.value.length);} setStatus('Automatic copy is blocked by this browser. The full URL is selected above; use Copy from the phone selection menu.'); }
  }, true);
  window.addEventListener('error', event => {
    window.radinEditorBootError=event.message||'Editor startup error';
    const lead=$('.lobby-lead');
    if(lead) lead.textContent='Editor startup warning: '+window.radinEditorBootError+'. You can still open the workspace and use MCP setup.';
  });
  window.addEventListener('unhandledrejection', event => {
    window.radinEditorBootError=event.reason?.message||String(event.reason||'Editor startup error');
    const lead=$('.lobby-lead');
    if(lead) lead.textContent='Editor startup warning: '+window.radinEditorBootError+'. You can still open the workspace and use MCP setup.';
  });
})();
