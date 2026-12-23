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
- Live GPU point-particle preview with editable rate, lifetime, speed, spread, particle size and gravity. Roblox export properties include custom asset texture URIs, LightEmission/LightInfluence, random rotation and rotation-speed ranges, and ZOffset.
- Transform keyframe timeline: capture position/rotation/scale keys, scrub and play a 10-second timeline with linear interpolation.
- Per-emitter particle modifier graph with Force, Turbulence, Velocity Scale, Drag, ground Collision, Color Over Life and Size Over Life. Nodes have connectable input/output ports, explicit links, topological execution ordering and cycle prevention; they modify the live particle preview and are saved in project JSON.
- Timeline keyframes can animate emitter rate, lifetime, speed, spread, particle size and gravity as well as object transforms.
- Authenticated bidirectional scene sync between the browser editor and MCP scene tools, so MCP-created or edited objects can appear in the open editor and local edits can be sent back to MCP. Scene structure validation is available in the UI and as the MCP `scene_validate` tool.
- Limited Roblox XML model export (`.rbxmx`) for Parts, ParticleEmitters, Attachments, native Beam and Trail instances (with generated endpoint attachments), and common lights. Beam/Trail references are serialized as Roblox `Ref` properties. Unsupported classes are reported as skipped; this is not binary `.rbxm`.
- Save projects to browser local storage with automatic periodic saves and a final save when the page is hidden or closed; import and export JSON project files. Keyframes are included in project JSON.

The particle simulation is a browser preview approximation; it does not reproduce Roblox rendering exactly. Timeline animation currently covers object transforms, not particle-property curves or a full node compositor.

## MCP connection
The editor's **Generate MCP token** button calls `POST /api/token`. The response contains a bearer token for an isolated scene. Connect an MCP client that supports Streamable HTTP to `/mcp` and provide `Authorization: Bearer <token>`. Tokens expire automatically after 24 hours, and expired tokens are cleaned up when new tokens are created. Regenerating a token revokes the previous token; the **Revoke token** action calls `DELETE /api/token` and invalidates that credential immediately. The service caps active in-memory tokens at 1,000.

Available tools: `scene_list`, `scene_add_object`, `scene_update_object`, `scene_remove_object`, `scene_clear`, `scene_add_graph_node`, `scene_remove_graph_node`, `scene_connect_graph_nodes`, `scene_disconnect_graph_nodes`, `scene_validate`, `scene_export_json`.

## Important limitations
MCP projects and bearer tokens are currently held in server memory and reset when the service restarts; durable storage and multi-instance coordination are not yet implemented. The current MCP scene schema supports Roblox class names, core transforms, and particle graph node editing, but does not yet expose the full property surface of every Roblox VFX class. The `.rbxmx` writer is a limited XML serializer and has not yet been validated by importing the output into Roblox Studio. Genuine binary RBXM export is not implemented. Some advanced preview graph nodes (especially force/turbulence/velocity behavior) are not translated one-to-one into native Roblox properties. Beam/Trail viewport visuals remain guides rather than full attachment-driven simulations. Native Beam/Trail XML has not yet been imported and verified in Roblox Studio. Node graph compositing, particle-property animation curves and advanced physics are not implemented yet.

This is an actively developed foundation, not a finished production VFX engine.