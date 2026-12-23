import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import { registerOAuthRoutes } from "../mcp/oauth.js";

const records = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  if (String(url).endsWith("/api/storage/oauth")) {
    const body = JSON.parse(options.body || "{}");
    const key = body.type + ":" + body.id;
    if (body.action === "put") { records.set(key, { value: body.value, expiresAt: body.expiresAt }); return Response.json({ ok: true }); }
    if (body.action === "get") {
      const row = records.get(key);
      if (!row || row.expiresAt <= Math.floor(Date.now() / 1000)) return Response.json({ value: null }, { status: 404 });
      return Response.json({ value: row.value, expiresAt: row.expiresAt });
    }
    if (body.action === "delete") { records.delete(key); return Response.json({ ok: true }); }
  }
  return realFetch(url, options);
};

const secret = "test-only-radinVFX-secret-that-is-long-enough";
const projectId = "project_token_id_12345678901234567890";
const sign = value => crypto.createHmac("sha256", secret).update(value).digest("base64url");
const tokenId = token => {
  const [id, signature, extra] = String(token || "").split(".");
  return !extra && id === projectId && signature === sign(id) ? id : null;
};
const tokenStatus = async token => ({ valid: tokenId(token) === projectId });
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
const oauth = registerOAuthRoutes(app, {
  storageUrl: "https://storage.example.test", storageKey: "test-storage-key",
  tokenStatus, tokenId, signToken: sign, tokenSecret: secret
});
const server = app.listen(0, "127.0.0.1");
const origin = await new Promise(resolve => server.once("listening", () => resolve("http://127.0.0.1:" + server.address().port)));
const call = (path, init) => fetch(origin + path, { redirect: "manual", ...init });
try {
  const prm = await call("/.well-known/oauth-protected-resource");
  assert.equal(prm.status, 200);
  assert.equal((await prm.json()).resource, "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp");

  const metadata = await call("/.well-known/oauth-authorization-server");
  const meta = await metadata.json();
  assert.equal(meta.authorization_endpoint, "https://radinvfx-studio.onrender.com/oauth/authorize");
  assert.equal(meta.token_endpoint_auth_methods_supported[0], "none");

  const registration = await call("/oauth/register", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "OAuth test client", redirect_uris: ["https://chatgpt.com/oauth/callback"] })
  });
  assert.equal(registration.status, 201);
  const client = await registration.json();

  const verifier = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-._~";
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    response_type: "code", client_id: client.client_id,
    redirect_uri: client.redirect_uris[0], state: "state-123",
    code_challenge: challenge, code_challenge_method: "S256",
    resource: "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp", scope: "mcp:tools offline_access"
  });
  const authorize = await call("/oauth/authorize?" + query);
  assert.equal(authorize.status, 200);
  const page = await authorize.text();
  const requestId = page.match(/name="request_id" value="([^"]+)"/)?.[1];
  assert.ok(requestId, "authorization form contains one-time request ID");

  const projectToken = projectId + "." + sign(projectId);
  const approved = await call("/oauth/authorize", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ request_id: requestId, project_token: projectToken })
  });
  assert.equal(approved.status, 302);
  const callback = new URL(approved.headers.get("location"));
  assert.equal(callback.searchParams.get("state"), "state-123");
  const code = callback.searchParams.get("code");
  assert.ok(code);

  const exchanged = await call("/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code, client_id: client.client_id,
      redirect_uri: client.redirect_uris[0], code_verifier: verifier,
      resource: "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp"
    })
  });
  assert.equal(exchanged.status, 200);
  const tokens = await exchanged.json();
  assert.equal(tokens.token_type, "Bearer");
  assert.ok(tokens.refresh_token);
  assert.equal(oauth.verifyAccess(tokens.access_token).sub, projectId);

  const replay = await call("/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code, client_id: client.client_id,
      redirect_uri: client.redirect_uris[0], code_verifier: verifier,
      resource: "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp"
    })
  });
  assert.equal(replay.status, 400, "authorization codes are single use");

  const refreshed = await call("/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: client.client_id, resource: "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp" })
  });
  assert.equal(refreshed.status, 200);
  const nextTokens = await refreshed.json();
  assert.ok(nextTokens.access_token);
  assert.notEqual(nextTokens.refresh_token, tokens.refresh_token);
  assert.equal(oauth.verifyAccess(nextTokens.access_token).sub, projectId);

  const reusedRefresh = await call("/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: client.client_id })
  });
  assert.equal(reusedRefresh.status, 400, "refresh tokens rotate after use");
  console.log("OAuth MCP tests passed");
} finally {
  server.close();
  globalThis.fetch = realFetch;
}
