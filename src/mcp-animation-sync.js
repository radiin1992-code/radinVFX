export function selectMcpAnimationClip(state) {
  const clips = Array.isArray(state?.clips) ? state.clips : [];
  const activeId = state?.playback?.clip_id;
  return clips.find(clip => clip.id === activeId) || clips[0] || null;
}

export function convertMcpClipToTimeline(clip, sceneObjects = []) {
  if (!clip || typeof clip !== "object") throw new TypeError("An animation clip is required");
  const byTarget = new Map();
  const resolveTarget = target => sceneObjects.find(object => object?.id === target || object?.name === target)?.id || target;
  for (const track of Array.isArray(clip.tracks) ? clip.tracks : []) {
    const target = resolveTarget(track.target);
    if (!byTarget.has(target)) byTarget.set(target, new Map());
    const keys = byTarget.get(target);
    for (const frame of Array.isArray(track.keyframes) ? track.keyframes : []) {
      const time = Number(frame.time);
      if (!Number.isFinite(time) || time < 0 || time > Number(clip.duration)) continue;
      if (!keys.has(time)) keys.set(time, { t: time, easing: frame.easing || track.interpolation || "linear" });
      const key = keys.get(time), property = track.property, value = frame.value;
      if (["position", "rotation", "size", "color", "transparency"].includes(property)) key[property] = structuredClone(value);
      else if (property === "meshTriangle" && value && Number.isInteger(value.triangle_index)) {
        key.meshFaces ||= {};
        key.meshFaces[String(value.triangle_index)] = {
          vertexIndices: Array.isArray(value.vertex_indices) ? [...value.vertex_indices] : [],
          points: Array.isArray(value.points) ? structuredClone(value.points) : [],
          ...(typeof value.color === "string" ? { color: value.color } : {})
        };
      } else {
        key.properties ||= {};
        key.properties[property] = structuredClone(value);
      }
    }
  }
  const tracks = {};
  for (const [target, keys] of byTarget) tracks[target] = [...keys.values()].sort((a, b) => a.t - b.t);
  const allowed = new Set(["play_sfx", "stop_sfx", "burst_vfx", "set_visibility", "set_property", "start_vfx", "stop_vfx", "set_sfx_gain"]);
  const timelineEvents = (Array.isArray(clip.events) ? clip.events : []).filter(event => allowed.has(event.action)).map(event => ({
    ...structuredClone(event),
    target_id: resolveTarget(event.target),
    time: Number(event.time)
  }));
  return {
    tracks,
    timelineEvents,
    duration: Math.max(0.1, Math.min(3600, Number(clip.duration) || 10)),
    fps: Math.max(1, Math.min(120, Number(clip.fps) || 30)),
    loopMode: ["once", "loop", "pingpong"].includes(clip.loop_mode) ? clip.loop_mode : (clip.loop ? "loop" : "once")
  };
}

export function convertTimelineToMcpClip(existingClip, editorState, sceneObjects = []) {
  const clip = structuredClone(existingClip || {});
  if (!clip.id) throw new TypeError("An existing MCP clip id is required");
  const objectsById = new Map(sceneObjects.map(object => [object.id, object]));
  const tracks = [];
  const propertyNames = ["position", "rotation", "size", "color", "transparency"];
  for (const [target, frames] of Object.entries(editorState?.tracks || {})) {
    const ordered = (Array.isArray(frames) ? frames : []).slice().sort((a, b) => Number(a.t) - Number(b.t));
    const properties = new Map();
    for (const frame of ordered) {
      for (const property of propertyNames) if (frame[property] !== undefined) {
        if (!properties.has(property)) properties.set(property, []);
        properties.get(property).push({ id: crypto.randomUUID(), time: Number(frame.t), value: structuredClone(frame[property]), easing: frame.easing || "linear" });
      }
      for (const [property, value] of Object.entries(frame.properties || {})) {
        if (!properties.has(property)) properties.set(property, []);
        properties.get(property).push({ id: crypto.randomUUID(), time: Number(frame.t), value: structuredClone(value), easing: frame.easing || "linear" });
      }
      for (const [triangle, face] of Object.entries(frame.meshFaces || {})) {
        if (!properties.has("meshTriangle")) properties.set("meshTriangle", []);
        properties.get("meshTriangle").push({ id: crypto.randomUUID(), time: Number(frame.t), value: {
          triangle_index: Number(triangle),
          vertex_indices: Array.isArray(face.vertexIndices) ? [...face.vertexIndices] : [],
          points: structuredClone(face.points || []),
          ...(face.color ? { color: face.color } : {})
        }, easing: frame.easing || "linear" });
      }
    }
    const object = objectsById.get(target);
    const resolvedTarget = object?.id || target;
    for (const [property, keyframes] of properties) {
      const previous = (clip.tracks || []).find(track => track.target === resolvedTarget && track.property === property);
      tracks.push({ id: previous?.id || crypto.randomUUID(), target: resolvedTarget, property, interpolation: previous?.interpolation || "linear", keyframes: keyframes.filter(key => Number.isFinite(key.time) && key.time >= 0 && key.time <= Number(editorState.duration)).sort((a, b) => a.time - b.time) });
    }
  }
  clip.tracks = tracks;
  clip.events = (editorState.timelineEvents || []).map(event => ({
    ...structuredClone(event),
    target: event.target_id || event.target,
    time: Number(event.time)
  })).filter(event => Number.isFinite(event.time) && event.time >= 0 && event.time <= Number(editorState.duration));
  clip.duration = Math.max(0.1, Math.min(3600, Number(editorState.duration) || 10));
  clip.fps = Math.max(1, Math.min(240, Number(editorState.fps) || 30));
  clip.loop_mode = ["once", "loop", "pingpong"].includes(editorState.loopMode) ? editorState.loopMode : "loop";
  clip.loop = clip.loop_mode !== "once";
  return clip;
}
