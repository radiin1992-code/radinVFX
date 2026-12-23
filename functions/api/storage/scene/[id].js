const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function onRequest({ request, env, params }) {
  const secret = env.RADINVFX_STORAGE_KEY;
  if (!secret || request.headers.get("x-radin-storage-key") !== secret) {
    return json({ error: "Unauthorized" }, 401);
  }

  const id = String(params.id || "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) return json({ error: "Invalid project id" }, 400);
  if (!env.RADINVFX_DB) return json({ error: "Storage binding unavailable" }, 503);

  if (request.method === "GET") {
    const row = await env.RADINVFX_DB
      .prepare("SELECT scene_json, updated_at FROM scenes WHERE token_id = ?")
      .bind(id).first();
    return json({
      objects: row ? JSON.parse(row.scene_json) : [],
      updatedAt: row?.updated_at || null
    });
  }

  if (request.method === "PUT") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (!Array.isArray(body.objects) || body.objects.length > 2000) {
      return json({ error: "Invalid scene" }, 400);
    }
    const encoded = JSON.stringify(body.objects);
    if (encoded.length > 1800000) return json({ error: "Scene exceeds storage limit" }, 413);

    await env.RADINVFX_DB.prepare(
      "INSERT INTO scenes(token_id, scene_json, updated_at) VALUES(?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) " +
      "ON CONFLICT(token_id) DO UPDATE SET scene_json=excluded.scene_json, updated_at=excluded.updated_at"
    ).bind(id, encoded).run();

    return json({ ok: true, count: body.objects.length });
  }

  if (request.method === "DELETE") {
    await env.RADINVFX_DB.prepare("DELETE FROM scenes WHERE token_id = ?").bind(id).run();
    return json({ ok: true, deleted: true });
  }

  return json({ error: "Method not allowed" }, 405);
}
