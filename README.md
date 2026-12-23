# radinVFX

Android-first, browser-based VFX authoring studio with an independent Streamable HTTP MCP endpoint.

## Run locally
```bash
npm install
npm start
```
Open `http://localhost:3000`. Health check: `/health`.

## Editor features
- Three.js scene viewport with orbit/zoom controls and grid.
- Add Part, MeshPart, Attachment, ParticleEmitter, Beam, Trail, PointLight, SpotLight, SurfaceLight and SpecialMesh scene entries.
- Edit object names, colors, transforms, dimensions and transparency.
- Live GPU point-particle preview with editable rate, lifetime, speed, spread, particle size and gravity.
- Transform keyframe timeline: capture position/rotation/scale keys, scrub and play a 10-second timeline with linear interpolation.
- Per-emitter modifier node chain with Force, Turbulence and Velocity Scale nodes. Nodes can be enabled, disabled, reordered and removed; they modify particle motion during Preview and are saved in project JSON.
- Save projects to browser local storage; import and export JSON project files. Keyframes are included in project JSON.

The particle simulation is a browser preview approximation; it does not reproduce Roblox rendering exactly. Timeline animation currently covers object transforms, not particle-property curves or a full node compositor.

## MCP connection
The editor's **Generate MCP token** button calls `POST /api/token`. The response contains a bearer token for an isolated scene. Connect an MCP client that supports Streamable HTTP to `/mcp` and provide `Authorization: Bearer <token>`.

Available tools: `scene_list`, `scene_add_object`, `scene_update_object`, `scene_remove_object`, `scene_clear`, `scene_export_json`.

## Important limitations
MCP projects and bearer tokens are currently held in server memory and reset when the service restarts; durable storage and multi-instance coordination are not yet implemented. The current MCP scene schema supports Roblox class names and basic object transforms/properties, but does not yet expose the full property surface of every Roblox VFX class. A Studio-validated RBXMX serializer and genuine binary RBXM export are not implemented. Beam/Trail visuals are guides, not full Roblox attachment-driven simulations. Node graph compositing, particle-property animation curves and advanced physics are not implemented yet.

This is an actively developed foundation, not a finished production VFX engine.