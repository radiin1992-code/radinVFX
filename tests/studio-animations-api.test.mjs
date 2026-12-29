import assert from "node:assert/strict";
import { hash } from "../functions/_shared/radin-auth.js";
import { onRequest } from "../functions/api/studio/animations.js";

const token = "radinvfx-animation-api-test-token-with-more-than-forty-characters";
const digest = await hash(token);
let row = null;
let writes = 0;
const env = { RADINVFX_DB: { prepare(sql) { return { bind(...values) { return {
  async first() {
    if (sql.includes("project_tokens")) return values[0] === digest ? { token_id: "animation-project" } : null;
    if (sql.includes("FROM animations")) return row;
    return null;
  },
  async run() {
    if (sql.startsWith("INSERT INTO animations")) {
      row = { clips_json: values[1], playback_json: values[2], updated_at: "2026-12-28T12:00:00Z" };
      writes++;
    }
    return { success: true };
  }
}; } }; } } };
const call = (method, body, headers = {}) => onRequest({
  request: new Request("https://example.test/api/studio/animations", {
    method, headers: { authorization: "Bearer " + token, "content-type": "application/json", ...headers }, body
  }), env
});
const denied = await onRequest({ request: new Request("https://example.test/api/studio/animations", { headers: { authorization: "Bearer invalid" } }), env });
assert.equal(denied.status, 401);
const clip = { id: "clip-1", name: "Dragon Flight", duration: 4, fps: 30, loop_mode: "loop", tracks: [{ id: "track-1", target: "dragon", property: "position", keyframes: [{ id: "key-1", time: 0, value: [0, 0, 0] }, { id: "key-2", time: 4, value: [0, 4, 0] }] }], events: [] };
const saved = await call("PUT", JSON.stringify({ clips: [clip], playback: { clip_id: "clip-1", playing: false } }));
assert.equal(saved.status, 200);
assert.equal((await saved.json()).clip_count, 1);
assert.equal(writes, 1);
const loaded = await call("GET");
const data = await loaded.json();
assert.deepEqual(data.clips, [clip]);
assert.deepEqual(data.playback, { clip_id: "clip-1", playing: false });
const invalid = await call("PUT", JSON.stringify({ clips: [{ ...clip, tracks: [{ ...clip.tracks[0], keyframes: [{ time: 8, value: 1 }] }] }] }));
assert.equal(invalid.status, 400);
assert.equal(writes, 1, "invalid animation payloads must not be persisted");
const oversized = await call("PUT", "{}", { "content-length": String(2 * 1024 * 1024 + 1) });
assert.equal(oversized.status, 413);
const wrongMethod = await call("POST");
assert.equal(wrongMethod.status, 405);
console.log("radinVFX authenticated animation sync API tests passed.");
