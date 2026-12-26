(()=>{ 
 const $=s=>document.querySelector(s),nav=$('#radinMobileNav'),view=$('.view'),left=$('#left'),right=$('#right');
 const mcpTop=$('#mcpTop'),cloudTop=$('#cloudTop');
 if(mcpTop)mcpTop.addEventListener('click',()=>$('#mcp')?.click());
 if(cloudTop)cloudTop.addEventListener('click',()=>$('#versionsBtn')?.click());
 if(!nav||!view||!left||!right)return;
 const closePanels=()=>{left.classList.remove('mobile-open');right.classList.remove('mobile-open');document.body.classList.remove('mobile-panel-open')};
 const openPanel=(panel)=>{const was=panel.classList.contains('mobile-open');closePanels();if(!was){panel.classList.add('mobile-open');document.body.classList.add('mobile-panel-open');panel.scrollTop=0;addPanelClose(panel)}};
 function addPanelClose(panel){if(panel.querySelector('.rv-panel-close'))return;const b=document.createElement('button');b.type='button';b.className='rv-panel-close';b.textContent='Close ×';b.addEventListener('click',closePanels);panel.prepend(b)}
 nav.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;
  if(action==='objects'){openPanel(left);left.querySelector('.tools')?.scrollIntoView({block:'start',behavior:'smooth'})}
  else if(action==='create'){openPanel(left);left.querySelector('.tools')?.scrollIntoView({block:'start',behavior:'smooth'})}
  else if(action==='props'){openPanel(right)}
  else if(action==='vfx'){$('#vfxLabBtn')?.click();closePanels()}
  else if(action==='model'){$('#blenderLabBtn')?.click();closePanels()}
  else if(action==='animate'){$('#animationLabBtn')?.click();closePanels()}
  else if(action==='mcp'){$('#mcp')?.click()}
  else if(action==='versions'){$('#versionsBtn')?.click()}
 });
 document.addEventListener('click',e=>{if(e.target.closest('.mobile-panel-open')||e.target.closest('.rv-panel-close'))return;if(document.body.classList.contains('mobile-panel-open')&&!e.target.closest('.panel'))closePanels()});
 const bar=document.createElement('div');bar.className='rv-quickbar';bar.setAttribute('aria-label','Selected object quick actions');
 const title=document.createElement('span');title.className='rv-quickbar-title';title.textContent='Selected';
 const name=document.createElement('input');name.className='rv-quickbar-name';name.type='text';name.setAttribute('aria-label','Rename selected object');name.placeholder='Object name';
 const action=(label,kind,cls='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.quick=kind;if(cls)b.className=cls;return b};
 const color=document.createElement('input');color.type='color';color.className='rv-quickbar-color';color.title='Change selected object color';color.setAttribute('aria-label','Change selected object color');
 bar.append(title,name,color,action('Props','props'),action('Focus','focus'),action('Move','move'),action('Rotate','rotate'),action('Scale','scale'),action('Duplicate','duplicate'),action('Delete','delete','danger'));
 view.append(bar);
 const selectedId=()=>$('#tree .item.active');
 const sync=()=>{const row=selectedId(),active=!!row;bar.classList.toggle('visible',active);if(!active)return;const label=row.querySelector('.item-name')?.textContent||'Selected object';const objName=label.split(' · ')[0].replace(/^▣\s*/,'');if(document.activeElement!==name)name.value=objName;const sourceColor=$('#props input[type=\"color\"]');if(sourceColor&&document.activeElement!==color)color.value=sourceColor.value;title.textContent='OBJECT';};
 const tree=$('#tree');if(tree)new MutationObserver(sync).observe(tree,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});sync();
 name.addEventListener('change',()=>{const input=$('#props input[type="text"]');if(!input)return;input.value=name.value.trim()||input.value;input.dispatchEvent(new Event('change',{bubbles:true}))});
 color.addEventListener('input',()=>{const input=$('#props input[type="color"]');if(!input)return;input.value=color.value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))});
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-quick]');if(!b)return;const kind=b.dataset.quick;
  if(kind==='props'){openPanel(right)}
  if(kind==='focus'){$('#focusSelection')?.click()}
  if(kind==='move'){$('#toolMove')?.click()}
  if(kind==='rotate'){$('#toolRotate')?.click()}
  if(kind==='scale'){$('#toolScale')?.click()}
  if(kind==='duplicate'){$('#duplicate')?.click()}
  if(kind==='delete'){$('#delete')?.click()}
 });
 const addButtons=[...document.querySelectorAll('[data-add]')];
 addButtons.forEach(b=>b.addEventListener('click',()=>{closePanels();bar.classList.remove('visible')}));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePanels()}});
 window.addEventListener('resize',()=>{if(innerWidth>960)closePanels()});
})();
