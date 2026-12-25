const PAGES_ORIGIN = "https://radinvfx-studio.pages.dev";
const MCP_ORIGIN = "https://radinvfx-studio.onrender.com";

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

async function probe(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: "follow" });
    let body = null;
    if ((response.headers.get("content-type") || "").includes("application/json")) {
      body = await response.json().catch(() => null);
    }
    return { ok: response.ok, status: response.status, body };
  } catch (error) {
    return { ok: false, status: 0, error: String(error?.message || error) };
  }
}

function routesToMcpBackend(path) {
  return path === "/mcp" || path.startsWith("/mcp/") ||
    path.startsWith("/oauth/") || path.startsWith("/.well-known/") ||
    path === "/health" || path.startsWith("/api/token") ||
    path.startsWith("/api/scene") || path.startsWith("/api/versions");
}

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const path = incoming.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === "/" || path === "/gateway-health") {
      const [pages, mcp, protectedResource, authServer] = await Promise.all([
        probe(PAGES_ORIGIN + "/"),
        probe(MCP_ORIGIN + "/health"),
        probe(MCP_ORIGIN + "/.well-known/oauth-protected-resource"),
        probe(MCP_ORIGIN + "/.well-known/oauth-authorization-server")
      ]);
      const ready = pages.ok && mcp.ok && mcp.body?.ok === true &&
        protectedResource.ok && authServer.ok;

      return Response.json({
        ok: ready,
        gateway: "online",
        origin: ready ? "online" : "checking",
        service: "radinVFX Cloudflare MCP Gateway",
        transport: "Streamable HTTP",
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
        mcpBackend: {
          status: mcp.status,
          online: mcp.ok,
          persistentStorage: mcp.body?.persistentStorage ?? null
        },
        oauth: {
          protectedResourceMetadata: { status: protectedResource.status, online: protectedResource.ok },
          authorizationServerMetadata: { status: authServer.status, online: authServer.ok }
        },
        checkedAt: new Date().toISOString()
      }, {
        status: ready ? 200 : 503,
        headers: { ...corsHeaders(), "Cache-Control": "no-store" }
      });
    }

    const useMcpBackend = routesToMcpBackend(path);
    const origin = useMcpBackend ? MCP_ORIGIN : PAGES_ORIGIN;
    const target = new URL(path + incoming.search, origin);
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("X-Forwarded-Host", incoming.host);
    headers.set("X-Forwarded-Proto", "https");
    headers.set("X-RadinVFX-Gateway", "cloudflare-edge");

    try {
      const init = { method: request.method, headers, redirect: "manual" };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const upstream = await fetch(new Request(target, init));
      const responseHeaders = new Headers(upstream.headers);
      for (const [key, value] of Object.entries(corsHeaders())) responseHeaders.set(key, value);
      responseHeaders.set("X-RadinVFX-Gateway", "cloudflare-edge");
      if (useMcpBackend || path.startsWith("/api/") || path.startsWith("/oauth/") || path.startsWith("/.well-known/")) {
        responseHeaders.set("Cache-Control", "no-store");
      }
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      return Response.json({
        error: "Upstream service is temporarily unavailable",
        gateway: "cloudflare-edge",
        backend: useMcpBackend ? "render-mcp" : "cloudflare-pages",
        detail: String(error?.message || error)
      }, {
        status: 502,
        headers: { ...corsHeaders(), "Cache-Control": "no-store" }
      });
    }
  }
};