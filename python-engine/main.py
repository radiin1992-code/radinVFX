from __future__ import annotations

import ast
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
SUPPORTED_NODES = {"Force", "Gravity", "Spring", "PlaneCollision", "SineForce", "VelocityOverLife", "RotationOverLife", "Turbulence", "VelocityScale", "Drag", "Attractor", "Repulsor", "RadialForce", "Vortex", "Tornado", "Dampen", "SpeedLimit", "Noise", "CurlNoise", "Wind", "Orbit", "Collision", "ColorOverLife", "SizeOverLife", "AlphaOverLife"}


@app.get("/health")
def health():
    return {"ok": True, "service": "radinVFX Python Engine", "runtime": "python", "version": "0.1.0"}


@app.get("/v1/capabilities")
def capabilities():
    return {
        "engine": "radinVFX Python Engine",
        "version": "0.1.0",
        "operations": ["particle_simulation", "particle_bake_png", "effect_graph_evaluation", "mesh_analysis", "restricted_python_modeling"],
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



MODEL_SCRIPT_LIMIT = 20000
MODEL_SCRIPT_RANGE_LIMIT = 2000
MODEL_PART_LIMIT = 24
MODEL_SHAPE_LIMIT = 48
MODEL_MATH_ATTRIBUTES = {"pi", "tau", "sin", "cos", "tan", "sqrt", "radians", "degrees", "floor", "ceil", "fabs"}


class _ModelScriptValidator(ast.NodeVisitor):
    allowed_nodes = (
        ast.Module, ast.Expr, ast.Assign, ast.AugAssign, ast.For, ast.If, ast.IfExp,
        ast.BinOp, ast.UnaryOp, ast.BoolOp, ast.Compare, ast.Name, ast.Load, ast.Store,
        ast.Constant, ast.List, ast.Tuple, ast.Dict, ast.Call, ast.Attribute, ast.Subscript,
        ast.Slice, ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow,
        ast.USub, ast.UAdd, ast.Not, ast.And, ast.Or, ast.Eq, ast.NotEq, ast.Lt, ast.LtE,
        ast.Gt, ast.GtE, ast.In, ast.NotIn, ast.Import, ast.alias, ast.keyword, ast.Break,
        ast.Continue, ast.Pass, ast.JoinedStr, ast.FormattedValue, ast.ListComp,
        ast.comprehension,
    )

    def __init__(self):
        self.function_names = set()

    def generic_visit(self, node):
        if not isinstance(node, self.allowed_nodes):
            raise HTTPException(422, f"Python modeling script uses a restricted syntax: {type(node).__name__}")
        super().generic_visit(node)

    def visit_Name(self, node):
        if node.id.startswith("_") or "__" in node.id:
            raise HTTPException(422, "Private names and Python internals are not available in the modeling sandbox")

    def visit_Attribute(self, node):
        if not isinstance(node.value, ast.Name) or node.value.id != "math" or node.attr not in MODEL_MATH_ATTRIBUTES:
            raise HTTPException(422, "Only approved math.* functions and constants are available")
        self.visit(node.value)

    def visit_BinOp(self, node):
        if isinstance(node.op, ast.Pow):
            if not isinstance(node.right, ast.Constant) or not isinstance(node.right.value, (int, float)) or abs(node.right.value) > 8:
                raise HTTPException(422, "Power operations require a literal exponent between -8 and 8")
        if isinstance(node.op, ast.Mult):
            for left, right in ((node.left, node.right), (node.right, node.left)):
                if isinstance(left, (ast.List, ast.Tuple)) and isinstance(right, ast.Constant) and isinstance(right.value, int) and right.value > 1000:
                    raise HTTPException(422, "List and tuple repetition is limited to 1,000 items")
                if isinstance(left, ast.Constant) and isinstance(left.value, str) and isinstance(right, ast.Constant) and isinstance(right.value, int) and right.value > 10000:
                    raise HTTPException(422, "String repetition is limited to 10,000 characters")
        self.generic_visit(node)

    def visit_AugAssign(self, node):
        if isinstance(node.op, ast.Mult):
            raise HTTPException(422, "In-place multiplication is not available in the modeling sandbox")
        self.generic_visit(node)

    def visit_Import(self, node):
        if len(node.names) != 1 or node.names[0].name != "math" or node.names[0].asname not in (None, "math"):
            raise HTTPException(422, "Only 'import math' is allowed in the modeling sandbox")


def _safe_model_vector(value, label, default):
    if value is None:
        value = default
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise HTTPException(422, f"{label} must contain three numbers")
    result = []
    for item in value:
        try:
            number = float(item)
        except (TypeError, ValueError, OverflowError):
            raise HTTPException(422, f"{label} must contain finite numbers")
        if not math.isfinite(number) or abs(number) > 10000:
            raise HTTPException(422, f"{label} must contain finite numbers within ±10000")
        result.append(number)
    return result


def _run_modeling_script(payload: dict) -> dict:
    code = payload.get("code")
    if not isinstance(code, str) or not code.strip():
        raise HTTPException(422, "Provide a Python modeling script")
    if len(code) > MODEL_SCRIPT_LIMIT:
        raise HTTPException(413, f"Python modeling script is limited to {MODEL_SCRIPT_LIMIT} characters")
    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise HTTPException(422, f"Python syntax error on line {exc.lineno}: {exc.msg}")
    validator = _ModelScriptValidator()
    validator.visit(tree)

    objects = []
    printed = []
    range_budget = {"used": 0}
    def safe_range(*args):
        try:
            values = range(*[int(v) for v in args])
        except (TypeError, ValueError, OverflowError):
            raise HTTPException(422, "range() needs integer arguments")
        size = len(values)
        range_budget["used"] += size
        if size > 500 or range_budget["used"] > MODEL_SCRIPT_RANGE_LIMIT:
            raise HTTPException(422, f"Python script loops are limited to {MODEL_SCRIPT_RANGE_LIMIT} total range iterations")
        return values

    def safe_import(name, globals=None, locals=None, fromlist=(), level=0):
        if name != "math" or level:
            raise HTTPException(422, "Only the math module can be imported")
        return math

    by_name = {}
    def part(name, color="#b8b8c8", position=(0, 0, 0), rotation=(0, 0, 0), scale=(1, 1, 1), material="standard", detail=24):
        label = str(name).strip()[:64]
        if not label:
            raise HTTPException(422, "Part names cannot be empty")
        if len(objects) >= MODEL_PART_LIMIT:
            raise HTTPException(422, f"A Python script can create at most {MODEL_PART_LIMIT} mesh parts")
        if label in by_name:
            raise HTTPException(422, f"Part name already exists: {label}")
        if not isinstance(color, str) or not __import__("re").fullmatch(r"#[0-9a-fA-F]{6}", color):
            raise HTTPException(422, f"Part {label} needs a six-digit hex color")
        item = {"name": label, "color": color.lower(), "position": _safe_model_vector(position, "position", [0, 0, 0]), "rotation": _safe_model_vector(rotation, "rotation", [0, 0, 0]), "scale": _safe_model_vector(scale, "scale", [1, 1, 1]), "material": str(material)[:32], "detail": max(12, min(40, int(detail))), "shapes": []}
        if any(v <= 0 for v in item["scale"]):
            raise HTTPException(422, "Part scale values must be positive")
        objects.append(item)
        by_name[label] = item
        return label

    def add_shape(target, shape_type, **kwargs):
        item = by_name.get(str(target))
        if item is None:
            raise HTTPException(422, f"Unknown part: {target}. Create it with part() first.")
        if len(item["shapes"]) >= MODEL_SHAPE_LIMIT:
            raise HTTPException(422, f"Part {target} has reached the {MODEL_SHAPE_LIMIT}-shape limit")
        shape = {"type": shape_type}
        for key in ("at", "to", "size"):
            if key in kwargs:
                shape[key] = _safe_model_vector(kwargs[key], key, [0, 0, 0] if key != "size" else [1, 1, 1])
        for key in ("radius", "end_radius", "tube_radius", "blend", "round"):
            if key in kwargs and kwargs[key] is not None:
                try:
                    value = float(kwargs[key])
                except (TypeError, ValueError, OverflowError):
                    raise HTTPException(422, f"{key} must be a finite number")
                if not math.isfinite(value):
                    raise HTTPException(422, f"{key} must be a finite number")
                shape[key] = max(0, min(1000, value))
        color = kwargs.get("color")
        if color is not None:
            if not isinstance(color, str) or not __import__("re").fullmatch(r"#[0-9a-fA-F]{6}", color):
                raise HTTPException(422, "Shape color must be a six-digit hex value")
            shape["color"] = color.lower()
        if kwargs.get("operation") == "cut":
            shape["operation"] = "cut"
        item["shapes"].append(shape)
        return len(item["shapes"])

    def ellipsoid(target, at=(0, 0, 0), size=(1, 1, 1), color=None, blend=0):
        return add_shape(target, "ellipsoid", at=at, size=size, color=color, blend=blend)
    def capsule(target, at=(0, 0, 0), to=(0, 1, 0), radius=.2, end_radius=None, color=None, blend=0):
        return add_shape(target, "capsule", at=at, to=to, radius=radius, end_radius=end_radius, color=color, blend=blend)
    def limb(target, at=(0, 0, 0), to=(0, 1, 0), radius=.2, end_radius=None, color=None, blend=0):
        return capsule(target, at, to, radius, end_radius, color, blend)
    def box(target, at=(0, 0, 0), size=(1, 1, 1), color=None, blend=0, round=0):
        return add_shape(target, "box", at=at, size=size, color=color, blend=blend, round=round)
    def torus(target, at=(0, 0, 0), radius=.5, tube_radius=.1, color=None, blend=0):
        return add_shape(target, "torus", at=at, radius=radius, tube_radius=tube_radius, color=color, blend=blend)
    def cut_ellipsoid(target, at=(0, 0, 0), size=(1, 1, 1)):
        return add_shape(target, "ellipsoid", at=at, size=size, operation="cut")

    safe_builtins = {
        "range": safe_range, "len": len, "min": min, "max": max, "abs": abs,
        "round": round, "sum": sum, "enumerate": enumerate, "zip": zip,
        "int": int, "float": float, "str": str, "bool": bool, "print": lambda *v: printed.append(" ".join(map(str, v))),
        "__import__": safe_import,
    }
    scope = {"__builtins__": safe_builtins, "math": math, "part": part, "ellipsoid": ellipsoid,
             "capsule": capsule, "limb": limb, "box": box, "torus": torus,
             "cut_ellipsoid": cut_ellipsoid}
    try:
        exec(compile(tree, "<radinVFX-model-script>", "exec"), scope, scope)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, f"Python modeling script failed: {type(exc).__name__}: {str(exc)[:240]}")
    if not objects:
        raise HTTPException(422, "The script ran but did not create any parts. Use part() and add geometry with ellipsoid(), limb(), capsule(), box() or torus().")
    for item in objects:
        if not item["shapes"] or not any(shape.get("operation") != "cut" for shape in item["shapes"]):
            raise HTTPException(422, f"Part {item['name']} needs at least one additive shape")
    return {"ok": True, "engine": "radinVFX Python modeling sandbox", "object_count": len(objects),
            "shape_count": sum(len(item["shapes"]) for item in objects), "objects": objects,
            "printed": printed[:100], "sandbox": {"network": False, "filesystem": False, "imports": ["math"], "range_iterations": range_budget["used"]}}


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


