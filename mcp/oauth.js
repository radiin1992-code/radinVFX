import crypto from "node:crypto";

const ISSUER = "https://radinvfx-studio.onrender.com";
const RESOURCE = "https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp";
const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 60 * 60 * 24 * 30;
const CODE_TTL = 300;
const b64 = value => Buffer.from(value).toString("base64url");
const sha = value => crypto.createHash("sha256").update(value).digest("base64url");
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const page = (title, body, status = 200) => ({
  status,
  type: "html",
  body: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} · radinVFX</title><style>body{margin:0;background:#101018;color:#f5f2ff;font:16px system-ui;display:grid;min-height:100vh;place-items:center}.card{width:min(440px,calc(100% - 36px));box-sizing:border-box;background:#1a1925;border:1px solid #39334d;border-radius:18px;padding:26px}h1{font-size:22px;margin:0 0 12px}p{color:#c3bdd4;line-height:1.55}label{display:block;margin:20px 0 8px}input{box-sizing:border-box;width:100%;padding:14px;border-radius:10px;border:1px solid #514968;background:#11101a;color:white}button{width:100%;padding:14px;border:0;border-radius:10px;background:#a78bfa;color:#171222;font-weight:700;margin-top:16px}small{color:#a7a0b7}</style><main class="card"><h1>${escapeHtml(title)}</h1>${body}</main></html>`
});
const html = (res, title, body, status = 200) => {
  const result = page(title, body, status);
  return res.status(result.status).type("html").send(result.body);
};

