from __future__ import annotations

import base64
import io
import math
import random
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw, ImageFilter
from script_runtime import ScriptError, run_scene_script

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
SUPPORTED_NODES = {"Force", "Gravity", "Spring", "PlaneCollision", "SineForce", "VelocityOverLife", "RotationOverLife", "Turbulence", "VelocityScale", "Drag", "Attractor", "Repulsor", "RadialForce", "Vortex", "Tornado", "Dampen", "SpeedLimit", "Noise", "CurlNoise", "Wind", "Orbit", "Collision", "ColorOverLife", "SizeOverLife", "AlphaOverLife"}


@app.get("/health")
def health():
    return {"ok": True, "service": "radinVFX Python Engine", "runtime": "python", "version": "0.1.0"}


@app.get("/v1/capabilities")
def capabilities():
    return {
        "engine": "radinVFX Python Engine",
        "version": "0.1.0",
        "operations": ["particle_simulation", "particle_bake_png", "full_particle_graph", "mesh_analysis", "safe_python_scene_scripting", "composite_vfx_scene_authoring"],
        "limits": {"particles": MAX_PARTICLES, "frames": MAX_FRAMES, "graph_nodes": MAX_GRAPH_NODES, "graph_links": MAX_GRAPH_LINKS},
        "graph_nodes": sorted(SUPPORTED_NODES),
        "mesh_analysis_limits": {"vertices": 100000, "triangles": 300000},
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



def _mesh_metrics(payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request body must be an object")
    positions = payload.get("positions")
    indices = payload.get("indices")
    if not isinstance(positions, list) or not isinstance(indices, list):
        raise HTTPException(422, "positions and indices must be arrays")
    if len(positions) % 3 or len(positions) > 300_000:
        raise HTTPException(422, "Mesh must contain 3D vertices and at most 100,000 vertices")
    if len(indices) % 3 or len(indices) > 900_000:
        raise HTTPException(422, "Mesh must contain triangle indices and at most 300,000 triangles")
    vertices = []
    for i in range(0, len(positions), 3):
        try:
            point = tuple(float(positions[i + j]) for j in range(3))
        except (TypeError, ValueError, OverflowError):
            raise HTTPException(422, "Vertex coordinates must be finite numbers")
        if not all(math.isfinite(v) for v in point):
            raise HTTPException(422, "Vertex coordinates must be finite numbers")
        vertices.append(point)
    triangles = []
    for i in range(0, len(indices), 3):
        tri = []
        for raw in indices[i:i + 3]:
            if isinstance(raw, bool) or not isinstance(raw, int) or raw < 0 or raw >= len(vertices):
                raise HTTPException(422, "Triangle index is outside the vertex buffer")
            tri.append(raw)
        triangles.append(tuple(tri))
    if not vertices or not triangles:
        raise HTTPException(422, "Mesh must contain at least one vertex and one triangle")
    mins = [min(v[k] for v in vertices) for k in range(3)]
    maxs = [max(v[k] for v in vertices) for k in range(3)]
    edges = {}
    area = 0.0
    signed_volume = 0.0
    degenerate = 0
    for a, b, c in triangles:
        va, vb, vc = vertices[a], vertices[b], vertices[c]
        ab = tuple(vb[k] - va[k] for k in range(3))
        ac = tuple(vc[k] - va[k] for k in range(3))
        cross = (ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0])
        twice_area = math.sqrt(sum(v*v for v in cross))
        if twice_area <= 1e-10:
            degenerate += 1
        area += twice_area * .5
        signed_volume += (va[0]*(vb[1]*vc[2]-vb[2]*vc[1]) + va[1]*(vb[2]*vc[0]-vb[0]*vc[2]) + va[2]*(vb[0]*vc[1]-vb[1]*vc[0])) / 6.0
        for edge in ((a,b),(b,c),(c,a)):
            key = tuple(sorted(edge))
            edges[key] = edges.get(key, 0) + 1
    boundary = sum(1 for count in edges.values() if count == 1)
    non_manifold = sum(1 for count in edges.values() if count > 2)
    return {
        "ok": True,
        "vertices": len(vertices),
        "triangles": len(triangles),
        "edges": len(edges),
        "bounds": {"min": mins, "max": maxs, "size": [maxs[k]-mins[k] for k in range(3)]},
        "surface_area": round(area, 8),
        "signed_volume": round(signed_volume, 8),
        "volume": round(abs(signed_volume), 8),
        "boundary_edges": boundary,
        "non_manifold_edges": non_manifold,
        "degenerate_faces": degenerate,
        "watertight": boundary == 0 and non_manifold == 0 and degenerate == 0,
    }


@app.post("/v1/mesh/analyze")
def analyze_mesh(payload: dict):
    return _mesh_metrics(payload)




@app.post("/v1/script/execute")
def execute_scene_script(payload: dict):
    if not isinstance(payload, dict) or not isinstance(payload.get("script"), str):
        raise HTTPException(422, "script must be a string")
    try:
        return run_scene_script(payload["script"])
    except ScriptError as exc:
        raise HTTPException(422, str(exc)) from exc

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
            elif emitter_shape in ("Disc", "Ring"):
                angle = rng.random() * math.tau
                radius = shape_radius * (math.sqrt(rng.random()) if emitter_shape == "Disc" else 1.0)
                origin = [radius * math.cos(angle), 0.0, radius * math.sin(angle)]
            elif emitter_shape == "Cylinder":
                angle = rng.random() * math.tau
                radius = shape_radius * math.sqrt(rng.random())
                origin = [radius * math.cos(angle), rng.uniform(-shape_radius, shape_radius), radius * math.sin(angle)]
            live.append({"p": origin, "v": [vx, vy, vz], "base_v": [vx, vy, vz], "velocity_scale": 1.0,
                         "age": 0.0, "life": lifetime, "rotation": rng.uniform(0.0, 360.0), "alpha": 1.0})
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
                props = node.get("properties") if isinstance(node.get("properties"), dict) else node
                def val(key, default, low=-200, high=200):
                    return _number(props.get(key), default, low, high, kind + "." + key)
                if kind in ("Force", "Gravity", "Wind"):
                    v[0] += val("x", 1.0 if kind == "Wind" else 0.0) * dt
                    v[1] += val("y", 0.0) * dt
                    v[2] += val("z", 0.0) * dt
                elif kind == "SineForce":
                    phase = particle["age"] * val("frequency", 1.0, 0.01, 100.0)
                    strength = val("strength", 1.0, -100.0, 100.0)
                    v[0] += math.sin(phase) * val("x", 1.0) * strength * dt
                    v[1] += math.cos(phase) * val("y", 0.0) * strength * dt
                    v[2] += math.sin(phase + 1.3) * val("z", 0.0) * strength * dt
                elif kind == "Spring":
                    stiffness = val("stiffness", 8.0, 0.0, 100.0)
                    damping = val("damping", 1.5, 0.0, 30.0)
                    for axis, key in enumerate(("x", "y", "z")):
                        v[axis] += ((val(key, 0.0) - p[axis]) * stiffness - v[axis] * damping) * dt
                elif kind in ("Turbulence", "Noise", "CurlNoise"):
                    strength = val("strength", 1.0, 0.0, 50.0)
                    frequency = val("frequency", 1.0, 0.01, 100.0)
                    phase = particle["age"] * frequency
                    noise = ([rng.uniform(-1.0, 1.0) for _ in range(3)] if kind == "Turbulence" else
                             [math.sin(phase * 1.17 + p[1]), math.cos(phase * .93 + p[2]), math.sin(phase * 1.31 + p[0])])
                    v[:] = [v[i] + noise[i] * strength * dt for i in range(3)]
                elif kind in ("Drag", "Dampen"):
                    factor = math.exp(-val("amount", 1.0, 0.0, 20.0) * dt)
                    v[:] = [x * factor for x in v]
                elif kind == "VelocityScale":
                    factor = val("scale", 1.0, 0.0, 10.0) ** dt
                    v[:] = [x * factor for x in v]
                elif kind == "VelocityOverLife":
                    age_ratio = max(0.0, min(1.0, particle["age"] / particle["life"]))
                    start_scale = val("startScale", 1.0, 0.0, 10.0)
                    desired = max(0.0, min(10.0, start_scale + (val("endScale", 0.0, 0.0, 10.0) - start_scale) * age_ratio))
                    previous = particle.get("velocity_scale", 1.0)
                    if previous > 1e-6:
                        v[:] = [x * desired / previous for x in v]
                    else:
                        v[:] = [x * desired for x in particle["base_v"]]
                    particle["velocity_scale"] = desired
                elif kind in ("Attractor", "Repulsor", "RadialForce"):
                    delta = [val(key, 0.0) - p[i] for i, key in enumerate(("x", "y", "z"))]
                    distance_sq = sum(x*x for x in delta)
                    radius = val("radius", 8.0, .1, 200.0)
                    strength = val("strength", 5.0, -100.0, 100.0)
                    if kind == "Repulsor":
                        strength = -strength
                    if distance_sq > 1e-8 and distance_sq < radius * radius:
                        distance = math.sqrt(distance_sq)
                        amount = strength * max(0.0, 1.0 - distance / radius) * dt / distance
                        v[:] = [v[i] + delta[i] * amount for i in range(3)]
                elif kind in ("Vortex", "Tornado", "Orbit"):
                    dx = p[0] - val("x", 0.0)
                    dz = p[2] - val("z", 0.0)
                    radius = val("radius", 8.0, .1, 200.0)
                    strength = val("strength", 2.0, -100.0, 100.0)
                    distance = math.hypot(dx, dz)
                    if 1e-6 < distance < radius:
                        amount = strength * max(0.0, 1.0 - distance / radius) * dt / distance
                        v[0] += -dz * amount
                        v[2] += dx * amount
                        if kind == "Tornado":
                            v[1] += val("lift", 1.0, -100.0, 100.0) * dt
                elif kind == "SpeedLimit":
                    maximum = val("maxSpeed", 20.0, 0.0, 200.0)
                    magnitude = math.sqrt(sum(x*x for x in v))
                    if magnitude > maximum and magnitude > 1e-8:
                        v[:] = [x * maximum / magnitude for x in v]
                elif kind == "RotationOverLife":
                    age_ratio = max(0.0, min(1.0, particle["age"] / particle["life"]))
                    start_angle = val("startDegrees", 0.0, -36000, 36000)
                    particle["rotation"] = start_angle + (val("endDegrees", 360.0, -36000, 36000) - start_angle) * age_ratio
            p[:] = [p[i] + v[i] * dt for i in range(3)]
            for node in graph:
                if node.get("enabled") is False:
                    continue
                kind = node.get("type")
                props = node.get("properties") if isinstance(node.get("properties"), dict) else node
                if kind == "Collision":
                    floor = _number(props.get("floorY"), 0, -100, 100, "Collision.floorY")
                    if p[1] < floor:
                        p[1] = floor
                        restitution = _number(props.get("restitution"), .55, 0, 1, "Collision.restitution")
                        v[1] = abs(v[1]) * restitution
                        friction = _number(props.get("friction"), .18, 0, 1, "Collision.friction")
                        v[0] *= 1.0 - friction
                        v[2] *= 1.0 - friction
                elif kind == "PlaneCollision":
                    normal = props.get("normal", [props.get("nx", 0), props.get("ny", 1), props.get("nz", 0)])
                    if not isinstance(normal, list) or len(normal) != 3:
                        normal = [0, 1, 0]
                    normal = [float(x) for x in normal]
                    length = math.sqrt(sum(x*x for x in normal)) or 1.0
                    normal = [x / length for x in normal]
                    offset = _number(props.get("offset"), 0, -1000, 1000, "PlaneCollision.offset")
                    distance = sum(p[i] * normal[i] for i in range(3)) - offset
                    if distance < 0:
                        p[:] = [p[i] - normal[i] * distance for i in range(3)]
                        normal_speed = sum(v[i] * normal[i] for i in range(3))
                        if normal_speed < 0:
                            restitution = _number(props.get("restitution"), .55, 0, 1, "PlaneCollision.restitution")
                            friction = _number(props.get("friction"), .15, 0, 1, "PlaneCollision.friction")
                            for i in range(3):
                                tangent = v[i] - normal_speed * normal[i]
                                v[i] = tangent * (1.0 - friction) - normal_speed * restitution * normal[i]
            age_ratio = max(0.0, min(1.0, particle["age"] / particle["life"]))
            rgb = color
            particle_size = size
            alpha = 1.0
            for node in graph:
                if node.get("enabled") is False:
                    continue
                kind = node.get("type")
                props = node.get("properties") if isinstance(node.get("properties"), dict) else node
                if kind == "ColorOverLife":
                    a, b = _rgb(props.get("startColor"), (255, 255, 255)), _rgb(props.get("endColor"), (255, 77, 157))
                    rgb = tuple(round(a[i] + (b[i] - a[i]) * age_ratio) for i in range(3))
                elif kind == "SizeOverLife":
                    a = _number(props.get("startSize"), size, 0.001, 4, "SizeOverLife.startSize")
                    b = _number(props.get("endSize"), 0, 0, 4, "SizeOverLife.endSize")
                    particle_size = a + (b - a) * age_ratio
                elif kind == "AlphaOverLife":
                    a = _number(props.get("startAlpha"), 1.0, 0, 1, "AlphaOverLife.startAlpha")
                    b = _number(props.get("endAlpha"), 0.0, 0, 1, "AlphaOverLife.endAlpha")
                    alpha *= a + (b - a) * age_ratio
            if len(samples) < 180:
                samples.append({"position": [round(x, 4) for x in p], "color": "#%02x%02x%02x" % rgb,
                                "size": round(particle_size, 4), "life": round((1 - age_ratio) * alpha, 4),
                                "rotation": round(particle.get("rotation", 0.0), 3)})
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
