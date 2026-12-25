import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

const source = await readFile(new URL("../src/model/graph-core.ts", import.meta.url), "utf8");
const executable = stripTypeScriptTypes(source, { mode: "transform" });
const moduleUrl = "data:text/javascript;base64," + Buffer.from(executable).toString("base64");
const core = await import(moduleUrl);

const node = (id, type) => ({
  id, type, label: id, enabled: true, position: { x: 0, y: 0 }, params: {}
});
const valid = {
  version: 1,
  nodes: [node("emit", "Emitter"), node("force", "Force"), node("out", "Output")],
  links: [
    { id: "l1", from: "emit", fromPort: "particles", to: "force", toPort: "input" },
    { id: "l2", from: "force", fromPort: "particles", to: "out", toPort: "input" }
  ]
};

assert.equal(core.validateGraph(valid).valid, true);
assert.deepEqual(core.topologicalOrder(valid).map(n => n.id), ["emit", "force", "out"]);
assert.deepEqual(core.createEmptyGraph(), { version: 1, nodes: [], links: [] });

const cycle = structuredClone(valid);
cycle.links.push({ id: "l3", from: "out", fromPort: "result", to: "emit", toPort: "input" });
assert.ok(core.validateGraph(cycle).errors.some(e => e.includes("cycle")));

const dangling = structuredClone(valid);
dangling.links[0].to = "missing";
assert.ok(core.validateGraph(dangling).errors.some(e => e.includes("missing node")));

const duplicate = structuredClone(valid);
duplicate.nodes.push(node("emit", "Emitter"));
assert.ok(core.validateGraph(duplicate).errors.some(e => e.includes("duplicate ID")));

const nonFinite = structuredClone(valid);
nonFinite.nodes[0].params.rate = Number.NaN;
assert.ok(core.validateGraph(nonFinite).errors.some(e => e.includes("bounded JSON")));

console.log("Rebuild graph-core tests passed.");