export function registerOAuthRoutes(app, { storageUrl, storageKey, tokenStatus, tokenId, signToken, tokenSecret }) {
  const base = String(storageUrl || "").replace(/\/+$/, "");
  async function record(action, type, id, value, expiresAt) {
    if (!base || !storageKey) throw new Error("OAuth durable storage is not configured");
    const response = await fetch(base + "/api/storage/oauth", {
      method: "POST",
      headers: { "content-type": "application/json", "x-radin-storage-key": storageKey },
      body: JSON.stringify({ action, type, id, ...(value ? { value } : {}), ...(expiresAt ? { expiresAt } : {}) }),
      signal: AbortSignal.timeout(12000)
    });
    if (action === "get" && response.status === 404) return null;
    if (!response.ok) throw new Error("OAuth storage HTTP " + response.status);
    const data = await response.json();
    return action === "get" ? data.value : data;
  }
  const id = () => crypto.randomBytes(32).toString("base64url");
  const sign = input => crypto.createHmac("sha256", tokenSecret).update(input).digest("base64url");
  const issueAccess = (projectId, resource, scope) => {
    const now = Math.floor(Date.now() / 1000);
    const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = b64(JSON.stringify({
      iss: ISSUER, sub: projectId, aud: resource, iat: now, exp: now + ACCESS_TTL,
      jti: id(), scope, token_use: "access"
    }));
    const unsigned = head + "." + payload;
    return { token: unsigned + "." + sign(unsigned), expiresIn: ACCESS_TTL };
  };
  function verifyAccess(value) {
    if (typeof value !== "string") return null;
    const parts = value.split(".");
    if (parts.length !== 3) return null;
    const unsigned = parts[0] + "." + parts[1];
    if (!safeEqual(parts[2], sign(unsigned))) return null;
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      const now = Math.floor(Date.now() / 1000);
      if (payload.iss !== ISSUER || payload.aud !== RESOURCE || payload.token_use !== "access" ||
          !Number.isInteger(payload.exp) || payload.exp <= now || !/^[A-Za-z0-9_-]{20,80}$/.test(payload.sub || "") ||
          !String(payload.scope || "").split(" ").includes("mcp:tools")) return null;
      return payload;
    } catch { return null; }
  }

  const metadata = {
    issuer: ISSUER,
    authorization_endpoint: ISSUER + "/oauth/authorize",
    token_endpoint: ISSUER + "/oauth/token",
    registration_endpoint: ISSUER + "/oauth/register",
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["mcp:tools", "offline_access"],
    client_id_metadata_document_supported: false,\n    authorization_response_iss_parameter_supported: true,\n    resource_parameter_supported: true
  };
  const protectedMetadata = {
    resource: RESOURCE,
    authorization_servers: [ISSUER],
    scopes_supported: ["mcp:tools"],
    bearer_methods_supported: ["header"]
  };
  app.get("/.well-known/oauth-protected-resource", (_q, r) => r.json(protectedMetadata));
  app.get("/.well-known/oauth-protected-resource/mcp", (_q, r) => r.json(protectedMetadata));
  app.get("/.well-known/oauth-authorization-server", (_q, r) => r.json(metadata));
  app.get("/.well-known/openid-configuration", (_q, r) => r.json(metadata));

  app.post("/oauth/register", async (q, r) => {
    try {
      const body = q.body || {};
      const redirects = body.redirect_uris;
      if (!Array.isArray(redirects) || redirects.length < 1 || redirects.length > 10 ||
          redirects.some(uri => {
            try {
              const u = new URL(uri);
              return !(u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)));
            } catch { return true; }
          })) return r.status(400).json({ error: "invalid_redirect_uri" });
      if (body.grant_types && body.grant_types.some(x => !["authorization_code", "refresh_token"].includes(x))) return r.status(400).json({ error: "invalid_client_metadata" });
      if (body.response_types && body.response_types.some(x => x !== "code")) return r.status(400).json({ error: "invalid_client_metadata" });
      const clientId = "rvfx_" + id();
      const client = {
        client_id: clientId, client_name: String(body.client_name || "MCP client").slice(0, 100),
        redirect_uris: redirects, grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"], token_endpoint_auth_method: "none",
        scope: "mcp:tools offline_access", client_id_issued_at: Math.floor(Date.now() / 1000)
      };
      await record("put", "client", clientId, client, Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365);
      return r.status(201).json(client);
    } catch (e) { return r.status(503).json({ error: "server_error", error_description: e.message }); }
  });

  app.get("/oauth/authorize", async (q, r) => {
    try {
      const { response_type, client_id, redirect_uri, state, code_challenge, code_challenge_method, resource } = q.query;
      if (response_type !== "code" || !client_id || !redirect_uri || !state ||
          !code_challenge || code_challenge_method !== "S256" || resource !== RESOURCE) {
        return r.status(400).send("Invalid OAuth authorization request. PKCE S256 and the MCP resource are required.");
      }
      const client = await record("get", "client", String(client_id));
      if (!client || !client.redirect_uris.includes(String(redirect_uri))) return r.status(400).send("Unknown client or redirect URI.");
      if (!/^[A-Za-z0-9_-]{43,128}$/.test(String(code_challenge))) return r.status(400).send("Invalid PKCE challenge.");
      const requestId = id();
      const authRequest = {
        clientId: String(client_id), redirectUri: String(redirect_uri), state: String(state).slice(0, 500),
        challenge: String(code_challenge), resource: RESOURCE,
        scope: String(q.query.scope || "mcp:tools offline_access").split(" ").filter(s => ["mcp:tools", "offline_access"].includes(s)).join(" ")
      };
      if (!authRequest.scope.split(" ").includes("mcp:tools")) return r.status(400).send("The mcp:tools scope is required.");
      await record("put", "request", requestId, authRequest, Math.floor(Date.now() / 1000) + CODE_TTL);
      return html(r, "Authorize radinVFX", `<p><b>${escapeHtml(client.client_name)}</b> is requesting access to your radinVFX project and its MCP tools.</p><p>Server: <small>${RESOURCE}</small><br>Permission: <small>read and modify the selected project scene</small></p><form method="post" action="/oauth/authorize"><input type="hidden" name="request_id" value="${requestId}"><label for="project_token">Your radinVFX project token</label><input id="project_token" name="project_token" type="password" autocomplete="off" required placeholder="Paste the project token from radinVFX"><button type="submit">Authorize this connection</button></form><p><small>The token is checked on the server and is not sent to ChatGPT. You can revoke it from radinVFX.</small></p>`);
    } catch (e) { return r.status(503).send("Authorization service unavailable: " + escapeHtml(e.message)); }
  });

  app.post("/oauth/authorize", async (q, r) => {
    try {
      const requestId = String(q.body?.request_id || "");
      const projectToken = String(q.body?.project_token || "");
      if (!/^[A-Za-z0-9_-]{40,100}$/.test(requestId) || projectToken.length > 300) return r.status(400).send("Invalid authorization request.");
      const authRequest = await record("get", "request", requestId);
      if (!authRequest) return r.status(400).send("This authorization request expired. Start the connection again.");
      const projectId = tokenId(projectToken);
      const status = await tokenStatus(projectToken);
      if (!projectId || !status.valid) return html(r, "Project token rejected", '<p>The project token is invalid or has been revoked. Return to radinVFX, copy the current project token, and try again.</p>', 401);
      const code = id();
      await record("put", "code", code, {
        projectId, clientId: authRequest.clientId, redirectUri: authRequest.redirectUri,
        challenge: authRequest.challenge, resource: authRequest.resource, scope: authRequest.scope
      }, Math.floor(Date.now() / 1000) + CODE_TTL);
      await record("delete", "request", requestId);
      const target = new URL(authRequest.redirectUri);
      target.searchParams.set("code", code);
      target.searchParams.set("state", authRequest.state);\n      target.searchParams.set("iss", ISSUER);
      return r.redirect(302, target.toString());
    } catch (e) { return r.status(503).send("Could not complete authorization: " + escapeHtml(e.message)); }
  });

  app.post("/oauth/token", async (q, r) => {
    try {
      const body = q.body || {};
      if (body.grant_type === "authorization_code") {
        const code = String(body.code || "");
        const clientId = String(body.client_id || "");
        const redirectUri = String(body.redirect_uri || "");
        const verifier = String(body.code_verifier || "");
        if (!/^[A-Za-z0-9_-]{40,100}$/.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return r.status(400).json({ error: "invalid_grant" });
        const grant = await record("get", "code", code);
        if (!grant || grant.clientId !== clientId || grant.redirectUri !== redirectUri || body.resource !== grant.resource ||
            sha(verifier) !== grant.challenge) return r.status(400).json({ error: "invalid_grant" });
        await record("delete", "code", code);
        const projectToken = grant.projectId + "." + signToken(grant.projectId);
        const state = await tokenStatus(projectToken);
        if (!state.valid) return r.status(400).json({ error: "invalid_grant" });
        const access = issueAccess(grant.projectId, grant.resource, grant.scope);
        const refresh = id();
        await record("put", "refresh", sha(refresh), {
          projectId: grant.projectId, clientId, resource: grant.resource, scope: grant.scope
        }, Math.floor(Date.now() / 1000) + REFRESH_TTL);
        return r.json({ access_token: access.token, token_type: "Bearer", expires_in: access.expiresIn, refresh_token: refresh, scope: grant.scope });
      }
      if (body.grant_type === "refresh_token") {
        const refresh = String(body.refresh_token || "");
        if (refresh.length < 40 || refresh.length > 100) return r.status(400).json({ error: "invalid_grant" });
        const key = sha(refresh);
        const grant = await record("get", "refresh", key);
        if (!grant || grant.clientId !== String(body.client_id || "") || (body.resource && body.resource !== grant.resource)) return r.status(400).json({ error: "invalid_grant" });
        await record("delete", "refresh", key);
        const projectToken = grant.projectId + "." + signToken(grant.projectId);
        const state = await tokenStatus(projectToken);
        if (!state.valid) return r.status(400).json({ error: "invalid_grant" });
        const access = issueAccess(grant.projectId, grant.resource, grant.scope);
        const nextRefresh = id();
        await record("put", "refresh", sha(nextRefresh), {
          projectId: grant.projectId, clientId: grant.clientId, resource: grant.resource, scope: grant.scope
        }, Math.floor(Date.now() / 1000) + REFRESH_TTL);
        return r.json({ access_token: access.token, token_type: "Bearer", expires_in: access.expiresIn, refresh_token: nextRefresh, scope: grant.scope });
      }
      return r.status(400).json({ error: "unsupported_grant_type" });
    } catch (e) { return r.status(503).json({ error: "server_error", error_description: e.message }); }
  });

  app.post("/oauth/revoke", async (q, r) => {
    try {
      const token = String(q.body?.token || "");
      if (token.length > 100) {
        await record("delete", "refresh", sha(token));
      }
      return r.status(200).send("");
    } catch { return r.status(200).send(""); }
  });

  return { verifyAccess, issuer: ISSUER, resource: RESOURCE };
}
