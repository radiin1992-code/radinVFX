
(()=>{
 const $=s=>document.querySelector(s),layout=$('.layout'),left=$('#left'),right=$('#right'),view=$('.view');
 if(!layout||!left||!right||!view)return;
 const addGrip=(id,after)=>{const g=document.createElement('div');g.className='workspace-grip';g.id=id;after.after(g);return g};
 const lg=addGrip('leftGrip',left),rg=addGrip('rightGrip',view);
 const toggle=(panel,side)=>{const h=panel.querySelector('h3');if(!h)return;const b=document.createElement('button');b.className='panel-toggle';b.type='button';b.textContent='−';b.title='Collapse panel';b.onclick=()=>{const cls=side+'-collapsed',closed=document.body.classList.toggle(cls);b.textContent=closed?'+':'−';b.title=closed?'Expand panel':'Collapse panel';persist();};h.append(b)};
 toggle(left,'left');toggle(right,'right');
 const saved=JSON.parse(localStorage.getItem('radinvfx-workspace-layout')||'{}');
 if(saved.leftCollapsed)document.body.classList.add('left-collapsed');
 if(saved.rightCollapsed)document.body.classList.add('right-collapsed');
 if(saved.left&&Number.isFinite(parseFloat(saved.left)))document.documentElement.style.setProperty('--left-width',Math.max(190,Math.min(360,parseFloat(saved.left)))+'px');
 if(saved.right&&Number.isFinite(parseFloat(saved.right)))document.documentElement.style.setProperty('--right-width',Math.max(230,Math.min(420,parseFloat(saved.right)))+'px');
 const persist=()=>{const x={left:document.documentElement.style.getPropertyValue('--left-width'),right:document.documentElement.style.getPropertyValue('--right-width'),leftCollapsed:document.body.classList.contains('left-collapsed'),rightCollapsed:document.body.classList.contains('right-collapsed')};localStorage.setItem('radinvfx-workspace-layout',JSON.stringify(x))};
 const drag=(grip,which)=>{let start=0,base=0;grip.addEventListener('pointerdown',e=>{if(innerWidth<=760)return;start=e.clientX;base=parseFloat(getComputedStyle(document.documentElement).getPropertyValue(which))||260;grip.classList.add('dragging');grip.setPointerCapture(e.pointerId);e.preventDefault()});grip.addEventListener('pointermove',e=>{if(!grip.hasPointerCapture(e.pointerId))return;const delta=e.clientX-start;let n=which==='--left-width'?base+delta:base-delta;n=Math.max(which==='--left-width'?190:230,Math.min(which==='--left-width'?360:420,n));document.documentElement.style.setProperty(which,n+'px')});const end=()=>{grip.classList.remove('dragging');persist()};grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end)};
 drag(lg,'--left-width');drag(rg,'--right-width');
 const original=window.radinSetMcpVisual;window.radinSetMcpVisual=(active)=>{if(original)original(active);const s=$('.lobby-status');if(s)s.dataset.connection=active?'connected':'disconnected'};
 const mobL=$('#mobObjects'),mobR=$('#mobProps');
 if(mobL)mobL.addEventListener('click',()=>{document.body.classList.remove('left-collapsed');persist()});
 if(mobR)mobR.addEventListener('click',()=>{document.body.classList.remove('right-collapsed');persist()});
 window.addEventListener('resize',()=>{if(innerWidth>760){left.style.display='';right.style.display=''}});
})();
