import { json, auth } from "../../_shared/radin-auth.js";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_CLIPS = 100;
const MAX_TRACKS_PER_CLIP = 256;
const MAX_KEYS_PER_TRACK = 10000;

function validJsonValue(value, depth = 0) {
  if (depth > 10) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return value.length <= 10000;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 10000 && value.every(item => validJsonValue(item, depth + 1));
  if (typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length <= 256 && entries.every(([key, item]) => key.length <= 120 && validJsonValue(item, depth + 1));
  }
  return false;
}

function validateClips(clips) {
  if (!Array.isArray(clips) || clips.length > MAX_CLIPS) return "Expected at most 100 animation clips";
  const ids = new Set();
  for (const clip of clips) {
    if (!clip || typeof clip !== "object" || Array.isArray(clip) || typeof clip.id !== "string" || !clip.id || clip.id.length > 128) return "Every clip must have a valid id";
    if (ids.has(clip.id)) return "Animation clip ids must be unique";
    ids.add(clip.id);
    if (typeof clip.name !== "string" || clip.name.length > 160) return "Clip name must be a string of at most 160 characters";
    if (!Number.isFinite(clip.duration) || clip.duration <= 0 || clip.duration > 3600) return "Clip duration must be between 0 and 3600 seconds";
    if (clip.fps !== undefined && (!Number.isFinite(clip.fps) || clip.fps < 1 || clip.fps > 240)) return "Clip FPS must be between 1 and 240";
    if (clip.loop_mode !== undefined && !["once", "loop", "pingpong"].includes(clip.loop_mode)) return "Invalid clip loop mode";
    if (!Array.isArray(clip.tracks) || clip.tracks.length > MAX_TRACKS_PER_CLIP) return "Each clip must contain at most 256 tracks";
    const trackIds = new Set();
    for (const track of clip.tracks) {
      if (!track || typeof track !== "object" || Array.isArray(track) || typeof track.id !== "string" || !track.id || typeof track.target !== "string" || !track.target || typeof track.property !== "string" || !track.property) return "Every track needs an id, target and property";
      if (trackIds.has(track.id)) return "Track ids must be unique within a clip";
      trackIds.add(track.id);
      if (!Array.isArray(track.keyframes) || track.keyframes.length > MAX_KEYS_PER_TRACK) return "Each track must contain at most 10000 keyframes";
      for (const key of track.keyframes) {
        if (!key || typeof key !== "object" || !Number.isFinite(key.time) || key.time < 0 || key.time > clip.duration || !Object.hasOwn(key, "value") || !validJsonValue(key.value)) return "Invalid keyframe time or value";
      }
    }
    if (clip.events !== undefined && (!Array.isArray(clip.events) || clip.events.length > 10000 || clip.events.some(event => !event || typeof event !== "object" || !Number.isFinite(event.time) || event.time < 0 || event.time > clip.duration))) return "Invalid animation events";
  }
  return null;
}

export async function onRequest({ request, env }) {
  const tokenId = await auth(request, env);
  if (!tokenId) return json({ error: "Invalid or revoked token" }, 401);

  const db = env.RADINVFX_DB;
  await db.prepare("INSERT OR IGNORE INTO animations(token_id,clips_json,playback_json) VALUES(?, '[]', '{}')").bind(tokenId).run();

  if (request.method === "GET") {
    const row = await db.prepare("SELECT clips_json,playback_json,updated_at FROM animations WHERE token_id=?").bind(tokenId).first();
    try {
      return json({ clips: JSON.parse(row?.clips_json || "[]"), playback: JSON.parse(row?.playback_json || "{}"), updated_at: row?.updated_at || null });
    } catch {
      return json({ error: "Stored animation data is invalid" }, 500);
    }
  }

  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BYTES) return json({ error: "Animation payload exceeds the 2 MiB limit" }, 413);

  let raw;
  try { raw = await request.text(); } catch { return json({ error: "Could not read animation payload" }, 400); }
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) return json({ error: "Animation payload exceeds the 2 MiB limit" }, 413);

  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON" }, 400); }
  const problem = validateClips(body?.clips);
  if (problem) return json({ error: problem }, 400);
  const playback = body.playback === undefined ? {} : body.playback;
  if (!playback || typeof playback !== "object" || Array.isArray(playback) || !validJsonValue(playback)) return json({ error: "Invalid playback state" }, 400);

  await db.prepare("INSERT INTO animations(token_id,clips_json,playback_json,updated_at) VALUES(?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(token_id) DO UPDATE SET clips_json=excluded.clips_json,playback_json=excluded.playback_json,updated_at=excluded.updated_at").bind(tokenId, JSON.stringify(body.clips), JSON.stringify(playback)).run();
  const saved = await db.prepare("SELECT updated_at FROM animations WHERE token_id=?").bind(tokenId).first();
  return json({ ok: true, clip_count: body.clips.length, persisted: true, updated_at: saved?.updated_at || null });
}
