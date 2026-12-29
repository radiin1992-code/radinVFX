/* radinVFX Studio Hub: real local preferences + first-run tour */
(()=>{
 'use strict';
 const KEY='radinvfx-studio-preferences-v1',SEEN='radinvfx-intro-seen-v1';
 const $=s=>document.querySelector(s);
 const defaults={accent:'violet',density:'comfortable',renderQuality:.82,audioPreviewGain:1,reducedMotion:false,showIntro:true};
 const palettes={violet:'#9b83ff',cyan:'#46d9d4',amber:'#ffb45f',mint:'#77d9a8',blue:'#6da7ff'};
 const read=()=>{try{const p=JSON.parse(localStorage.getItem(KEY)||'{}');return{...defaults,...p}}catch{return{...defaults}}};
 let prefs=read();
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}};
 const apply=()=>{
  document.documentElement.style.setProperty('--rv-user-accent',palettes[prefs.accent]||palettes.violet);
  document.documentElement.style.setProperty('--accent',palettes[prefs.accent]||palettes.violet);
  document.documentElement.style.setProperty('--rv-cyan',palettes[prefs.accent]||palettes.cyan);
  document.body.dataset.rvDensity=prefs.density==='compact'?'compact':'comfortable';
  document.body.classList.toggle('rv-reduced-motion',!!prefs.reducedMotion);
  window.radinStudioPreferences={...prefs};
  if(typeof window.radinApplyStudioPreferences==='function')window.radinApplyStudioPreferences({...prefs});
  window.dispatchEvent(new CustomEvent('radinvfx:preferences',{detail:{...prefs}}));
 };
 window.radinStudioPreferences={...prefs};
 const modal=(id,title,kicker,subtitle)=>{const el=document.createElement('section');el.id=id;el.className='rv-studio-modal';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby',id+'Title');el.innerHTML='<div class="rv-studio-dialog"><div class="rv-studio-head"><div><div class="rv-studio-kicker">'+kicker+'</div><h2 class="rv-studio-title" id="'+id+'Title">'+title+'</h2><p class="rv-studio-subtitle">'+subtitle+'</p></div><button type="button" class="rv-studio-close" data-close aria-label="Close">×</button></div><div class="rv-studio-body"></div><div class="rv-studio-actions"></div></div>';document.body.append(el);el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-close]'))close(el)});return el};
 const settings=modal('radinStudioSettings','STUDIO SETTINGS','RADINVFX / PREFERENCES','These preferences are saved on this device. They do not change your project files or share your MCP credentials.');
 const intro=modal('radinStudioIntro','WELCOME TO THE WORKSHOP','RADINVFX / QUICK TOUR','A quick map of the real workspaces already available in the editor. Choose a tile to jump directly into that tool.');
 const open=el=>{el.classList.add('open');document.body.classList.add('rv-studio-modal-open');const b=el.querySelector('[data-close]');b?.focus()};
 const close=el=>{el.classList.remove('open');if(!document.querySelector('.rv-studio-modal.open'))document.body.classList.remove('rv-studio-modal-open')};
 const settingBody=settings.querySelector('.rv-studio-body'),settingActions=settings.querySelector('.rv-studio-actions');
 settingBody.innerHTML='<div class="rv-studio-grid">'+
 '<section class="rv-studio-card"><h3>APPEARANCE</h3><p>Choose the studio accent and panel density.</p><div class="rv-studio-swatches" aria-label="Accent color">'+Object.entries(palettes).map(([k,v])=>'<button type="button" class="rv-studio-swatch" data-accent="'+k+'" style="--swatch:'+v+'" aria-label="'+k+' accent"></button>').join('')+'</div><div class="rv-studio-row"><label for="rvDensity">Interface density</label><select id="rvDensity"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></div></section>'+
 '<section class="rv-studio-card"><h3>VIEWPORT PERFORMANCE</h3><p>Lower quality can improve responsiveness on mobile devices. Changes apply to the live viewport.</p><div class="rv-studio-row"><label for="rvQuality">Render quality</label><select id="rvQuality"><option value=".55">Battery saver</option><option value=".82">Balanced</option><option value="1">High detail</option></select></div></section>'+
 '<section class="rv-studio-card"><h3>AUDIO PREVIEW</h3><p>Adjust the loudness of procedural SFX previews. This does not change exported WAV files or attached scene audio.</p><div class="rv-studio-row"><label for="rvAudioGain">Preview volume <output id="rvAudioGainValue">100%</output></label><input id="rvAudioGain" type="range" min="0" max="1.5" step=".01"></div></section>'+
 '<section class="rv-studio-card"><h3>WORKFLOW & ACCESSIBILITY</h3><div class="rv-studio-row"><label><input id="rvReducedMotion" type="checkbox"> Reduce interface motion</label></div><div class="rv-studio-row"><label><input id="rvShowIntro" type="checkbox"> Show quick tour on next workspace entry</label></div><p style="margin-top:9px">Intro, Settings and MCP remain available from the lobby or editor header.</p></section>'+
 '<section class="rv-studio-card"><h3>CONNECTIONS</h3><p>MCP uses your project token and the Cloudflare gateway. Keep the token private; rotating the link invalidates the previous credential.</p><div class="rv-studio-row"><button type="button" class="rv-studio-action" id="rvOpenMcp">OPEN MCP SETTINGS ↗</button><span id="rvGatewayState">Gateway status is shown in the lobby.</span></div></section>'+
 '<section class="rv-studio-card"><h3>PROJECT & EXPORT</h3><p>Project autosave, cloud checkpoints, Roblox export and Storage are separate from these local interface preferences.</p><div class="rv-studio-row"><button type="button" class="rv-studio-action" id="rvOpenStorage">OPEN STORAGE ↗</button><button type="button" class="rv-studio-action" id="rvOpenExport">EXPORT PROJECT ↗</button></div></section></div>'+
 '<p class="rv-studio-note">Render quality and preview volume take effect immediately. Preferences are stored locally in this browser/WebView; clearing app storage resets them.</p>';
 settingActions.innerHTML='<button type="button" id="rvResetSettings">RESET PREFERENCES</button><button type="button" class="primary" data-close>DONE</button>';
 const syncSettings=()=>{settingBody.querySelectorAll('[data-accent]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.accent===prefs.accent)));$('#rvDensity').value=prefs.density;$('#rvQuality').value=String(prefs.renderQuality);$('#rvAudioGain').value=prefs.audioPreviewGain;$('#rvAudioGainValue').textContent=Math.round(prefs.audioPreviewGain*100)+'%';$('#rvReducedMotion').checked=!!prefs.reducedMotion;$('#rvShowIntro').checked=!!prefs.showIntro};
 settingBody.addEventListener('click',e=>{const b=e.target.closest('[data-accent]');if(!b)return;prefs.accent=b.dataset.accent;save();apply();syncSettings()});
 settingBody.addEventListener('change',e=>{const t=e.target;if(t.id==='rvDensity')prefs.density=t.value;if(t.id==='rvQuality')prefs.renderQuality=Number(t.value);if(t.id==='rvReducedMotion')prefs.reducedMotion=t.checked;if(t.id==='rvShowIntro')prefs.showIntro=t.checked;save();apply();syncSettings()});
 settingBody.addEventListener('input',e=>{if(e.target.id!=='rvAudioGain')return;prefs.audioPreviewGain=Number(e.target.value);save();apply();$('#rvAudioGainValue').textContent=Math.round(prefs.audioPreviewGain*100)+'%'});
 settingActions.addEventListener('click',e=>{if(e.target.id==='rvResetSettings'){prefs={...defaults};save();apply();syncSettings()}});
 settingBody.querySelector('#rvOpenMcp').addEventListener('click',()=>{$('#mcp')?.click();close(settings)});
 settingBody.querySelector('#rvOpenStorage').addEventListener('click',()=>{$('#storageTop')?.click();close(settings)});
 settingBody.querySelector('#rvOpenExport').addEventListener('click',()=>{$('#export')?.click();close(settings)});
 const introBody=intro.querySelector('.rv-studio-body'),introActions=intro.querySelector('.rv-studio-actions');
 introBody.innerHTML='<div class="rv-intro-hero"><strong>MAKE IT <span>REAL.</span></strong><p>radinVFX combines a live 3D scene editor, procedural mesh tools, VFX authoring, animation, spatial sound design and an AI/MCP bridge. Start with one workspace, then move between them as your project grows.</p></div><div class="rv-intro-grid">'+
 '<button class="rv-intro-tile" data-tour="model"><b>01 · MODEL STUDIO</b><small>Shape meshes, edit transforms, inspect geometry and build scene assets.</small></button>'+
 '<button class="rv-intro-tile" data-tour="vfx"><b>02 · VFX LAB</b><small>Particle emitters, node graphs, weather, lighting and post-processing.</small></button>'+
 '<button class="rv-intro-tile" data-tour="animation"><b>03 · ANIMATION</b><small>Timeline, keyframes, character motion and event triggers.</small></button>'+
 '<button class="rv-intro-tile" data-tour="sfx"><b>04 · SFX LAB</b><small>Layered synthesis, imported samples, automation, spatial audio and WAV export.</small></button>'+
 '<button class="rv-intro-tile" data-tour="mcp"><b>05 · AI / MCP</b><small>Connect a compatible assistant to inspect and modify the open project.</small></button>'+
 '<button class="rv-intro-tile" data-tour="export"><b>06 · ROBLOX EXPORT</b><small>Validate the scene, export RBXM/RBXL and inspect companion mesh assets.</small></button><button class="rv-intro-tile" data-tour="code"><b>07 · CODE STUDIO</b><small>Write scene commands to create and modify objects, then add animation keyframes.</small></button><button class="rv-intro-tile" data-tour="movie"><b>08 · MOVIE STUDIO</b><small>Direct camera moves, scrub the timeline and record the viewport to WebM.</small></button><button class="rv-intro-tile" data-tour="mesh"><b>09 · GEOMETRY WORKSHOP</b><small>Create procedural meshes, sculpt, edit vertices and faces, and build modifier stacks.</small></button><button class="rv-intro-tile" data-tour="python"><b>10 · PYTHON CODE STUDIO</b><small>Write bounded Python scene scripts with loops, variables, math, mesh tools and animation commands.</small></button></div>';
 introActions.innerHTML='<label style="margin-right:auto;color:#a9bdd4;font-size:10px"><input id="rvDontShowIntro" type="checkbox"> Don’t show automatically</label><button type="button" data-close>SKIP TOUR</button><button type="button" class="primary" id="rvEnterStudio">ENTER WORKSPACE</button>';
 const finishIntro=()=>{try{localStorage.setItem(SEEN,'1')}catch{}if($('#rvDontShowIntro')?.checked){prefs.showIntro=false;save();apply()}close(intro)};
 introActions.querySelector('#rvEnterStudio').addEventListener('click',finishIntro);
 introBody.addEventListener('click',e=>{const b=e.target.closest('[data-tour]');if(!b)return;const action=b.dataset.tour;finishIntro();const target={model:'#blenderLabBtn',vfx:'#vfxLabBtn',animation:'#animationLabBtn',sfx:'#sfxLabBtn',mcp:'#mcp',export:'#export',code:'#rvCodeOpen',movie:'#rvMovieOpen',mesh:'#rvMeshOpen',python:'#rvPythonOpen'}[action];setTimeout(()=>$(target)?.click(),90)});
 introActions.querySelector('[data-close]').addEventListener('click',finishIntro);
 const addButton=(parent,id,label,title)=>{if(!parent||$('#'+id))return null;const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.title=title;parent.append(b);return b};
 const actions=$('header .actions');addButton(actions,'studioSettings','⚙ SETTINGS','Studio preferences');
 const lobbyTop=$('.lobby-top-actions');addButton(lobbyTop,'studioSettingsLobby','⚙ SETTINGS','Studio preferences');
 const lobbyActions=$('.lobby-actions');addButton(lobbyActions,'studioIntro','✦ EXPLORE STUDIO','Open the radinVFX quick tour');
 $('#studioSettings')?.addEventListener('click',()=>{syncSettings();open(settings)});
 $('#studioSettingsLobby')?.addEventListener('click',()=>{syncSettings();open(settings)});
 $('#studioIntro')?.addEventListener('click',()=>open(intro));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(intro.classList.contains('open'))close(intro);if(settings.classList.contains('open'))close(settings)}});
 apply();syncSettings();
 const lobby=$('#lobby');
 if(lobby&&prefs.showIntro&&!localStorage.getItem(SEEN)){
  const observer=new MutationObserver(()=>{if(lobby.classList.contains('hidden')){observer.disconnect();setTimeout(()=>{if(prefs.showIntro&&!localStorage.getItem(SEEN))open(intro)},350)}});
  observer.observe(lobby,{attributes:true,attributeFilter:['class']});
 }
 window.radinOpenStudioSettings=()=>{syncSettings();open(settings)};
 window.radinOpenStudioIntro=()=>open(intro);
})();