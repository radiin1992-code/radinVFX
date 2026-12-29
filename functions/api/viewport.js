import { json, auth } from '../_shared/radin-auth.js';

const ensureSnapshotTable = db => db.prepare(\`CREATE TABLE IF NOT EXISTS viewport_snapshots (
  token_id TEXT PRIMARY KEY,
  image_data TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  captured_at INTEGER NOT NULL
)\`).run();

const ensureTable = db => db.prepare(\`CREATE TABLE IF NOT EXISTS viewport_captures (
  request_id TEXT PRIMARY KEY,
  token_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  image_data TEXT,
  mime_type TEXT,
  width INTEGER,
  height INTEGER,
  created_at INTEGER NOT NULL,
  completed_at INTEGER
)\`).run();

export async function onRequest({ request, env }) {
  const tokenId = await auth(request, env);
  if (!tokenId) return json({ error: 'Invalid or revoked MCP token' }, 401);
  const db = env.RADINVFX_DB;
  if (!db) return json({ error: 'Viewport capture storage is unavailable' }, 503);
  try {
    await ensureTable(db);
    await ensureSnapshotTable(db);
    if (request.method === 'GET') {
      try {
        const row = await db.prepare("SELECT request_id FROM viewport_captures WHERE token_id=? AND status='pending' AND created_at>? ORDER BY created_at ASC LIMIT 1").bind(tokenId, Date.now() - 30000).first();
        return json({ request: row ? { id: row.request_id, action: 'capture_viewport' } : null });
      } catch (error) {
        if (String(error?.message || error).toLowerCase().includes('no such table')) return json({ request: null });
        throw error;
      }
    }
    if (request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }
      const requestId = String(body.request_id || '');
      const imageData = String(body.image_data || '');
      const mimeType = String(body.mime_type || 'image/jpeg');
      const width = Math.trunc(Number(body.width));
      const height = Math.trunc(Number(body.height));
      if (!['image/jpeg', 'image/png'].includes(mimeType)) return json({ error: 'Unsupported image type' }, 415);
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 1920 || height > 1920) return json({ error: 'Invalid image dimensions' }, 400);
      if (imageData.length > 2200000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageData)) return json({ error: 'Image payload is invalid or too large' }, 413);
      if (body.snapshot === true) {
        const capturedAt = Date.now();
        await db.prepare("INSERT INTO viewport_snapshots(token_id,image_data,mime_type,width,height,captured_at) VALUES(?,?,?,?,?,?) ON CONFLICT(token_id) DO UPDATE SET image_data=excluded.image_data,mime_type=excluded.mime_type,width=excluded.width,height=excluded.height,captured_at=excluded.captured_at")
          .bind(tokenId, imageData, mimeType, width, height, capturedAt).run();
        return json({ ok: true, snapshot: true, captured_at: capturedAt });
      }
      if (!/^[0-9a-f-]{36}$/i.test(requestId)) return json({ error: 'Invalid capture request ID' }, 400);
      const result = await db.prepare(
        "UPDATE viewport_captures SET status='complete', image_data=?, mime_type=?, width=?, height=?, completed_at=? WHERE request_id=? AND token_id=? AND status='pending' AND created_at>?"
      ).bind(imageData, mimeType, width, height, Date.now(), requestId, tokenId, Date.now() - 30000).run();
      if (!result.meta?.changes) return json({ error: 'Capture request expired or already completed' }, 404);
      return json({ ok: true, request_id: requestId });
    }
    return json({ error: 'Method not allowed' }, 405, { allow: 'GET, POST' });
  } catch (error) {
    return json({ error: 'Viewport capture failed', detail: String(error?.message || error) }, 503);
  }
}
