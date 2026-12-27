/* radinVFX mobile shell controller */
(()=>{
 const $=id=>document.getElementById(id);
 const left=$('left'),right=$('right'),dock=$('creativeDock'),nav=$('radinMobileNav');
 if(!left||!right||!nav)return;
 const allPanels=[left,right];
 let active='viewport';
 const setActive=name=>{nav.querySelectorAll('button[data-action]').forEach(b=>{if(b.dataset.action===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})};
 const closeSheets=()=>{
  allPanels.forEach(p=>{p.classList.remove('mobile-open');p.setAttribute('aria-hidden','true')});
  document.body.classList.remove('mobile-panel-open','mobile-dock-open');
  active='viewport';
  setActive('viewport');
 };
 const panel=(which)=>{
  closeSheets();
  const target=which==='objects'||which==='create'?left:right;
  target.classList.add('mobile-open');
  target.setAttribute('aria-hidden','false');
  document.body.classList.add('mobile-panel-open');
  active=which;setActive(which);
  if(which==='create')setTimeout(()=>left.querySelector('.tools')?.scrollIntoView({block:'start',behavior:'smooth'}),60);
 };
 const openDock=which=>{
  closeSheets();if(!dock)return;
  document.body.classList.add('mobile-dock-open');
  const tab=dock.querySelector('[data-pane="'+which+'"]');tab?.click();
  active=which;setActive(which);
 };
 const run=(action)=>{
  switch(action){
   case 'objects':panel('objects');break;
   case 'create':panel('create');break;
   case 'props':panel('props');break;
   case 'vfx':openDock('vfx');break;
   case 'animate':openDock('timeline');break;
   case 'character':openDock('character');break;
   case 'model':closeSheets();$('blenderLabBtn')?.click();setTimeout(()=>{right.classList.add('mobile-open');right.setAttribute('aria-hidden','false');document.body.classList.add('mobile-panel-open');right.querySelector('#blenderWorkspace')?.scrollIntoView({block:'start',behavior:'smooth'})},90);setActive('model');break;
   case 'mcp':closeSheets();$('mcp')?.click();setActive('mcp');break;
   case 'save':closeSheets();$('save')?.click();setActive('save');break;
   case 'versions':closeSheets();$('versionsBtn')?.click();setActive('versions');break;
   case 'close':closeSheets();break;
  }
 };
 nav.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b)return;if(b.dataset.action==='mcp')return;run(b.dataset.action)});
 const addClose=p=>{
  if(p.querySelector('.rv-panel-close'))return;
  const b=document.createElement('button');b.type='button';b.className='rv-panel-close';b.setAttribute('aria-label','Close panel');b.textContent='×';
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();closeSheets()});
  p.prepend(b);
 };
 allPanels.forEach(addClose);
 const dockClose=document.createElement('button');dockClose.type='button';dockClose.className='rv-dock-close';dockClose.setAttribute('aria-label','Close workspace');dockClose.textContent='×';
 dockClose.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();closeSheets()});dock?.prepend(dockClose);
 dock?.querySelectorAll('.dock-tabs button').forEach(b=>b.addEventListener('click',()=>document.body.classList.add('mobile-dock-open')));
 document.addEventListener('click',e=>{
  if(!document.body.classList.contains('mobile-panel-open')&&!document.body.classList.contains('mobile-dock-open'))return;
  if(e.target.closest('#left,#right,#creativeDock,#radinMobileNav,.toolbar'))return;
  if(e.target.closest('.view'))closeSheets();
 });
 window.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets()});
 const syncLayout=()=>{
  const mobile=matchMedia('(max-width:960px), (max-height:600px) and (pointer:coarse)').matches;
  document.body.classList.toggle('radin-mobile',mobile);
  if(!mobile)closeSheets();
 };
 // Any physical rotation (including a 180-degree flip) must dismiss transient
 // panels. Otherwise Creation Toolkit can remain layered over the whole viewport.
 const dismissOnRotation=()=>{
  closeSheets();
  syncLayout();
  setTimeout(()=>{closeSheets();syncLayout()},260);
 };
 window.addEventListener('resize',syncLayout,{passive:true});
 window.addEventListener('orientationchange',dismissOnRotation,{passive:true});
 if(screen.orientation?.addEventListener)screen.orientation.addEventListener('change',dismissOnRotation);
 syncLayout();
 closeSheets();
})();