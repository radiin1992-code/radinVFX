import { json, auth } from '../_shared/radin-auth.js';

let agentTableReady;
async function ensureAgentTable(db) {
  if(!agentTableReady)agentTableReady=db.prepare(
    "CREATE TABLE IF NOT EXISTS radin_agent_presence (token_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))"
  ).bind().run().catch(error=>{agentTableReady=null;throw error});
  await agentTableReady;
}
async function readState(db, tokenId) {
  const row=await db.prepare('SELECT state_json,updated_at FROM radin_agent_presence WHERE token_id=?').bind(tokenId).first();
  if(!row)return {connected:false,status:'DISCONNECTED',action:'No AI session'};
  try{return {...JSON.parse(row.state_json),updatedAt:row.updated_at}}catch{return {connected:false,status:'DISCONNECTED',action:'Agent state is invalid'}}
}
async function writeState(db, tokenId, state) {
  const encoded=JSON.stringify(state);
  if(encoded.length>1600000)throw new Error('Agent state exceeds storage limit');
  await db.prepare(
    "INSERT INTO radin_agent_presence(token_id,state_json,updated_at) VALUES(?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(token_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
  ).bind(tokenId,encoded).run();
}
export async function onRequest({request,env}) {
  const tokenId=await auth(request,env);
  if(!tokenId)return json({error:'Invalid or revoked MCP token'},401);
  const db=env.RADINVFX_DB;
  if(!db)return json({error:'Agent presence storage is unavailable'},503);
  try {
    await ensureAgentTable(db);
    if(request.method==='GET') {
      const agent=await readState(db,tokenId);
      const last=Date.parse(agent.lastSeenAt||agent.updatedAt||'');
      if(agent.connected&&Number.isFinite(last)&&Date.now()-last>15*60*1000)agent.connected=false;
      return json({agent});
    }
    if(request.method==='PUT') {
      let body={};try{body=await request.json()}catch{return json({error:'Invalid JSON'},400)}
      const agent=await readState(db,tokenId);
      if(body.heartbeat&&typeof body.heartbeat==='object'&&!Array.isArray(body.heartbeat)){
        const position=body.heartbeat.position;
        if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||position.some(n=>Math.abs(n)>100000))return json({error:'Invalid agent world position'},400);
        agent.position=position.map(Number);
        if(typeof body.heartbeat.status==='string')agent.status=body.heartbeat.status.slice(0,40);
        if(typeof body.heartbeat.action==='string')agent.action=body.heartbeat.action.slice(0,80);
        agent.lastSeenAt=new Date().toISOString();
      }
      if(body.result!==undefined){
        if(!body.result||typeof body.result!=='object'||Array.isArray(body.result))return json({error:'Invalid agent command result'},400);
        const result=body.result;
        if(typeof result.commandId!=='string'||result.commandId.length>100)return json({error:'Invalid command acknowledgement'},400);
        if(result.screenshot!==undefined&&(typeof result.screenshot!=='string'||result.screenshot.length>1500000))return json({error:'Screenshot exceeds the 1.5 MB limit'},413);
        if(result.error!==undefined&&(typeof result.error!=='string'||result.error.length>500))return json({error:'Invalid agent error message'},400);
        if(!agent.command||agent.command.id!==result.commandId)return json({error:'Command is no longer active'},409);
        agent.result={commandId:result.commandId,...(result.screenshot?{screenshot:result.screenshot}:{}),...(result.error?{error:result.error}:{}),completedAt:result.completedAt||new Date().toISOString()};
      }
      if(!body.heartbeat&&body.result===undefined)return json({error:'A heartbeat or command result is required'},400);
      await writeState(db,tokenId,agent);
      return json({ok:true,acknowledged:!!body.result,position:agent.position||null});
    }
    return json({error:'Method not allowed'},405);
  } catch(error) {
    return json({error:'Agent presence request failed',detail:String(error?.message||error)},503);
  }
}
