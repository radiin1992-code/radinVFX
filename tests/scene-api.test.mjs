import assert from "node:assert/strict";
import { hash } from "../functions/_shared/radin-auth.js";
import { onRequest } from "../functions/api/scene.js";

const token = "radinvfx-scene-api-test-token-with-more-than-forty-characters";
const digest = await hash(token);
const saved = new Map();
let writes = 0;

const env = {
  RADINVFX_DB: {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              if (sql.includes("mcp_access_tokens")) return null;
              if (sql.includes("project_tokens")) {
                return values[0] === digest ? { token_id: "scene-test-project" } : null;
              }
              if (sql.includes("SELECT scene_json")) {
                return { scene_json: saved.get(values[0]) || "[]" };
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO scenes")) {
                saved.set(values[0], values[1]);
                writes += 1;
              }
              return { success: true };
            }
          };
        }
      };
    }
  }
};

const call = (method, body, headers = {}) => onRequest({
  request: new Request("https://example.test/api/scene", {
    method,
    headers: { authorization: "Bearer " + token, ...headers },
    body
  }),
  env
});

const unauthorized = await onRequest({
  request: new Request("https://example.test/api/scene", {
    method: "PUT",
    headers: { authorization: "Bearer invalid-token" },
    body: JSON.stringify({ objects: [] })
  }),
  env
});
assert.equal(unauthorized.status, 401);

const oversizedHeader = await call("PUT", "{}", { "content-length": String(2 * 1024 * 1024 + 1) });
assert.equal(oversizedHeader.status, 413);

const oversizedBody = await call("PUT", JSON.stringify({ objects: [{ data: "x".repeat(2 * 1024 * 1024) }] }));
assert.equal(oversizedBody.status, 413);

const malformed = await call("PUT", "{");
assert.equal(malformed.status, 400);

const tooMany = await call("PUT", JSON.stringify({ objects: Array.from({ length: 2001 }, () => ({})) }));
assert.equal(tooMany.status, 400);

const invalidObject = await call("PUT", JSON.stringify({ objects: [null, []] }));
assert.equal(invalidObject.status, 400);
assert.equal(writes, 0, "invalid scene payloads must not be persisted");

const accepted = await call("PUT", JSON.stringify({ objects: [{ id: "mesh-1", vertices: [0, 1, 2] }] }));
assert.equal(accepted.status, 200);
assert.deepEqual(await accepted.json(), { ok: true, count: 1, persisted: true });
assert.equal(writes, 1);

const loaded = await call("GET");
assert.deepEqual(await loaded.json(), { objects: [{ id: "mesh-1", vertices: [0, 1, 2] }] });

console.log("Scene API limits and persistence tests passed");
