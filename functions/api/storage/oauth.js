const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

const allowedTypes = new Set(["client", "request", "code", "refresh"]);
const validId = value => typeof value === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(value);

export async function onRequest({ request, env }) {
  const secret = env.RADINVFX_STORAGE_KEY;
  if (!secret || request.headers.get("x-radin-storage-key") !== secret) return json({ error: "Unauthorized" }, 401);
  const db = env.RADINVFX_DB;
  if (!db) return json({ error: "Storage binding unavailable" }, 503);

  await db.prepare("CREATE TABLE IF NOT EXISTS oauth_records (record_id TEXT PRIMARY KEY, record_type TEXT NOT NULL, record_json TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()))").run();

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const action = body?.action;
  const id = body?.id;
  const type = body?.type;
  if (!validId(id) || !allowedTypes.has(type)) return json({ error: "Invalid record identity" }, 400);

  if (action === "put") {
    if (!body.value || typeof body.value !== "object" || Array.isArray(body.value)) return json({ error: "Invalid record" }, 400);
    const expiresAt = Number(body.expiresAt);
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000) || expiresAt > Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 90) {
      return json({ error: "Invalid record expiry" }, 400);
    }
    const encoded = JSON.stringify(body.value);
    if (encoded.length > 12000) return json({ error: "Record too large" }, 413);
    await db.prepare("INSERT INTO oauth_records(record_id,record_type,record_json,expires_at) VALUES(?,?,?,?) ON CONFLICT(record_id) DO UPDATE SET record_type=excluded.record_type,record_json=excluded.record_json,expires_at=excluded.expires_at")
      .bind(id, type, encoded, expiresAt).run();
    return json({ ok: true });
  }

  if (action === "get") {
    const row = await db.prepare("SELECT record_type,record_json,expires_at FROM oauth_records WHERE record_id=?").bind(id).first();
    if (!row || row.record_type !== type || row.expires_at <= Math.floor(Date.now() / 1000)) {
      if (row) await db.prepare("DELETE FROM oauth_records WHERE record_id=?").bind(id).run();
      return json({ value: null }, 404);
    }
    return json({ value: JSON.parse(row.record_json), expiresAt: row.expires_at });
  }

  if (action === "delete") {
    await db.prepare("DELETE FROM oauth_records WHERE record_id=? AND record_type=?").bind(id, type).run();
    return json({ ok: true });
  }

  return json({ error: "Unknown action" }, 400);
}
