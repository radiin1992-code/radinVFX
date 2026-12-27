import { json, auth } from "../_shared/radin-auth.js";

const MAX_SCENE_BYTES = 2 * 1024 * 1024;
const MAX_SCENE_OBJECTS = 2000;

export async function onRequest({ request, env }) {
  const tokenId = await auth(request, env);
  if (!tokenId) return json({ error: "Invalid or revoked token" }, 401);

  if (request.method === "GET") {
    const row = await env.RADINVFX_DB.prepare(
      "SELECT scene_json FROM scenes WHERE token_id=?"
    ).bind(tokenId).first();

    let objects = [];
    try {
      const parsed = JSON.parse(row?.scene_json || "[]");
      if (Array.isArray(parsed)) objects = parsed;
    } catch {
      return json({ error: "Stored scene data is invalid" }, 500);
    }
    return json({ objects });
  }

  if (request.method !== "PUT") {
    return json({ error: "Method not allowed" }, 405);
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_SCENE_BYTES) {
    return json({ error: "Scene payload exceeds the 2 MiB limit" }, 413);
  }

  let raw;
  try {
    raw = await request.text();
  } catch {
    return json({ error: "Could not read scene payload" }, 400);
  }

  if (new TextEncoder().encode(raw).byteLength > MAX_SCENE_BYTES) {
    return json({ error: "Scene payload exceeds the 2 MiB limit" }, 413);
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (!body || !Array.isArray(body.objects) || body.objects.length > MAX_SCENE_OBJECTS) {
    return json({ error: "Invalid scene: expected at most 2000 objects" }, 400);
  }
  if (body.objects.some(object =>
    object === null || typeof object !== "object" || Array.isArray(object)
  )) {
    return json({ error: "Invalid scene: every scene object must be a JSON object" }, 400);
  }

  await env.RADINVFX_DB.prepare(
    "INSERT INTO scenes(token_id,scene_json) VALUES(?,?) " +
    "ON CONFLICT(token_id) DO UPDATE SET scene_json=excluded.scene_json," +
    "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
  ).bind(tokenId, JSON.stringify(body.objects)).run();

  return json({ ok: true, count: body.objects.length, persisted: true });
}
