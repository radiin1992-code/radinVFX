(()=>{
 const NS='http://www.w3.org/2000/svg';
 const paths={
  save:'M5 3h12l4 4v14H3V3h2Zm2 0v6h10V3M7 21v-8h10v8',
  export:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  import:'M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3',
  undo:'M9 14 4 9l5-5M4 9h9a7 7 0 1 1-7 7',
  redo:'m15 4 5 5-5 5m5-5h-9a7 7 0 1 0 7 7',
  add:'M12 4v16M4 12h16',
  history:'M4 7V3m0 4h4M4 7a9 9 0 1 1-1 7m9-7v5l3 2',
  delete:'M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6',
  duplicate:'M8 8V4h12v12h-4M4 8h12v12H4z',
  check:'m4 12 5 5L20 6',
  mesh:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  link:'M9 15 15 9M8 8l-3 3a4 4 0 0 0 6 6l3-3m2-6 3-3a4 4 0 0 0-6-6l-3 3',
  play:'m7 4 13 8-13 8z',
  stop:'M6 6h12v12H6z',
  select:'m5 3 14 10-7 1-3 7z',
  move:'M12 2v20M2 12h20m-5-5 5 5-5 5m-10-10-5 5 5 5',
  rotate:'M20 11a8 8 0 1 1-2.4-5.7M20 4v7h-7',
  scale:'M4 4h7v7H4zM13 13h7v7h-7zM11 4l9 9M4 13l9 7',
  focus:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  grid:'M4 4h16v16H4zM4 10h16M10 4v16',
  snap:'M5 5h14v14H5zM9 2v6m6-6v6M9 16v6m6-6v6',
  flask:'M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
  sparkle:'m12 2 1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-2.8zM19 2v4m-2-2h4',
  light:'M9 18h6m-5 3h4m-6-6a7 7 0 1 1 8 0c-.8.6-1 1.2-1 3h-6c0-1.8-.2-2.4-1-3',
  beam:'M3 12h18M7 7l-4 5 4 5m10-10 4 5-4 5',
  duplicate2:'M8 8V4h12v12h-4M4 8h12v12H4z'
 };
 const ids={save:'save',export:'export',import:'import',importTop:'import',undo:'undo',redo:'redo',new:'add',versionsBtn:'history',delete:'delete',duplicate:'duplicate',validate:'check',rbxm:'mesh',rbxmx:'mesh',json:'mesh',mcp:'link',lobbyMcp:'link',mobMcp:'link',lobbyEnter:'play',lobbyResume:'history',lobbyNew:'add',toolSelect:'select',toolMove:'move',toolRotate:'rotate',toolScale:'scale',focusSelection:'focus',snapToggle:'snap',spaceToggle:'move',grid:'grid',preview:'play',playBtn:'play',stopPlayBtn:'stop',reset:'undo',connect:'link',pythonBake:'flask',pythonCheck:'check',pythonAnalyze:'focus',deleteSelected:'delete'};
 const add={Part:'mesh',MeshPart:'mesh',Attachment:'link',ParticleEmitter:'sparkle',Beam:'beam',Trail:'beam',PointLight:'light',SpotLight:'light',SurfaceLight:'light',SpecialMesh:'mesh'};
 const byText=(b)=>{
  const t=(b.textContent||'').trim().toLowerCase();
  if(/connect|connection/.test(t))return'link';if(/delete|remove/.test(t))return'delete';
  if(/save/.test(t))return'save';if(/export|download/.test(t))return'export';if(/import|upload/.test(t))return'import';
  if(/duplicate|clone/.test(t))return'duplicate';if(/analy[sz]e|focus/.test(t))return'focus';
  if(/mirror|weld|merge|space/.test(t))return'move';if(/smooth|relax|noise|displace|wave|twist|bend/.test(t))return'sparkle';
  if(/extrude|shell|subdivide|mesh|shape|generate/.test(t))return'mesh';if(/play|preview|start/.test(t))return'play';
  if(/stop/.test(t))return'stop';if(/undo|reset/.test(t))return'undo';if(/redo/.test(t))return'redo';
  if(/new|create|add/.test(t))return'add';if(/version|history/.test(t))return'history';if(/move/.test(t))return'move';
  if(/rotate/.test(t))return'rotate';if(/scale/.test(t))return'scale';if(/select/.test(t))return'select';
  if(/grid/.test(t))return'grid';if(/snap/.test(t))return'snap';if(/validate|check/.test(t))return'check';
  if(/light/.test(t))return'light';if(/particle|effect|vfx/.test(t))return'sparkle';return'mesh';
 };
 const iconFor=b=>b.classList.contains('item-delete')?'delete':ids[b.id]||add[b.dataset.add]||byText(b);
 const makeIcon=key=>{
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','btn-icon');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const path=document.createElementNS(NS,'path');path.setAttribute('d',paths[key]||paths.mesh);svg.append(path);return svg;
 };
 const decorate=root=>root.querySelectorAll('button').forEach(b=>{
  if(b.dataset.iconized==='1'||b.classList.contains('mobile')||b.closest('#radinMobileNav')||b.querySelector('svg'))return;
  b.prepend(makeIcon(iconFor(b)));b.dataset.iconized='1';
  if(b.id==='delete'||b.classList.contains('item-delete'))b.classList.add('btn-danger');
 });
 decorate(document);
 new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches?.('button'))decorate(n.parentElement||document);else decorate(n)}}))).observe(document.body,{childList:true,subtree:true});
})();