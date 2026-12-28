import { auth, json, readBody } from '../../_shared/radin-auth.js';

const defaults={quality:'auto',pixelRatio:1,shadows:false,toneMapping:'aces',exposure:1,background:'#171522',theme:'atelier',density:'comfortable',grid:true,triangles:false,snap:false,autosaveInterval:1,cloudCheckpointInterval:10,undoHistoryLimit:60,confirmDelete:true,leftPanelWidth:260,rightPanelWidth:300,cameraRotateSpeed:0.75,cameraZoomSpeed:1,cameraPanSpeed:0.75,viewportFps:60,showPerformanceHud:false,reducedMotion:false,leftPanelCollapsed:false,rightPanelCollapsed:false};
function validate(value){
 const p={...defaults,...value};
 if(!['auto','low','balanced','high'].includes(p.quality))throw Error('Invalid quality profile');
 if(![0.75,1,1.25,1.5,2].includes(p.pixelRatio))throw Error('Invalid pixel ratio');
 if(typeof p.shadows!=='boolean')throw Error('shadows must be boolean');
 if(!['aces','linear','none'].includes(p.toneMapping))throw Error('Invalid tone mapping');
 if(!Number.isFinite(p.exposure)||p.exposure<.25||p.exposure>2)throw Error('Exposure must be between 0.25 and 2');
 if(typeof p.background!=='string'||!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(p.background))throw Error('Background must be a 3- or 6-digit hex color');
 if(!['atelier','midnight','contrast'].includes(p.theme))throw Error('Invalid workspace theme');
 if(!['comfortable','compact'].includes(p.density))throw Error('Invalid interface density');
 for(const key of ['grid','triangles','snap','confirmDelete'])if(typeof p[key]!=='boolean')throw Error(key+' must be boolean');
 if(![1,2,5,10,15].includes(Number(p.autosaveInterval)))throw Error('Invalid autosave interval');
 if(![5,10,15,30,60].includes(Number(p.cloudCheckpointInterval)))throw Error('Invalid cloud checkpoint interval');
 if(![20,40,60,100,150,200].includes(Number(p.undoHistoryLimit)))throw Error('Invalid undo history capacity');
 if(!Number.isInteger(p.leftPanelWidth)||p.leftPanelWidth<190||p.leftPanelWidth>360)throw Error('Invalid objects panel width');
 if(!Number.isInteger(p.rightPanelWidth)||p.rightPanelWidth<230||p.rightPanelWidth>420)throw Error('Invalid properties panel width');
 for(const key of ['cameraRotateSpeed','cameraZoomSpeed','cameraPanSpeed'])if(![0.5,0.75,1,1.25,1.5,2].includes(Number(p[key])))throw Error('Invalid '+key);
 if(![0,30,45,60].includes(Number(p.viewportFps)))throw Error('Invalid viewport frame rate');
 if(typeof p.showPerformanceHud!=='boolean')throw Error('showPerformanceHud must be boolean');
 if(typeof p.reducedMotion!=='boolean')throw Error('reducedMotion must be boolean');
 for(const key of ['leftPanelCollapsed','rightPanelCollapsed'])if(typeof p[key]!=='boolean')throw Error(key+' must be boolean');
 return p;
}
export async function onRequest({request,env}){
 if(!['GET','POST'].includes(request.method))return json({error:'Method not allowed'},405,{allow:'GET, POST'});
 const tokenId=await auth(request,env);if(!tokenId)return json({error:'Unauthorized'},401);
 const db=env.RADINVFX_DB;if(!db)return json({error:'Database binding unavailable'},503);
 try{
  await db.prepare("CREATE TABLE IF NOT EXISTS radinvfx_project_preferences (token_id TEXT PRIMARY KEY, preferences_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
  if(request.method==='GET'){
   const row=await db.prepare('SELECT preferences_json,updated_at FROM radinvfx_project_preferences WHERE token_id=?').bind(tokenId).first();
   let preferences=defaults;try{if(row?.preferences_json)preferences=validate(JSON.parse(row.preferences_json))}catch(e){return json({error:'Stored preferences are invalid',detail:e.message},500)}
   return json({preferences,updatedAt:row?.updated_at||null});
  }
  const body=await readBody(request);
  const row=await db.prepare('SELECT preferences_json FROM radinvfx_project_preferences WHERE token_id=?').bind(tokenId).first();
  let current=defaults;try{if(row?.preferences_json)current=validate(JSON.parse(row.preferences_json))}catch{}
  const preferences=validate({...current,...(body.preferences||{})});
  await db.prepare("INSERT INTO radinvfx_project_preferences(token_id,preferences_json,updated_at) VALUES(?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(token_id) DO UPDATE SET preferences_json=excluded.preferences_json,updated_at=excluded.updated_at").bind(tokenId,JSON.stringify(preferences)).run();
  const saved=await db.prepare('SELECT updated_at FROM radinvfx_project_preferences WHERE token_id=?').bind(tokenId).first();
  return json({ok:true,preferences,updatedAt:saved?.updated_at||new Date().toISOString()});
 }catch(error){const detail=String(error.message||error),status=/Invalid |must be|Exposure/.test(detail)?400:500;return json({error:'Studio preferences request failed',detail},status)}
}
