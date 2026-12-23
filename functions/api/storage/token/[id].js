const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function onRequest({ request, env, params }) {
  const secret = env.RADINVFX_STORAGE_KEY;
  if (!secret || request.headers.get("x-radin-storage-key") !== secret) return json({ error: "Unauthorized" }, 401);
  const id = String(params.id || "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) return json({ error: "Invalid token id" }, 400);
  const db = env.RADINVFX_DB;
  if (!db) return json({ error: "Storage binding unavailable" }, 503);

  if (request.method === "GET") {
    const row = await db.prepare("SELECT token_id FROM revoked_tokens WHERE token_id = ?").bind(id).first();
    return json({ revoked: !!row });
  }

  if (request.method === "DELETE") {
    await db.prepare("INSERT OR IGNORE INTO revoked_tokens(token_id) VALUES(?)").bind(id).run();
    return json({ ok: true, revoked: true });
  }

  return json({ error: "Method not allowed" }, 405);
}
