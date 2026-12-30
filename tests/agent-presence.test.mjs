import assert from 'node:assert/strict';
import { onRequest as agentRequest } from '../functions/api/agent.js';
import { onRequest as mcpRequest } from '../functions/mcp.js';

const projectId='a'.repeat(40), token=projectId+'.'+'b'.repeat(43);
const agentRows=new Map();
const db={
 prepare(sql){
  return {async run(){if(sql.startsWith('CREATE TABLE IF NOT EXISTS radin_agent_presence'))return{success:true};throw Error('Unexpected unbound D1 run query: '+sql)},bind(...values){
   return {
    async first(){
     if(sql.includes('FROM mcp_access_tokens'))return null;
     if(sql.includes('FROM project_tokens'))return {token_id:projectId};
     if(sql.includes('FROM scenes'))return {token_id:projectId,scene_json:'[]'};
     if(sql.includes('FROM radin_agent_presence'))return agentRows.has(values[0])?{state_json:agentRows.get(values[0]),updated_at:new Date().toISOString()}:null;
     throw Error('Unexpected D1 first query: '+sql);
    },
    async run(){
     if(sql.startsWith('INSERT INTO radin_agent_presence')){agentRows.set(values[0],values[1]);return{success:true}}
     if(sql.startsWith('CREATE TABLE IF NOT EXISTS radin_agent_presence'))return{success:true};
     if(sql.startsWith('INSERT OR IGNORE INTO project_tokens'))return{success:true};
     throw Error('Unexpected D1 run query: '+sql);
    }
   };
  }};
 }
};
const env={RADINVFX_DB:db};
const headers={authorization:'Bearer '+token,'content-type':'application/json'};
const request=(body)=>new Request('https://radinvfx.test/mcp',{method:'POST',headers,body:JSON.stringify(body)});
const apiRequest=(method,body)=>agentRequest({request:new Request('https://radinvfx.test/api/agent',{method,headers,...(body?{body:JSON.stringify(body)}:{})}),env});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

const init=await mcpRequest({request:request({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'ChatGPT'}}}),env});
assert.equal(init.status,200);
const initBody=await init.json();
assert.ok(initBody.result, 'MCP initialize failed: '+JSON.stringify(initBody));
assert.equal(initBody.result.serverInfo.version,'1.3.0');

const listed=await mcpRequest({request:request({jsonrpc:'2.0',id:2,method:'tools/list'}),env});
const names=(await listed.json()).result.tools.map(tool=>tool.name);
for(const name of ['agent_get_state','agent_set_status','agent_move_to','agent_follow_object','agent_observe','agent_screenshot','agent_stop'])assert.ok(names.includes(name),'MCP advertises '+name);

const move=await mcpRequest({request:request({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'agent_move_to',arguments:{position:[12,4,-8]}}}),env});
const moveBody=await move.json();
assert.equal(moveBody.result.content[0].type,'text');
let presence=await apiRequest('GET');
assert.equal(presence.status,200);
let agent=(await presence.json()).agent;
assert.equal(agent.clientName,'ChatGPT');
assert.equal(agent.command.type,'move');
assert.deepEqual(agent.command.position,[12,4,-8]);

const heartbeat=await apiRequest('PUT',{heartbeat:{position:[3,2,1],status:'MOVING',action:'Walking'}});
assert.equal(heartbeat.status,200);
presence=await apiRequest('GET');agent=(await presence.json()).agent;
assert.deepEqual(agent.position,[3,2,1]);

const observePromise=mcpRequest({request:request({jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'agent_observe',arguments:{position:[5,7,9],target:[0,1,0]}}}),env});
await wait(100);
presence=await apiRequest('GET');agent=(await presence.json()).agent;
assert.equal(agent.command.type,'observe');
const screenshot='a'.repeat(160);
const ack=await apiRequest('PUT',{result:{commandId:agent.command.id,screenshot,completedAt:new Date().toISOString()}});
assert.equal(ack.status,200);
const observed=await observePromise;
const observedBody=await observed.json();
assert.equal(observed.status,200);
assert.ok(observedBody.result.content.some(item=>item.type==='image'&&item.data===screenshot));

const unauthorized=await agentRequest({request:new Request('https://radinvfx.test/api/agent'),env:{RADINVFX_DB:db}});
assert.equal(unauthorized.status,401);
console.log('AI agent tests passed: MCP identity, navigation, live position heartbeat, independent viewport image return and authenticated presence API.');
