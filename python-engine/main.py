from __future__ import annotations

import base64
import io
import math
import random
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw, ImageFilter

app = FastAPI(title="radinVFX Python Engine", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

MAX_PARTICLES = 1200
MAX_FRAMES = 180
MAX_GRAPH_NODES = 128
MAX_GRAPH_LINKS = 512
SUPPORTED_NODES = {"Force", "Turbulence", "VelocityScale", "Drag", "Collision", "ColorOverLife", "SizeOverLife", "Attractor", "Vortex", "Noise"}


@app.get("/health")
def health():
    return {"ok": True, "service": "radinVFX Python Engine", "runtime": "python", "version": "0.1.0"}


@app.get("/v1/capabilities")
def capabilities():
    return {
        "engine": "radinVFX Python Engine",
        "version": "0.1.0",
        "operations": ["particle_simulation", "particle_bake_png", "effect_graph_evaluation"],
        "limits": {"particles": MAX_PARTICLES, "frames": MAX_FRAMES, "graph_nodes": MAX_GRAPH_NODES, "graph_links": MAX_GRAPH_LINKS},
        "graph_nodes": sorted(SUPPORTED_NODES),
        "note": "Cloud Python processing engine; real-time viewport remains in browser WebGL."
    }


def _number(value: Any, default: float, low: float, high: float, name: str) -> float:
    try:
        n = float(value)
    except (TypeError, ValueError):
        n = default
    if not math.isfinite(n):
        raise HTTPException(422, f"{name} must be finite")
    return max(low, min(high, n))


def _rgb(value: Any, fallback=(180, 145, 255)) -> tuple[int, int, int]:
    if not isinstance(value, str):
        return fallback
    raw = value.strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(c * 2 for c in raw)
    if len(raw) != 6:
        return fallback
    try:
        return tuple(int(raw[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return fallback


def _graph_order(nodes: list[dict], links: list[dict]) -> list[dict]:
    by_id = {str(n.get("id")): n for n in nodes if isinstance(n, dict) and n.get("id") is not None}
    incoming = {key: 0 for key in by_id}
    outgoing = {key: [] for key in by_id}
    for link in links:
        if not isinstance(link, dict):
            continue
        a, b = str(link.get("from", "")), str(link.get("to", ""))
        if a in by_id and b in by_id:
            outgoing[a].append(b)
            incoming[b] += 1
    queue = [key for key, count in incoming.items() if count == 0]
    ordered = []
    while queue:
        key = queue.pop(0)
        ordered.append(by_id[key])
        for nxt in outgoing[key]:
            incoming[nxt] -= 1
            if incoming[nxt] == 0:
                queue.append(nxt)
    if len(ordered) != len(by_id):
        raise HTTPException(422, "Effect graph contains a cycle")
    return ordered


def simulate(payload: dict) -> tuple[list[dict], list[dict]]:
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request body must be an object")
    duration = _number(payload.get("duration", 2.0), 2.0, 0.1, 12.0, "duration")
    fps = int(_number(payload.get("fps", 24), 24, 1, 30, "fps"))
    rate = _number(payload.get("rate", 35), 35, 0, 300, "rate")
    lifetime = _number(payload.get("lifetime", 1.6), 1.6, 0.05, 8, "lifetime")
    speed = _number(payload.get("speed", 3.5), 3.5, 0, 30, "speed")
    spread = math.radians(_number(payload.get("spreadAngle", 35), 35, 0, 180, "spreadAngle"))
    gravity = _number(payload.get("gravity", -1.5), -1.5, -40, 40, "gravity")
    size = _number(payload.get("particleSize", 0.12), 0.12, 0.005, 2, "particleSize")
    color = _rgb(payload.get("color"))
    seed = int(_number(payload.get("seed", 2026), 2026, 0, 2**31 - 1, "seed"))
    emitter_shape = str(payload.get("emitterShape", "Point"))
    shape_radius = _number(payload.get("shapeRadius", 0.5), 0.5, 0.01, 100, "shapeRadius")
    nodes = payload.get("graph", [])
    links = payload.get("links", [])
    if not isinstance(nodes, list) or len(nodes) > MAX_GRAPH_NODES:
        raise HTTPException(422, f"graph must contain at most {MAX_GRAPH_NODES} nodes")
    if not isinstance(links, list) or len(links) > MAX_GRAPH_LINKS:
        raise HTTPException(422, f"graph must contain at most {MAX_GRAPH_LINKS} links")
    seen_ids = set()
    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            raise HTTPException(422, f"graph node {index} must be an object")
        node_id = node.get("id")
        if not isinstance(node_id, str) or not node_id:
            raise HTTPException(422, f"graph node {index} needs a non-empty id")
        if node_id in seen_ids:
            raise HTTPException(422, f"duplicate graph node id: {node_id}")
        seen_ids.add(node_id)
        if node.get("type") not in SUPPORTED_NODES:
            raise HTTPException(422, f"unsupported graph node type: {node.get('type')}")
    for link in links:
        if not isinstance(link, dict) or link.get("from") not in seen_ids or link.get("to") not in seen_ids:
            raise HTTPException(422, "graph links must reference existing node IDs")
    graph = _graph_order(nodes, links)
    rng = random.Random(seed)
    dt = 1.0 / fps
    frames = []
    live = []
    emitted = 0
    frame_count = min(MAX_FRAMES, int(math.ceil(duration * fps)))
    for frame_index in range(frame_count):
        t = frame_index * dt
        emitted += rate * dt
        count = min(int(emitted), MAX_PARTICLES - len(live))
        emitted -= count
        for _ in range(max(0, count)):
            angle = rng.uniform(0, math.tau)
            cone = rng.uniform(0, spread)
            vx = math.cos(angle) * math.sin(cone) * speed
            vz = math.sin(angle) * math.sin(cone) * speed
            vy = math.cos(cone) * speed
            origin = [0.0, 0.0, 0.0]
            if emitter_shape == "Sphere":
                sy = rng.uniform(-1.0, 1.0)
                angle = rng.random() * math.tau
                radius = shape_radius * (rng.random() ** (1.0 / 3.0))
                ring = math.sqrt(max(0.0, 1.0 - sy * sy))
                origin = [radius * ring * math.cos(angle), radius * sy, radius * ring * math.sin(angle)]
            elif emitter_shape == "Box":
                origin = [rng.uniform(-shape_radius, shape_radius) for _ in range(3)]
            live.append({"p": origin, "v": [vx, vy, vz], "age": 0.0, "life": lifetime})
        samples = []
        next_live = []
        for particle in live:
            particle["age"] += dt
            if particle["age"] >= particle["life"]:
                continue
            p = particle["p"]
            v = particle["v"]
            v[1] += gravity * dt
            for node in graph:
                if node.get("enabled") is False:
                    continue
                kind = node.get("type")
                if kind == "Force":
                    v[0] += _number(node.get("x"), 0, -50, 50, "Force.x") * dt
                    v[1] += _number(node.get("y"), 0, -50, 50, "Force.y") * dt
                    v[2] += _number(node.get("z"), 0, -50, 50, "Force.z") * dt
                elif kind == "Turbulence":
                    strength = _number(node.get("strength"), 0, 0, 50, "Turbulence.strength")
                    v[0] += rng.uniform(-1, 1) * strength * dt
                    v[1] += rng.uniform(-1, 1) * strength * dt
                    v[2] += rng.uniform(-1, 1) * strength * dt
                elif kind == "VelocityScale":
                    factor = _number(node.get("scale"), 1, 0, 10, "VelocityScale.scale") ** dt
                    v[:] = [x * factor for x in v]
                elif kind == "Drag":
                    factor = math.exp(-_number(node.get("amount"), 0, 0, 20, "Drag.amount") * dt)
                    v[:] = [x * factor for x in v]
                elif kind == "Attractor":
                    dx = _number(node.get("x"), 0, -100, 100, "Attractor.x") - p[0]
                    dy = _number(node.get("y"), 0, -100, 100, "Attractor.y") - p[1]
                    dz = _number(node.get("z"), 0, -100, 100, "Attractor.z") - p[2]
                    radius = _number(node.get("radius"), 8, 0.1, 200, "Attractor.radius")
                    strength = _number(node.get("strength"), 5, -100, 100, "Attractor.strength")
                    distance_sq = dx*dx + dy*dy + dz*dz
                    if distance_sq > 1e-8 and distance_sq < radius*radius:
                        distance = math.sqrt(distance_sq)
                        amount = strength * max(0.0, 1.0 - distance / radius) * dt / distance
                        v[0] += dx * amount
                        v[1] += dy * amount
                        v[2] += dz * amount
                elif kind == "Vortex":
                    dx = p[0] - _number(node.get("x"), 0, -100, 100, "Vortex.x")
                    dz = p[2] - _number(node.get("z"), 0, -100, 100, "Vortex.z")
                    radius = _number(node.get("radius"), 8, 0.1, 200, "Vortex.radius")
                    strength = _number(node.get("strength"), 3, -100, 100, "Vortex.strength")
                    distance = math.sqrt(dx*dx + dz*dz)
                    if 1e-6 < distance < radius:
                        amount = strength * max(0.0, 1.0 - distance / radius) * dt / distance
                        v[0] += -dz * amount
                        v[2] += dx * amount
                elif kind == "Noise":
                    strength = _number(node.get("strength"), 1, 0, 50, "Noise.strength")
                    frequency = _number(node.get("frequency"), 1, 0.05, 30, "Noise.frequency")
                    phase = particle["age"] * frequency
                    v[0] += math.sin(phase * 1.17 + p[1]) * strength * dt
                    v[1] += math.cos(phase * 0.93 + p[2]) * strength * dt
                    v[2] += math.sin(phase * 1.31 + p[0]) * strength * dt
            p[:] = [p[i] + v[i] * dt for i in range(3)]
            for node in graph:
                if node.get("enabled") is False or node.get("type") != "Collision":
                    continue
                floor = _number(node.get("floorY"), 0, -100, 100, "Collision.floorY")
                if p[1] < floor:
                    p[1] = floor
                    restitution = _number(node.get("restitution"), 0, 0, 1, "Collision.restitution")
                    v[1] = abs(v[1]) * restitution
                    v[0] *= 0.82
                    v[2] *= 0.82
            age_ratio = max(0.0, min(1.0, particle["age"] / particle["life"]))
            rgb = color
            particle_size = size
            for node in graph:
                if node.get("enabled") is False:
                    continue
                if node.get("type") == "ColorOverLife":
                    a, b = _rgb(node.get("startColor"), (255, 255, 255)), _rgb(node.get("endColor"), (255, 77, 157))
                    rgb = tuple(round(a[i] + (b[i] - a[i]) * age_ratio) for i in range(3))
                elif node.get("type") == "SizeOverLife":
                    a = _number(node.get("startSize"), size, 0.001, 4, "SizeOverLife.startSize")
                    b = _number(node.get("endSize"), 0, 0, 4, "SizeOverLife.endSize")
                    particle_size = a + (b - a) * age_ratio
            if len(samples) < 180:
                samples.append({"position": [round(x, 4) for x in p], "color": "#%02x%02x%02x" % rgb, "size": round(particle_size, 4), "life": round(1 - age_ratio, 4)})
            next_live.append(particle)
        live = next_live
        frames.append({"time": round(t, 4), "particles": samples, "count": len(live)})
    return frames, graph


def _sprite_sheet(frames: list[dict], payload: dict) -> str:
    tile = 192
    columns = 6
    rows = math.ceil(len(frames) / columns)
    sheet = Image.new("RGBA", (columns * tile, rows * tile), (0, 0, 0, 0))
    base_size = _number(payload.get("particleSize", 0.12), 0.12, 0.005, 2, "particleSize")
    for idx, frame in enumerate(frames):
        ox, oy = (idx % columns) * tile, (idx // columns) * tile
        layer = Image.new("RGBA", (tile, tile), (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer, "RGBA")
        for particle in frame["particles"]:
            x, y, _z = particle["position"]
            # Stable camera projection for a compact, transparent flipbook preview.
            px = tile / 2 + x * 18
            py = tile * 0.78 - y * 18
            radius = max(2, min(18, int(4 + particle["size"] / max(base_size, 0.005) * 4)))
            rgb = _rgb(particle["color"])
            alpha = max(30, min(255, int(255 * particle["life"])))
            draw.ellipse((px-radius*2, py-radius*2, px+radius*2, py+radius*2), fill=(*rgb, alpha // 5))
            draw.ellipse((px-radius, py-radius, px+radius, py+radius), fill=(*rgb, alpha))
        sheet.alpha_composite(layer, (ox, oy))
    buffer = io.BytesIO()
    sheet.save(buffer, format="PNG", optimize=True)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


@app.post("/v1/particles/simulate")
def particle_simulate(payload: dict):
    frames, graph = simulate(payload)
    return {"ok": True, "engine": "python", "fps": int(payload.get("fps", 24)), "frameCount": len(frames), "frames": frames, "graphOrder": [n.get("type", "Unknown") for n in graph]}


@app.post("/v1/particles/bake")
def particle_bake(payload: dict):
    frames, graph = simulate(payload)
    png = _sprite_sheet(frames, payload)
    return {
        "ok": True,
        "engine": "python",
        "format": "PNG sprite sheet",
        "frameCount": len(frames),
        "fps": int(payload.get("fps", 24)),
        "columns": 6,
        "rows": math.ceil(len(frames) / 6),
        "width": 1152,
        "height": math.ceil(len(frames) / 6) * 192,
        "graphOrder": [n.get("type", "Unknown") for n in graph],
        "pngBase64": png
    }
