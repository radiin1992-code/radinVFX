import assert from "node:assert/strict";
import { convertMcpClipToTimeline, selectMcpAnimationClip } from "../src/mcp-animation-sync.js";
const clip = { id: "clip-2", name: "Flight", duration: 3, fps: 24, loop_mode: "pingpong", tracks: [
 { id: "p", target: "Dragon", property: "position", keyframes: [{ time: 0, value: [0,0,0] }, { time: 2, value: [0,4,0] }] },
 { id: "e", target: "dragon-id", property: "enabled", keyframes: [{ time: 1, value: false }] },
 { id: "m", target: "dragon-id", property: "meshTriangle", keyframes: [{ time: 1, value: { triangle_index: 2, vertex_indices: [1,2,3], points: [[0,0,0],[1,0,0],[0,1,0]], color: "#abcdef" } }] }
], events: [{ id: "evt", time: 1, action: "burst_vfx", target: "Dragon", count: 20 }] };
const selected = selectMcpAnimationClip({ clips: [clip], playback: { clip_id: "clip-2" } });
assert.equal(selected, clip);
const converted = convertMcpClipToTimeline(clip, [{ id: "dragon-id", name: "Dragon" }]);
assert.deepEqual(converted.tracks["dragon-id"][0], { t: 0, easing: "linear", position: [0,0,0] });
assert.equal(converted.tracks["dragon-id"][1].properties.enabled, false);
assert.deepEqual(converted.tracks["dragon-id"][1].meshFaces["2"].points, [[0,0,0],[1,0,0],[0,1,0]]);
assert.equal(converted.timelineEvents[0].target_id, "dragon-id");
assert.equal(converted.duration, 3);
assert.equal(converted.fps, 24);
assert.equal(converted.loopMode, "pingpong");
assert.equal(selectMcpAnimationClip({ clips: [clip], playback: {} }), clip);
console.log("MCP animation-to-editor timeline conversion tests passed.");
