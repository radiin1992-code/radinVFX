export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const origin = "https://radinvfx-studio.onrender.com";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (incoming.pathname === "/" || incoming.pathname === "/gateway-health") {
      return Response.json({
        ok: true,
        service: "radinVFX Cloudflare MCP Gateway",
        origin: "Render",
        routes: ["/api/token", "/api/scene", "/mcp"],
        transport: "Streamable HTTP"
      }, { headers: corsHeaders() });
    }
    const target = new URL(incoming.pathname + incoming.search, origin);
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("X-Forwarded-Host", incoming.host);
    headers.set("X-Forwarded-Proto", "https");
    headers.set("X-RadinVFX-Gateway", "cloudflare");
    try {
      const init = { method: request.method, headers, redirect: "manual" };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const upstream = await fetch(new Request(target, init));
      const responseHeaders = new Headers(upstream.headers);
      for (const [key, value] of Object.entries(corsHeaders())) responseHeaders.set(key, value);
      responseHeaders.set("X-RadinVFX-Gateway", "cloudflare");
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      return Response.json({
        error: "radinVFX origin is temporarily unavailable",
        gateway: "cloudflare",
        detail: String(error?.message || error)
      }, { status: 502, headers: corsHeaders() });
    }
  }
};
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
    "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version, X-RadinVFX-Gateway",
    "Access-Control-Max-Age": "86400"
  };
}
