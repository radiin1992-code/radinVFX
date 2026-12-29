# radinVFX Python Engine

Independent cloud Python processing service for radinVFX. It performs deterministic particle simulation, PNG flipbook baking, mesh analysis, and restricted procedural modeling-script execution. The browser remains the Three.js/WebGL editor and converts returned shape descriptions into editable mesh buffers.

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

## Python modeling sandbox

Scripts may import only `math` and use bounded `range()` loops, variables, tuples/lists, conditionals and print. The modeling API is:

```python
import math

body = part("Body", color="#d7d9e2", detail=24)
ellipsoid(body, at=(0, 0, 0), size=(2, 1, 1), blend=0.2)
limb(body, at=(0, 0, 0), to=(0, 1, 0), radius=0.2, end_radius=0.05)
cut_ellipsoid(body, at=(0, 0, 0), size=(0.2, 0.2, 0.2))
```

The sandbox exposes no filesystem, network, package installation, arbitrary imports, or Blender `bpy`. It returns shape descriptions; the browser or authenticated MCP worker generates the final editable triangle meshes. Scripts are limited to 20,000 characters, 24 parts, 48 shapes per part and 2,000 total range iterations.
