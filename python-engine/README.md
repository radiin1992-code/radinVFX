# radinVFX Python Engine

Independent cloud Python processing service for radinVFX. The browser remains a lightweight Three.js/WebGL editor; this service performs deterministic particle simulation and PNG flipbook baking.

## Run

```bash
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

## Endpoints
- `GET /health`
- `GET /v1/capabilities`
- `POST /v1/particles/simulate`
- `POST /v1/particles/bake` (returns a transparent PNG sprite sheet as base64)

Requests accept emitter fields (`rate`, `lifetime`, `speed`, `spreadAngle`, `particleSize`, `gravity`, `color`, `duration`, `fps`) plus optional `graph` and `links`. Limits are enforced server-side.


## Safe Python scene scripting

- `POST /v1/script/execute` accepts a `script` string and returns validated scene commands.
- The interpreter supports variables, bounded `for` loops, conditionals, arithmetic, f-strings, approved built-ins and selected `math` functions.
- The `scene` API creates objects and procedural meshes, applies modifiers/sculpt layers, edits indexed mesh elements, and adds animation/camera/timeline commands.
- It is an AST interpreter, not unrestricted Python: imports, `eval`, `exec`, file/network access, attribute mutation, function definitions and unbounded loops are rejected.
- Limits: 50 KB script, 10,000 interpreter steps, 400 values per range, and 500 scene commands.
