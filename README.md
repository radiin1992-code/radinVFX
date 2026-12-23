# radinVFX
Android-first browser VFX editor with an independent MCP endpoint.

## Run
```bash
npm install
npm start
```
Open the root URL; health check is `/health`.

## MCP
POST `/api/token` creates an isolated bearer token. Connect to `/mcp` using `Authorization: Bearer <token>` in an MCP client supporting Streamable HTTP. Tools: scene_list, scene_add_object, scene_remove_object, scene_clear, scene_export_json.

## Current limitations
The editor has a Three.js preview, object creation, transform/color editing, local-device JSON save and JSON export. MCP scenes are in-memory and reset on restart. The timeline, complete Roblox property parity, validated RBXMX and binary RBXM export are not implemented. This is an early foundation, not a finished production engine.