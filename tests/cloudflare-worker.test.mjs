import assert from "node:assert/strict";
import crypto from "node:crypto";
import worker from "../cloudflare/worker.js";

const gateway="https://radinvfx-mcp-gateway.radiin1992.workers.dev";
const render="https://radinvfx-studio.onrender.com";
const pages="https://radinvfx-studio.pages.dev";
const projectId="radinvfx_worker_test_project_1234567890";
const claims={iss:render,sub:projectId,aud:gateway+"/mcp",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,scope:"mcp:tools offline_access",token_use:"access"};
const b64=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
const token=b64({alg:"HS256",typ:"JWT"})+"."+b64(claims)+".test-signature";
const statements=[];
const env={RADINVFX_DB:{prepare(sql){return{bind(...values){return{async run(){statements.push({sql,values});return{success:true}}}}}}}};
const originalFetch=globalThis.fetch;
let forwardedAuthorization=null;
globalThis.fetch=async input=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(url.origin===render&&url.pathname==="/.well-known/oauth-protected-resource")return Response.json({resource:render+"/mcp",authorization_servers:[render],scopes_supported:["mcp:tools"]});
 if(url.origin===render&&url.pathname==="/.well-known/oauth-authorization-server")return Response.json({issuer:render,authorization_endpoint:render+"/oauth/authorize",token_endpoint:render+"/oauth/token",registration_endpoint:render+"/oauth/register",token_endpoint_auth_methods_supported:["none"]});
 if(url.origin===render&&url.pathname==="/oauth/token")return Response.json({access_token:token,token_type:"Bearer",expires_in:3600,scope:claims.scope});
 if(url.origin===render&&url.pathname==="/oauth/revoke")return new Response(null,{status:200});
 if(url.origin===pages&&url.pathname==="/mcp"){
  forwardedAuthorization=new Headers(input.headers).get("authorization");
  return Response.json({jsonrpc:"2.0",id:1,result:{tools:[{name:"probe"}]}});
 }
 if(url.origin===pages&&url.pathname==="/api/token"&&input.method==="POST")return Response.json({token:"test-project-token",endpoint:"/mcp",stable:true,persistent:true});
 if(url.origin===pages&&url.pathname==="/api/token/rotate"&&input.method==="POST")return Response.json({ok:true,token:"rotated-project-token",endpoint:"/mcp",rotated:true,scenePreserved:true});
 if(url.origin===pages&&url.pathname==="/api/scene")return Response.json({ok:true,objects:[]});
 throw new Error("Unexpected upstream request: "+url);
};
try{
 const prm=await worker.fetch(new Request(gateway+"/.well-known/oauth-protected-resource"),env);
 assert.equal(prm.status,200);
 const protectedMetadata=await prm.json();
 assert.equal(protectedMetadata.resource,gateway+"/mcp");
 assert.deepEqual(protectedMetadata.authorization_servers,[gateway]);

 const as=await worker.fetch(new Request(gateway+"/.well-known/oauth-authorization-server"),env);
 const metadata=await as.json();
 assert.equal(metadata.issuer,gateway);
 assert.equal(metadata.authorization_endpoint,gateway+"/oauth/authorize");
 assert.equal(metadata.token_endpoint,gateway+"/oauth/token");
 assert.equal(metadata.registration_endpoint,gateway+"/oauth/register");

 const exchanged=await worker.fetch(new Request(gateway+"/oauth/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:"grant_type=authorization_code"}),env);
 assert.equal(exchanged.status,200);
 assert.equal((await exchanged.json()).access_token,token);
 assert.equal(statements.length,1,"OAuth access token hash is registered in D1");
 assert.match(statements[0].sql,/INSERT INTO mcp_access_tokens/);
 assert.equal(statements[0].values[1],projectId);

 const createToken=await worker.fetch(new Request(gateway+"/api/token",{method:"POST"}),env);
 assert.equal(createToken.status,200,"project token creation must reach the Cloudflare Pages Function, not Render");
 assert.equal((await createToken.json()).token,"test-project-token");
 const rotateToken=await worker.fetch(new Request(gateway+"/api/token/rotate",{method:"POST",headers:{authorization:"Bearer "+projectId}}),env);
 assert.equal(rotateToken.status,200,"project token rotation must reach the Cloudflare Pages Function, not Render");
 assert.equal((await rotateToken.json()).token,"rotated-project-token");
 const scene=await worker.fetch(new Request(gateway+"/api/scene",{headers:{authorization:"Bearer "+projectId}}),env);
 assert.equal(scene.status,200,"scene sync must reach the Cloudflare Pages Function");
 
 const mcp=await worker.fetch(new Request(gateway+"/mcp",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json","mcp-protocol-version":"2025-11-25"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/list"})}),env);
 assert.equal(mcp.status,200);
 assert.equal(forwardedAuthorization,"Bearer "+token,"Gateway forwards the bearer token to Pages MCP");
 assert.equal(mcp.headers.get("x-radinvfx-gateway"),"cloudflare-edge");
 assert.equal((await mcp.json()).result.tools[0].name,"probe");

 const projectToken="a".repeat(40)+"."+"b".repeat(43);
 const pathMcp=await worker.fetch(new Request(gateway+"/mcp/"+projectToken,{method:"POST",headers:{"content-type":"application/json","mcp-protocol-version":"2025-11-25"},body:JSON.stringify({jsonrpc:"2.0",id:2,method:"tools/list"})}),env);
 assert.equal(pathMcp.status,200,"MCP accepts a project token appended to the endpoint URL");
 assert.equal(forwardedAuthorization,"Bearer "+projectToken,"Gateway converts the URL token into an upstream Bearer credential");


 const revoked=await worker.fetch(new Request(gateway+"/oauth/revoke",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token}).toString()}),env);
 assert.equal(revoked.status,200);
 assert.equal(statements.length,2,"OAuth revoke removes the D1 access-token mapping");
 assert.match(statements[1].sql,/DELETE FROM mcp_access_tokens/);
 console.log("Cloudflare gateway tests passed: OAuth metadata rewrite, access-token registration, MCP bearer forwarding, token-in-path URL authentication and revocation.");
} finally {
 globalThis.fetch=originalFetch;
}
