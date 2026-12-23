const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function onRequest({ request, env, params }) {
  const secret = env.RADINVFX_STORAGE_KEY;
  if (!secret || request.headers.get("x-radin-storage-key") !== secret) return json({ error: "Unauthorized" }, 401);
  const id = String(params.id || "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) return json({ error: "Invalid project id" }, 400);
  const db = env.RADINVFX_DB;
  if (!db) return json({ error: "Storage binding unavailable" }, 503);
  const url = new URL(request.url);
  const versionId = url.searchParams.get("versionId");

  if (request.method === "GET" && versionId) {
    const row = await db.prepare("SELECT version_id, label, project_json, created_at FROM scene_versions WHERE token_id = ? AND version_id = ?")
      .bind(id, versionId).first();
    if (!row) return json({ error: "Version not found" }, 404);
    return json({ version: { id: row.version_id, label: row.label, createdAt: row.created_at }, project: JSON.parse(row.project_json) });
  }

  if (request.method === "GET") {
    const result = await db.prepare("SELECT version_id, label, created_at FROM scene_versions WHERE token_id = ? ORDER BY created_at DESC LIMIT 50")
      .bind(id).all();
    return json({ versions: (result.results || []).map(row => ({ id: row.version_id, label: row.label, createdAt: row.created_at })) });
  }

  if (request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const project = body.project;
    if (!project || typeof project !== "object" || !Array.isArray(project.objects) || project.objects.length > 2000) {
      return json({ error: "Invalid project snapshot" }, 400);
    }
    const encoded = JSON.stringify(project);
    if (encoded.length > 1800000) return json({ error: "Snapshot exceeds storage limit" }, 413);
    const label = String(body.label || "Manual checkpoint").trim().slice(0, 80) || "Manual checkpoint";
    const version = crypto.randomUUID();
    await db.prepare("INSERT INTO scene_versions(version_id, token_id, label, project_json) VALUES(?,?,?,?)")
      .bind(version, id, label, encoded).run();
    await db.prepare("DELETE FROM scene_versions WHERE token_id = ? AND version_id NOT IN (SELECT version_id FROM scene_versions WHERE token_id = ? ORDER BY created_at DESC LIMIT 50)")
      .bind(id, id).run();
    const row = await db.prepare("SELECT created_at FROM scene_versions WHERE version_id = ?").bind(version).first();
    return json({ ok: true, version: { id: version, label, createdAt: row?.created_at || new Date().toISOString() } }, 201);
  }

  if (request.method === "DELETE" && versionId) {
    const result = await db.prepare("DELETE FROM scene_versions WHERE token_id = ? AND version_id = ?")
      .bind(id, versionId).run();
    return json({ ok: true, deleted: !!result.meta?.changes });
  }

  if (request.method === "DELETE") {
    await db.prepare("DELETE FROM scene_versions WHERE token_id = ?").bind(id).run();
    return json({ ok: true, deleted: true });
  }

  return json({ error: "Method not allowed" }, 405);
}
