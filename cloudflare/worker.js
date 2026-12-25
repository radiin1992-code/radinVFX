const PAGES_ORIGIN = "https://radinvfx-studio.pages.dev";
const RENDER_ORIGIN = "https://radinvfx-studio.onrender.com";
const GATEWAY_ORIGIN = "https://radinvfx-mcp-gateway.radiin1992.workers.dev";
const MCP_RESOURCE = GATEWAY_ORIGIN + "/mcp";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Origin, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
    "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version, X-RadinVFX-Gateway",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function decorateHeaders(source, noStore = true) {
  const headers = new Headers(source || {});
  for (const [key, value] of Object.entries(corsHeaders())) headers.set(key, value);
  headers.set("X-RadinVFX-Gateway", "cloudflare-edge");
  if (noStore) headers.set("Cache-Control", "no-store");
  return headers;
}
async function probe(url, init = {}) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: "follow", ...init });
    let body = null;
    if ((response.headers.get("content-type") || "").includes("application/json")) body = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, body };
  } catch (error) {
    return { ok: false, status: 0, error: String(error?.message || error) };
  }
}
function decodeJwtPayload(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    let encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    encoded += "=".repeat((4 - encoded.length % 4) % 4);
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
async function hashToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  let binary = "";
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function storeOAuthAccessToken(env, token) {
  const claims = decodeJwtPayload(token);
  const now = Math.floor(Date.now() / 1000);
  if (!claims || claims.iss !== RENDER_ORIGIN || claims.aud !== MCP_RESOURCE ||
      claims.token_use !== "access" || !Number.isInteger(claims.exp) || claims.exp <= now ||
      !/^[A-Za-z0-9_-]{20,80}$/.test(claims.sub || "") ||
      !String(claims.scope || "").split(" ").includes("mcp:tools")) {
    throw new Error("OAuth access token claims were not valid for radinVFX MCP");
  }
  const digest = await hashToken(token);
  await env.RADINVFX_DB.prepare(
    "INSERT INTO mcp_access_tokens(token_hash,token_id,expires_at) VALUES(?,?,?) " +
    "ON CONFLICT(token_hash) DO UPDATE SET token_id=excluded.token_id,expires_at=excluded.expires_at"
  ).bind(digest, claims.sub, claims.exp).run();
}
function routesToRender(path) {
  return path.startsWith("/oauth/") || path.startsWith("/.well-known/") ||
    path === "/health" ||
    path === "/api/token" || path.startsWith("/api/token/") ||
    path === "/api/scene" || path.startsWith("/api/scene/") ||
    path === "/api/versions" || path.startsWith("/api/versions/");
}
async function proxyToPagesMcp(request) {
  const incoming = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", "https");
  headers.set("X-RadinVFX-Gateway", "cloudflare-edge");
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") { init.body = request.body; init.duplex = "half"; }
  try {
    const upstream = await fetch(new Request(PAGES_ORIGIN + "/mcp", init));
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: decorateHeaders(upstream.headers, true)
    });
  } catch {
    return Response.json({ error: "Cloudflare MCP tool service is temporarily unavailable" }, {
      status: 502,
      headers: decorateHeaders({}, true)
    });
  }
}
async function oauthRequest(request, path, env) {
  const incoming = new URL(request.url);
  const target = new URL(path + incoming.search, RENDER_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", "https");
  headers.set("X-RadinVFX-Gateway", "cloudflare-edge");
  let revokeToken = null;
  let requestBody = request.body;
  if (path === "/oauth/revoke" && request.method === "POST") {
    try {
      const raw = await request.text();
      requestBody = raw;
      if ((request.headers.get("content-type") || "").includes("application/json")) revokeToken = JSON.parse(raw).token || null;
      else revokeToken = new URLSearchParams(raw).get("token");
    } catch {}
  }
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD" && requestBody !== null) {
    init.body = requestBody;
    if (typeof requestBody !== "string") init.duplex = "half";
  }
  const upstream = await fetch(new Request(target, init));
  const responseHeaders = decorateHeaders(upstream.headers, true);

  if (path === "/.well-known/oauth-protected-resource" ||
      path === "/.well-known/oauth-protected-resource/mcp") {
    const data = await upstream.clone().json().catch(() => null);
    if (data && upstream.ok) {
      data.resource = MCP_RESOURCE;
      data.authorization_servers = [GATEWAY_ORIGIN];
      data.bearer_methods_supported = ["header"];
      responseHeaders.delete("content-length");
      return Response.json(data, { status: upstream.status, headers: responseHeaders });
    }
  }
  if (path === "/.well-known/oauth-authorization-server" ||
      path === "/.well-known/openid-configuration") {
    const data = await upstream.clone().json().catch(() => null);
    if (data && upstream.ok) {
      data.issuer = GATEWAY_ORIGIN;
      data.authorization_endpoint = GATEWAY_ORIGIN + "/oauth/authorize";
      data.token_endpoint = GATEWAY_ORIGIN + "/oauth/token";
      data.registration_endpoint = GATEWAY_ORIGIN + "/oauth/register";
      responseHeaders.delete("content-length");
      return Response.json(data, { status: upstream.status, headers: responseHeaders });
    }
  }
  if (path === "/oauth/authorize" && upstream.status >= 300 && upstream.status < 400) {
    const location = upstream.headers.get("location");
    if (location) {
      try {
        const redirected = new URL(location, RENDER_ORIGIN);
        if (redirected.searchParams.has("iss")) redirected.searchParams.set("iss", GATEWAY_ORIGIN);
        responseHeaders.set("Location", redirected.toString());
      } catch {}
    }
  }
  if (path === "/oauth/token" && request.method === "POST" && upstream.ok) {
    const data = await upstream.clone().json().catch(() => null);
    if (data?.access_token) {
      try {
        await storeOAuthAccessToken(env, data.access_token);
      } catch {
        return Response.json({ error: "Could not register the OAuth access token with Cloudflare MCP storage" }, {
          status: 503,
          headers: decorateHeaders({}, true)
        });
      }
    }
  }
  if (path === "/oauth/revoke" && upstream.ok && revokeToken && revokeToken.split(".").length === 3) {
    try {
      const digest = await hashToken(revokeToken);
      await env.RADINVFX_DB.prepare("DELETE FROM mcp_access_tokens WHERE token_hash=?").bind(digest).run();
    } catch {}
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}
export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const path = incoming.pathname;
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: decorateHeaders({}, false) });
    }
    if (path === "/" || path === "/gateway-health") {
      const [pages, mcp, renderHealth, protectedResource, authServer] = await Promise.all([
        probe(PAGES_ORIGIN + "/"),
        probe(PAGES_ORIGIN + "/mcp", { method: "OPTIONS" }),
        probe(RENDER_ORIGIN + "/health"),
        probe(RENDER_ORIGIN + "/.well-known/oauth-protected-resource"),
        probe(RENDER_ORIGIN + "/.well-known/oauth-authorization-server")
      ]);
      let d1 = false;
      try {
        const row = await env.RADINVFX_DB.prepare("SELECT 1 AS ok").first();
        d1 = row?.ok === 1;
      } catch {}
      const ready = pages.ok && mcp.ok && renderHealth.ok && protectedResource.ok && authServer.ok && d1;
      return Response.json({
        ok: ready,
        gateway: "online",
        origin: ready ? "online" : "checking",
        service: "radinVFX Cloudflare MCP Gateway",
        transport: "Streamable HTTP compatible JSON-RPC",
        routes: {
          mcp: "/mcp",
          oauth: "/oauth/*",
          protectedResourceMetadata: "/.well-known/oauth-protected-resource",
          authorizationServerMetadata: "/.well-known/oauth-authorization-server",
          token: "/api/token",
          scene: "/api/scene",
          versions: "/api/versions"
        },
        pages: { status: pages.status, online: pages.ok },
        mcpBackend: { status: mcp.status, online: mcp.ok, provider: "Cloudflare Pages + D1" },
        oauthBackend: { status: renderHealth.status, online: renderHealth.ok, provider: "OAuth authorization service" },
        storage: { online: d1, provider: "Cloudflare D1" },
        checkedAt: new Date().toISOString()
      }, { status: ready ? 200 : 503, headers: decorateHeaders({}, true) });
    }
    if (path === "/mcp" || path.startsWith("/mcp/")) {
      // Token-in-path support for MCP clients that only accept a URL.
      // The token is forwarded as a Bearer credential; upstream always receives /mcp.
      const pathToken = path.startsWith("/mcp/") ? decodeURIComponent(path.slice(5)) : "";
      if (pathToken) {
        if (pathToken.includes("/") || pathToken.length > 4096) {
          return Response.json({ error: "Invalid MCP credential path" }, { status: 400, headers: decorateHeaders({}, true) });
        }
        const headers = new Headers(request.headers);
        if (!headers.has("authorization")) headers.set("Authorization", "Bearer " + pathToken);
        return proxyToPagesMcp(new Request(request, { headers }));
      }
      return proxyToPagesMcp(request);
    }
    if (routesToRender(path)) {
      try {
        return await oauthRequest(request, path, env);
      } catch {
        return Response.json({ error: "Upstream authorization service is temporarily unavailable" }, {
          status: 502,
          headers: decorateHeaders({}, true)
        });
      }
    }
    const target = new URL(path + incoming.search, PAGES_ORIGIN);
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("X-Forwarded-Host", incoming.host);
    headers.set("X-Forwarded-Proto", "https");
    headers.set("X-RadinVFX-Gateway", "cloudflare-edge");
    try {
      const init = { method: request.method, headers, redirect: "manual" };
      if (request.method !== "GET" && request.method !== "HEAD") { init.body = request.body; init.duplex = "half"; }
      const upstream = await fetch(new Request(target, init));
      const dynamic = path.startsWith("/api/") || path.startsWith("/oauth/") || path.startsWith("/.well-known/");
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: decorateHeaders(upstream.headers, dynamic)
      });
    } catch {
      return Response.json({ error: "Cloudflare Pages service is temporarily unavailable" }, {
        status: 502,
        headers: decorateHeaders({}, true)
      });
    }
  }
};