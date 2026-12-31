// A real, separately rendered AI camera and a small block avatar in the editor viewport.
export function createAIAgentViewport({ THREE, scene, camera, renderer, view, apiBase, getToken, getObjects }) {
  const agent = new THREE.Group();
  agent.name = 'radinVFX AI Agent';
  const shell = new THREE.MeshStandardMaterial({ color: '#58e6dc', emissive: '#0b777b', emissiveIntensity: 1.6, metalness: .32, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: '#102432', emissive: '#06141d', emissiveIntensity: .35, roughness: .38 });
  const glow = new THREE.MeshBasicMaterial({ color: '#69fff0', transparent: true, opacity: .8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(.42,.42,.42), shell); body.name = 'AI Agent Core'; body.castShadow = true; agent.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(.27,.22,.27), dark); head.position.set(0,.31,0); agent.add(head);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(.18,.045,.035), glow); eye.position.set(0,.32,-.145); agent.add(eye);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.14,8), shell); antenna.position.set(0,.51,0); agent.add(antenna);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.055,12,8), glow); beacon.position.set(0,.59,0); agent.add(beacon);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.42,.018,8,48), glow); ring.rotation.x = Math.PI/2; ring.position.y = -.29; agent.add(ring);
  const halo = new THREE.PointLight('#5cfff0', 1.1, 4); halo.position.y = .3; agent.add(halo);
  agent.visible = false; scene.add(agent);
  const pathGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
  const pathLine=new THREE.Line(pathGeometry,new THREE.LineDashedMaterial({color:'#5dfff0',dashSize:.22,gapSize:.13,transparent:true,opacity:.72}));
  pathLine.frustumCulled=false;pathLine.visible=false;scene.add(pathLine);
  const waypoint=new THREE.Mesh(new THREE.TorusGeometry(.34,.025,7,32),new THREE.MeshBasicMaterial({color:'#a7fff5',transparent:true,opacity:.88}));
  waypoint.rotation.x=Math.PI/2;waypoint.visible=false;scene.add(waypoint);

  const label = document.createElement('div');
  label.className = 'rv-ai-agent-tag';
  label.innerHTML = '<span class="rv-ai-agent-dot"></span><strong></strong><small>CONNECTING</small>';
  view.append(label);
  const nameNode = label.querySelector('strong'), actionNode = label.querySelector('small');
  const cameraAI = new THREE.PerspectiveCamera(62, 16/9, .05, 1800);
  const targetCamera = new THREE.Vector3(7,6,9), targetLook = new THREE.Vector3(0,.5,0);
  const renderTarget = new THREE.WebGLRenderTarget(480,270,{depthBuffer:true,stencilBuffer:false});
  const captureCanvas = document.createElement('canvas'); captureCanvas.width=480; captureCanvas.height=270;
  const captureContext = captureCanvas.getContext('2d',{alpha:false});
  let state=null, lastCommand='', pendingCapture='', followId='', goal=null, movementSpeed=2.8, pollBusy=false, lastPoll=0, lastHeartbeat=0;
  let displayStatus='CONNECTED', displayAction='Ready', disposed=false;
  const setLabel=(name,status,action)=>{nameNode.textContent=name||'AI Agent';actionNode.textContent=(status||'CONNECTED')+' · '+(action||'Ready')};
  function postHeartbeat() {
    const token=getToken(); if(!token||!agent.visible)return;
    const body={heartbeat:{position:agent.position.toArray(),status:displayStatus,action:displayAction}};
    fetch(apiBase+'/api/agent',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).catch(()=>{});
  }
  function postResult(commandId,screenshot,error) {
    const token=getToken(); if(!token||!commandId)return;
    const body={result:{commandId,...(screenshot?{screenshot}:{}),...(error?{error}:{}),completedAt:new Date().toISOString()}};
    fetch(apiBase+'/api/agent',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).catch(()=>{});
  }
  async function poll() {
    const token=getToken(); if(!token||pollBusy||document.hidden||disposed)return;
    pollBusy=true;
    try {
      const response=await fetch(apiBase+'/api/agent',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
      if(!response.ok)throw Error('Agent presence unavailable');
      const data=await response.json(); state=data.agent||null;
      if(!state||state.connected===false){agent.visible=false;label.style.display='none';return}
      agent.visible=true; label.style.display='block';
      if(!lastCommand){if(Array.isArray(state.position)&&state.position.length===3)agent.position.fromArray(state.position);else agent.position.set(0,1.2,0)}
      const name=state.clientName||'Connected AI';
      displayStatus=state.status||'CONNECTED'; displayAction=state.action||'Ready'; setLabel(name,displayStatus,displayAction);
      const command=state.command;
      if(command?.id&&command.id!==lastCommand){
        lastCommand=command.id;
        if(command.type==='move'&&Array.isArray(command.position)){
          goal=new THREE.Vector3(...command.position);pathLine.visible=true;waypoint.visible=true;waypoint.position.copy(goal);movementSpeed=Math.max(.2,Math.min(20,Number(command.speed)||2.8));followId='';displayStatus='MOVING';displayAction='Navigating scene';setLabel(name,displayStatus,displayAction);
        } else if(command.type==='follow'&&command.objectId){
          followId=command.objectId;goal=null;pathLine.visible=true;waypoint.visible=true;movementSpeed=2.8;displayStatus='FOLLOWING';displayAction='Tracking object';setLabel(name,displayStatus,displayAction);
        } else if(command.type==='observe'&&Array.isArray(command.position)&&Array.isArray(command.target)){
          followId='';goal=null;agent.position.fromArray(command.position);
          targetCamera.fromArray(command.position);targetLook.fromArray(command.target);
          cameraAI.position.copy(targetCamera);cameraAI.lookAt(targetLook);cameraAI.updateProjectionMatrix();
          pendingCapture=command.id;displayStatus='OBSERVING';displayAction='Inspecting from AI camera';setLabel(name,displayStatus,displayAction);
        } else if(command.type==='screenshot'){
          pendingCapture=command.id;displayStatus='OBSERVING';displayAction='Capturing AI view';setLabel(name,displayStatus,displayAction);
        } else if(command.type==='stop'){
          goal=null;followId='';pendingCapture='';pathLine.visible=false;waypoint.visible=false;displayStatus='IDLE';displayAction='Stopped';setLabel(name,displayStatus,displayAction);
        }
      }
    } catch { if(state?.connected!==false){displayStatus='RECONNECTING';setLabel(state?.clientName||'AI Agent',displayStatus,'Syncing viewport')} }
    finally {pollBusy=false}
  }
  function captureView() {
    const previous=renderer.getRenderTarget();
    try {
      cameraAI.aspect=16/9;cameraAI.updateProjectionMatrix();
      renderer.setRenderTarget(renderTarget);renderer.clear();renderer.render(scene,cameraAI);
      const pixels=new Uint8Array(480*270*4);renderer.readRenderTargetPixels(renderTarget,0,0,480,270,pixels);
      const image=captureContext.createImageData(480,270);
      for(let y=0;y<270;y++){const src=(269-y)*480*4,dst=y*480*4;image.data.set(pixels.subarray(src,src+480*4),dst)}
      captureContext.putImageData(image,0,0);
      return captureCanvas.toDataURL('image/jpeg',.72).split(',')[1];
    } finally {renderer.setRenderTarget(previous)}
  }
  function update(dt,now) {
    if(disposed)return;
    if(now-lastPoll>650){lastPoll=now;poll()}
    if(!agent.visible)return;
    if(now-lastHeartbeat>1500){lastHeartbeat=now;postHeartbeat()}
    if(followId){
      const target=(getObjects()||[]).find(o=>o.id===followId||o.name===followId);
      if(target?.position)goal=new THREE.Vector3(...target.position).add(new THREE.Vector3(0,1.1,0));
    }
    if(goal){
      const pathAttribute=pathGeometry.getAttribute('position'),pathStart=agent.position.clone().add(new THREE.Vector3(0,.15,0)),pathEnd=goal.clone().add(new THREE.Vector3(0,.15,0));pathAttribute.setXYZ(0,pathStart.x,pathStart.y,pathStart.z);pathAttribute.setXYZ(1,pathEnd.x,pathEnd.y,pathEnd.z);pathAttribute.needsUpdate=true;pathGeometry.computeBoundingSphere();pathLine.computeLineDistances();waypoint.position.copy(goal);waypoint.rotation.z+=dt*.7;
      const delta=goal.clone().sub(agent.position),distance=delta.length();
      if(distance<.08){agent.position.copy(goal);goal=null;pathLine.visible=false;waypoint.visible=false;displayStatus='IDLE';displayAction='Destination reached';setLabel(state?.clientName,displayStatus,displayAction)}
      else {agent.position.addScaledVector(delta,Math.min(1,dt*movementSpeed));if(distance>.001)agent.lookAt(goal.x,agent.position.y,goal.z)}
    }
    agent.rotation.y+=dt*.65;ring.rotation.z+=dt*.9;beacon.scale.setScalar(1+Math.sin(now*.004)*.12);
    const world=agent.position.clone().add(new THREE.Vector3(0,.83,0));world.project(camera);
    const visible=world.z>-1&&world.z<1&&world.x>=-.9&&world.x<=.9&&world.y>=-.9&&world.y<=.9;if(world.z>1){world.x=-world.x;world.y=-world.y}const sx=Math.max(-.88,Math.min(.88,world.x)),sy=Math.max(-.88,Math.min(.88,world.y));
    const rect=view.getBoundingClientRect();label.style.transform='translate(-50%,-100%) translate('+((sx*.5+.5)*rect.width)+'px,'+((-sy*.5+.5)*rect.height)+'px)';label.style.display='block';actionNode.textContent=(displayAction||'Ready')+(visible?'':' · OFFSCREEN');
    if(pendingCapture){
      const id=pendingCapture;pendingCapture='';
      try{const data=captureView();postResult(id,data)}catch(error){postResult(id,'',String(error?.message||error))}
    }
  }
  function dispose(){disposed=true;scene.remove(agent,pathLine,waypoint);pathGeometry.dispose();pathLine.material.dispose();waypoint.geometry.dispose();waypoint.material.dispose();renderTarget.dispose();label.remove()}
  return {update,dispose,get state(){return state}};
}