@app.post("/v1/modeling/run")
def run_modeling_script(payload: dict):
    return _run_modeling_script(payload)


@app.post("/v1/mesh/analyze")
def analyze_mesh(payload: dict):
    return _mesh_metrics(payload)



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
                elif kind == "Gravity":
                    v[0] += _number(node.get("x"), 0, -50, 50, "Gravity.x") * dt
                    v[1] += _number(node.get("y"), -9.81, -50, 50, "Gravity.y") * dt
                    v[2] += _number(node.get("z"), 0, -50, 50, "Gravity.z") * dt
                elif kind == "Wind":
                    v[0] += _number(node.get("x"), 1, -50, 50, "Wind.x") * dt
                    v[1] += _number(node.get("y"), 0, -50, 50, "Wind.y") * dt
                    v[2] += _number(node.get("z"), 0, -50, 50, "Wind.z") * dt
                elif kind == "SineForce":
                    amp = _number(node.get("amplitude"), 1, -50, 50, "SineForce.amplitude")
                    freq = _number(node.get("frequency"), 1, 0, 100, "SineForce.frequency")
                    force = math.sin(particle["age"] * freq * math.tau) * amp * dt
                    axis = str(node.get("axis", "y")).lower()
                    if axis in ("x", "all"): v[0] += force
                    if axis in ("y", "all"): v[1] += force
                    if axis in ("z", "all"): v[2] += force
                elif kind == "Spring":
                    delta = [_number(node.get(k), 0, -100, 100, "Spring."+k) - p[i] for i,k in enumerate(("x","y","z"))]
                    stiffness = _number(node.get("stiffness"), 4, 0, 100, "Spring.stiffness")
                    damping = _number(node.get("damping"), .4, 0, 20, "Spring.damping")
                    for i in range(3): v[i] += (delta[i] * stiffness - v[i] * damping) * dt
                elif kind == "VelocityOverLife":
                    a = _number(node.get("startScale"), 1, 0, 10, "VelocityOverLife.startScale")
                    b = _number(node.get("endScale"), 1, 0, 10, "VelocityOverLife.endScale")
                    ratio = max(0.0, min(1.0, particle["age"] / max(particle["life"], 1e-6)))
                    factor = max(0.0, a + (b-a)*ratio) ** dt
                    v[:] = [component*factor for component in v]
                elif kind in ("Repulsor", "RadialForce"):
                    dx = p[0] - _number(node.get("x"), 0, -100, 100, kind+".x")
                    dy = p[1] - _number(node.get("y"), 0, -100, 100, kind+".y")
                    dz = p[2] - _number(node.get("z"), 0, -100, 100, kind+".z")
                    distance = math.sqrt(dx*dx+dy*dy+dz*dz)
                    radius = _number(node.get("radius"), 8, .1, 200, kind+".radius")
                    strength = _number(node.get("strength"), 5, -100, 100, kind+".strength")
                    if 1e-6 < distance < radius:
                        amount = strength * max(0,1-distance/radius) * dt / distance
                        v[0] += dx*amount; v[1] += dy*amount; v[2] += dz*amount
                elif kind in ("Tornado", "Orbit", "Vortex"):
                    dx = p[0] - _number(node.get("x"), 0, -100, 100, kind+".x")
                    dz = p[2] - _number(node.get("z"), 0, -100, 100, kind+".z")
                    distance = math.sqrt(dx*dx+dz*dz)
                    radius = _number(node.get("radius"), 8, .1, 200, kind+".radius")
                    strength = _number(node.get("strength"), 3, -100, 100, kind+".strength")
                    if 1e-6 < distance < radius:
                        amount = strength * max(0,1-distance/radius) * dt / distance
                        v[0] += -dz*amount; v[2] += dx*amount
                        if kind == "Tornado": v[1] += _number(node.get("lift"), 1, -30, 30, "Tornado.lift") * dt
                elif kind == "CurlNoise":
                    strength = _number(node.get("strength"), 1, 0, 50, "CurlNoise.strength")
                    frequency = _number(node.get("frequency"), 1, .05, 30, "CurlNoise.frequency")
                    x,y,z = [q*frequency for q in p]
                    v[0] += math.sin(y+particle["age"])*math.cos(z)*strength*dt
                    v[1] += math.sin(z+particle["age"])*math.cos(x)*strength*dt
                    v[2] += math.sin(x+particle["age"])*math.cos(y)*strength*dt
                elif kind == "Dampen":
                    factor = math.exp(-_number(node.get("amount"), .5, 0, 20, "Dampen.amount") * dt)
                    v[:] = [component*factor for component in v]
                elif kind == "SpeedLimit":
                    maximum = _number(node.get("maxSpeed"), 10, .01, 500, "SpeedLimit.maxSpeed")
                    current_speed = math.sqrt(sum(component*component for component in v))
                    if current_speed > maximum: v[:] = [component*maximum/current_speed for component in v]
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
                if node.get("enabled") is False or node.get("type") not in ("Collision", "PlaneCollision"):
                    continue
                floor = _number(node.get("floorY", node.get("planeY")), 0, -100, 100, "PlaneCollision.floorY")
                if p[1] < floor:
                    p[1] = floor
                    restitution = _number(node.get("restitution"), 0, 0, 1, "Collision.restitution")
                    v[1] = abs(v[1]) * restitution
                    v[0] *= 0.82
                    v[2] *= 0.82
            age_ratio = max(0.0, min(1.0, particle["age"] / particle["life"]))
            rgb = color
            particle_size = size
            particle_rotation = particle.get("rotation", 0.0)
            particle_alpha = 1.0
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
                elif node.get("type") == "RotationOverLife":
                    a = _number(node.get("startRotation"), 0, -3600, 3600, "RotationOverLife.startRotation")
                    b = _number(node.get("endRotation"), 360, -3600, 3600, "RotationOverLife.endRotation")
                    particle_rotation = math.radians(a + (b-a)*age_ratio)
                elif node.get("type") == "AlphaOverLife":
                    a = _number(node.get("startAlpha"), 1, 0, 1, "AlphaOverLife.startAlpha")
                    b = _number(node.get("endAlpha"), 0, 0, 1, "AlphaOverLife.endAlpha")
                    particle_alpha = a + (b-a)*age_ratio
            if len(samples) < 180:
                samples.append({"position": [round(x, 4) for x in p], "color": "#%02x%02x%02x" % rgb, "size": round(particle_size, 4), "rotation": round(particle_rotation, 5), "alpha": round(particle_alpha, 4), "life": round(1 - age_ratio, 4)})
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
