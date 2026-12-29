# radinVFX

Android-first, browser-based VFX authoring studio with an independent Streamable HTTP MCP endpoint.

## Android single-file delivery

The distributable editor is the root \`index.html\`. Run \`npm run build:standalone\` to inline the editor's HTML, CSS, and local JavaScript modules into that one file. GitHub Actions rebuilds and publishes this bundle whenever the source changes, and the smoke tests reject local \`/src\` or \`/styles\` runtime dependencies.

The app is online-first: Three.js modules are loaded from Google's gstatic CDN, while the Rust/WASM particle and Roblox binary serializer is loaded from the Cloudflare gateway's \`/wasm/\` route. The Android WebView therefore needs internet access and WebGL support. The final deliverable remains one HTML file; it is not an offline package containing every remote dependency.

## Copyright and source-code restrictions

Copyright (c) 2026 radinVFX. All rights reserved.

Unless a separate written permission or third-party license says otherwise, the radinVFX source code and project materials are proprietary and provided for public viewing/evaluation only. You may not copy, publish, redistribute, sublicense, sell, modify, or create derivative works from these materials without prior written permission from the copyright holder.

This notice does not override the licenses of third-party dependencies, fonts, assets, or other components. Their respective license terms continue to apply; see the dependency license notices before redistribution.

**Important:** a license is a legal restriction, not technical copy protection. If this repository is public, people can still view and download its source; the notice does not make public code unreadable or prevent copying at a technical level. To keep the source private, change the GitHub repository visibility to Private and keep credentials, signing keys, and secrets out of the repository. Code shipped to a browser or Android WebView can still be inspected by users, so never put secrets in the client bundle.

## Run locally
```bash
npm install
npm start
```
Open `http://localhost:3000`. Health check: `/health`.

## Multi-language engine architecture

radinVFX uses languages for real responsibilities instead of targeting arbitrary language percentages:

- **Rust → WebAssembly:** batch particle integration in the live preview, compiled by the Cloudflare Pages build script and loaded by the browser editor.
- **Python → cloud processing and procedural modeling:** deterministic effect-graph evaluation, transparent PNG flipbook baking, mesh diagnostics, and a restricted Python modeling sandbox through FastAPI.
- **TypeScript → editor core:** typed effect-graph validation, cycle detection, link integrity, and deterministic topological ordering. Cloudflare builds compile this module and inline it into the generated HTML; the source HTML keeps a compact JavaScript fallback so the Android HTML-to-APK workflow stays single-file.
- **JavaScript → editor runtime:** Three.js viewport, interaction, project state, and the WASM/API adapters.
- **WGSL → GPU shader foundation:** portable point-particle shader source for a future WebGPU renderer. The current Android-compatible preview still uses Three.js WebGL.
- **Luau → optional Roblox extension contracts:** typed graph shapes for Roblox-facing adapters; Luau is not required to run the independent editor.
- **HTML/CSS → Android wrapper UI:** a single HTML entry point remains compatible with HTML to APK Builder.

The Rust module is built to `dist/wasm/radinvfx_core.wasm` by `scripts/build-pages.sh`. The app falls back to its JavaScript integrator if the WASM asset cannot load. TypeScript graph-core regression tests, Rust tests, Python tests, Node/MCP smoke tests, and a WASM compile are included in GitHub Actions.

## Particle graph modifiers

The live editor, Python simulation/bake API, and MCP graph tools support these graph node types:

| Node | Behavior |
|---|---|
| Force | Constant XYZ acceleration |
| Turbulence | Seeded random acceleration in Python bake |
| VelocityScale | Time-scaled velocity multiplier |
| Drag | Exponential velocity damping |
| Attractor | Pull particles toward an XYZ point within a radius |
| Vortex | Tangential force around a vertical axis |
| Noise | Smooth procedural time-varying acceleration |
| Collision | Ground-plane bounce with restitution |
| ColorOverLife | Interpolate particle color over normalized lifetime |
| SizeOverLife | Interpolate particle size over normalized lifetime |

The TypeScript graph core, Cloudflare MCP endpoint, and editor share the same 25-node VFX graph type set. Validation checks unsupported node types, missing/duplicate IDs, dangling links, size limits, and cycles; the core also provides deterministic topological ordering. The engine currently limits each graph to 128 nodes and 512 links.

## Mesh Engine 10

The procedural mesh engine now includes 30 geometry presets: Sphere, Icosphere, UVSphere, Torus, TorusKnot, Cylinder, Cone, Capsule, Plane, Grid, Ring, Helix, Gear, Star, Heart, Crystal, Wedge, Brick, Pyramid, Octahedron, Prism, Pipe, Dome, Bowl, Vase, Mobius, Terrain, Stairs, Arrow and Diamond.

Its 24-operation modifier stack includes Subdivide, Weld/Merge, Extrude, Shell, Mirror X/Y/Z, Smooth, Relax, Inflate, Spherize, Flatten, Twist on all three axes, Bend, Taper, Wave, Noise, Displace, Decimate, Flip Normals, Center Pivot and Normalize. Mesh detail is bounded for mobile use, and procedural parameters/modifiers are stored in the scene project.

The Python service exposes `POST /v1/mesh/analyze` for validated mesh buffers. It reports bounds, vertex/triangle/edge counts, surface area, signed/absolute volume, boundary edges, non-manifold edges, degenerate faces and a watertightness check. Limits: 100,000 vertices and 300,000 triangles. This is a geometry diagnostic endpoint, not a claim that arbitrary meshes are automatically repaired.

The hierarchy offers per-object delete controls, the red Delete Selected action, Delete/Backspace keyboard support, and undo recovery. Buttons receive contextual icons, including the dedicated MCP connection glyph.

## AI organic modeling and Python Modeling Lab

The AI MCP toolset now includes `modeling_sculpt_asset`, which creates real editable smooth meshes from blended ellipsoids, tapered capsules/limbs, rounded boxes and torus forms. Additive shapes can melt together with smooth blending, while cut shapes carve sockets and cavities. The tool creates separately editable mesh objects for body parts, heads, ears, legs, paws, horns and tails, stores triangle geometry and UVs in the project, and enforces combined vertex/triangle budgets for mobile-safe scenes. This is a procedural implicit-surface builder, not a neural text-to-3D model or a guarantee of production-ready topology.

The Blender workspace includes a **Python Modeling Lab** with an editable script area, a saved local script, a runnable example, and a cloud **Run Python** action. Its restricted Python API supports `part()`, `ellipsoid()`, `capsule()`, `limb()`, `box()`, `torus()`, and `cut_ellipsoid()`, plus variables, `math`, conditionals and bounded `for` loops. The Python service returns procedural shape descriptions; the browser turns them into editable mesh buffers. The sandbox permits only `math`, has no filesystem or network access, and is intentionally not Blender's full `bpy` API. MCP also exposes `modeling_run_python` so ChatGPT can run the same scripts directly in the connected project.

The MCP animation tools include `animation_create_walk_cycle`, which creates an editable looping timeline clip from named left/right legs and optional arms, torso, head, tail and feet. It generates alternating limb swing, foot lift, torso bounce/sway, head stabilization and tail movement using each part's current transform as its rest pose. `animation_create_float_cycle` creates looping vertical hover/bob, sway and drift tracks for one or more objects. Both results are normal timeline clips that can be inspected, edited, previewed and exported. These are procedural transform animations; they do not automatically infer a complete anatomical rig or foot-contact physics.

## Animation runtime event synchronization

Animation clips support explicit `once`, `loop`, and `pingpong` playback modes. The generated Roblox Luau runtime evaluates keyframes and dispatches timeline events in forward or reverse traversal, including SFX play/stop, particle bursts, visibility changes, and supported property changes. Loop and ping-pong traversal splits large frame steps at each boundary so events are not skipped when a frame crosses multiple boundaries. Runtime catch-up is bounded to 128 segments per Heartbeat to prevent runaway work after severe stalls. MCP `animation_create`, `animation_update`, and `animation_play` accept `loop_mode`; the legacy boolean `loop` remains supported.

## UV islands and atlas packing

The UV workspace detects connected islands from shared triangle edges, reports per-island triangle and vertex membership, and packs islands into the 0–1 tile using a deterministic uniform-scale shelf packer with configurable padding. The packer preserves vertex order, triangle indices, and per-face colors. The MCP provides paged island inspection through `modeling_uv_islands` and applies atlas layouts through `modeling_uv_pack`. Atlas packing now evaluates deterministic 90-degree island rotations as well as axis-aligned placement, reports which islands were rotated, and keeps every packed UV inside the 0–1 tile. Seam painting and interactive per-island dragging are not yet implemented.

## Localized sculpt strokes

The Blender workspace includes direct viewport sculpting against raycast mesh hits, a surface-aligned brush cursor, smooth/linear/sharp/constant falloff, X/Y/Z mirror symmetry, and Inflate, Draw, Clay, Layer, Crease, Smooth, Flatten, Noise, Grab, Pinch and Twist brushes. Viewport strokes update editable mesh buffers and persist as one undoable history action. A bounded Uniform Dynamic Topology action subdivides the indexed mesh in shared-edge-consistent passes toward a target edge length, interpolates UVs, carries per-face colors to child triangles, and enforces iteration/triangle caps for mobile safety. It is uniform subdivision remeshing, not voxel remeshing or automatic topology welding. UV coordinates and face colors are preserved for sculpt operations that do not change topology.

## Skeletal rigging, skin weights and IK

The mesh inspector can create a seven-bone parented humanoid starter rig, calculate normalized automatic vertex weights, edit an individual vertex's bone influence, apply local quaternion bone poses, and reset to stored rest positions. The rigging engine validates bone IDs and parent cycles, caps influences at four per vertex, and applies linear-blend skinning without changing vertex count or UV indexing. The two-bone IK solver returns a reachable elbow/knee joint and clamps targets outside the chain's length range.

The MCP exposes `modeling_rig_create`, `modeling_rig_get`, `modeling_rig_set_weights`, `modeling_rig_paint_weights`, `modeling_rig_skin`, and `modeling_rig_ik_solve`. `modeling_rig_paint_weights` applies a real 3D radial brush to mesh vertices with smooth falloff and replace/add/subtract/smooth modes; smoothing uses explicit vertex adjacency. Every stroke re-normalizes weights and enforces the four-influence cap. The in-app rig panel includes exact per-vertex editing, a parameterized radial brush, and direct viewport painting. Enable Viewport Weight Paint, then tap or drag on the selected mesh: a Three.js raycast finds the surface hit, converts it to mesh-local coordinates, applies the radial brush to nearby vertices, and refreshes a per-bone blue-to-red vertex heatmap. A complete pointer stroke is one undo-history action and is persisted to the local project store when the stroke ends. Brush modes are replace/add/subtract/smooth; smoothing uses mesh-triangle adjacency. The brush still requires matching editable-mesh and viewport vertex topology; full IK pose binding to arbitrary animation tracks remains future work.

## Procedural PBR material graph

The mesh inspector includes an editable material node graph with RGB, Value, Multiply, Mix, Checker Texture, Noise Texture, Wave Texture, Voronoi Texture, Principled, and Material Output nodes. Procedural textures expose two colors, scale, and deterministic seed controls, and bake into 128×128 RGBA texture data; the evaluated DataTexture is applied to the live Three.js PBR material map. Texture nodes can be linked to Principled base color; RGB/scalar/math nodes feed base color, roughness, and metalness. The graph configuration is stored in each object's project properties, while generated pixel buffers are deterministically rebuilt from those settings.

The graph evaluator validates node IDs, supported node types, missing links, output connectivity, and cycles. It clamps physical surface values to safe ranges. MCP tools `modeling_material_graph_set` and `modeling_material_graph_get` validate, assign, and retrieve the same graph structure. This is a compact procedural PBR graph foundation; it is not yet a full Blender shader editor (no arbitrary GLSL node compilation, texture sampling nodes, UV texture painting, or full node-group system).

## Portable 3D asset import and export

The Android editor now imports local `.glb`, `.gltf`, `.fbx`, `.obj`, and supported `.zip` model bundles through the bundled Three.js format loaders. OBJ material libraries can be selected with their OBJ file; glTF companion buffers and textures can be selected together; ZIP bundles with GLB/glTF/FBX/OBJ entries are unpacked with entry-count, path-traversal, decompression-size, and CRC checks. Imported mesh transforms are baked into the local mesh buffer, while UVs, basic PBR values, embedded base-color pixels (when browser image decoding permits), mesh names, and per-face material colors are retained. The importer validates finite geometry, triangle indices, per-mesh and aggregate triangle limits, file count, and total selected bytes before adding objects. Multi-material texture layouts are simplified with a visible warning; skinned-mesh bind-pose skeletons and normalized skin weights are preserved, and compatible source quaternion/position tracks are retargeted onto imported rigged meshes in the editor timeline. Scale channels, unmatched bone names, arbitrary non-skin node hierarchies, and all FBX-specific metadata are not yet preserved.

Portable export includes self-contained glTF 2.0 JSON and binary GLB 2.0, plus an OBJ ZIP package containing per-object mesh files and a transform/material metadata manifest. OBJ is geometry-first and does not embed rig data. glTF/GLB exports rigged meshes with bone hierarchies, inverse-bind matrices, and JOINTS_0 / WEIGHTS_0 attributes. Imported FBX/glTF quaternion and position tracks can be retargeted to the editor rig timeline; exporting animated rig clips to glTF remains future work. Existing Rust/WASM Roblox binary `.rbxm` and `.rbxl` export remains a separate validated path. Project JSON import/export remains distinct from 3D asset import. Automated round-trip tests cover portable GLB geometry and rigged-mesh skin data; full-fidelity application round trips in Blender and Roblox Studio still require hands-on verification.

## Flipbook baking

The editor now bakes transparent PNG flipbooks directly with the browser Canvas API. **Bake Flipbook locally** runs a deterministic particle preview on the current device and exports an 8×8 sprite sheet without calling a hosted Python service, Render, or a paid API. The bake includes core emitter settings, multi-point color/size/transparency curves, particle rotation, time scaling, global drag, force/gravity, velocity and rotation-over-life, turbulence/noise, attraction/repulsion, vortex/tornado/orbit, spring, speed limits, collision/plane collision, wind, color-over-life, size-over-life, and alpha-over-life graph behavior. This keeps the Android web-wrapper workflow self-contained; particle counts and duration are capped to protect mobile devices. The `python-engine/` folder remains an optional reference implementation and is not required by the deployed editor.

## Editor features
- Three.js scene viewport with orbit, pan, pinch/scroll zoom, a Roblox-style studded Baseplate, and camera focus/reset.
- Studio-inspired Select / Move / Rotate / Scale gizmos with axis handles, viewport click-selection, Q/W/E/R/F shortcuts, optional translation/rotation/scale snapping, and World/Local axes. Empty scenes show a working Create first Part action. New Parts are larger, auto-selected, and framed in the viewport; mobile Add creates a visible Part.
- Roblox-style studded Baseplate floor and a visible Spawn pad in the viewport. The editor environment floor is a visual aid and is not included in model exports.
- Third-person Play mode: click **Play** to enter the scene with WASD/arrow-key movement, Space / touch jump, a follow camera, basic Part/MeshPart blocking, and mobile joystick controls. **Stop** returns to Edit mode and restores the previous particle-preview state. The start gate accepts a Roblox username only to look up and display public profile/avatar data; it does not sign in to the Roblox account or request account permissions. When Roblox's public avatar-3D endpoint returns an OBJ, the editor loads that avatar mesh; otherwise it falls back to the local animated rig. This is a Three.js preview runtime, not Roblox's engine: it does not execute Luau, Roblox Humanoid/Animator, full Roblox physics, replication, or multiplayer.
- Add Part, MeshPart, Attachment, ParticleEmitter, Beam, Trail, PointLight, SpotLight, SurfaceLight and SpecialMesh scene entries. Mesh Studio generates 30 procedural shapes with adjustable detail and a 24-operation modifier stack, including subdivision, merge, extrude, shell, axis mirrors, relax, inflate, spherize, twist, bend, taper, wave, displacement, decimation and normal tools. Mesh surfaces expose roughness, metalness, emissive glow, wireframe and flat-shading controls.
- Edit object names, colors, transforms, dimensions and transparency from Properties or by dragging the 3D gizmos. MeshPart and SpecialMesh support live procedural geometry in the browser viewport. External Roblox mesh asset URIs are retained as metadata but are not downloaded or decoded by the browser preview.
- Undo / Redo history for editor mutations, Duplicate / Delete actions, Ctrl/Cmd+Z and Ctrl/Cmd+Y, Ctrl+D, and Delete/Backspace shortcuts. New scenes clear their old animation tracks. The transform tools use Three.js TransformControls and are an original implementation inspired by the documented Rustudio interaction model; no Rustudio source files are copied.
- Live GPU particle preview with Point, Sphere, Box and Mesh Surface emission (sampling the selected procedural MeshPart/SpecialMesh), plus editable rate, lifetime, speed, spread, particle size and gravity. Roblox export properties include custom asset texture URIs, LightEmission/LightInfluence, random rotation and rotation-speed ranges, and ZOffset.
- Transform and property keyframe timeline with editable cubic-Bezier easing handles, curve visualization, scrubbing, playback, pose copy/paste, mirror/reverse/bake controls, and reusable motion presets.
- Atmosphere and lighting controls: distance fog, layered animated height fog, procedural clouds, rain, snow, storm lightning, sunset, day/night sun and moon, realtime soft shadows, per-object shadow flags, ambient fill, and manually captured 64/128/256-pixel live scene reflection probes with a procedural fallback.
- Beam and Trail previews: curved additive Beam ribbons use width and curve settings; Trails record moving-object history into fading ribbons with reusable dynamic geometry buffers for lower allocation overhead.
- Per-emitter particle modifier graph with Force, Turbulence, Velocity Scale, Drag, ground Collision, Color Over Life and Size Over Life. Nodes have connectable input/output ports, explicit links, topological execution ordering and cycle prevention; they modify the live particle preview and are saved in project JSON.
- Timeline keyframes can animate emitter rate, lifetime, speed, spread, particle size and gravity as well as object transforms.
- Authenticated bidirectional scene sync between the browser editor and MCP scene tools, so MCP-created or edited objects can appear in the open editor and local edits can be sent back to MCP. Scene structure validation is available in the UI and as the MCP `scene_validate` tool.
- Roblox model export: the editor stages supported instances and references in validated RBXMX XML, then the Rust/WASM bridge parses that model into the shared Roblox DOM and serializes a genuine binary `.rbxm` with Rojo's `rbx_binary` crate. The binary bytes are decoded again before download to verify the container. Current staged classes include Parts, ParticleEmitters, Attachments, native Beam and Trail instances (with generated endpoint attachments), and common lights; Beam/Trail references are serialized as Roblox `Ref` properties. Unsupported classes and preview-only VFX graph behaviors are reported rather than silently represented as native engine behavior. The XML `.rbxmx` export remains available as a debug/interchange option.
- Save projects to browser local storage with automatic periodic saves and a final save when the page is hidden or closed; import and export JSON project files. Keyframes are included in project JSON.

Procedural mesh geometry and its modifier stack are saved in project JSON and rendered in the browser. Mesh Surface emission is currently a browser-preview feature; Python flipbook baking supports Point, Sphere and Box origins. The current Roblox XML export does not convert arbitrary generated topology into a native Roblox MeshPart asset; external mesh URIs still require a valid Roblox asset. Live reflection probes use a manually captured scene cube map (64/128/256 resolution) and a procedural studio fallback; captures are not continuous and a single global environment is used rather than spatially blended probes. The particle simulation is a browser preview approximation; it does not reproduce Roblox rendering exactly. Play mode is also a lightweight local Three.js preview with simple movement, gravity, basic Part/MeshPart blocking, and a follow camera; it is not the Rustudio/Roblox engine, does not execute Luau, and does not provide full Roblox physics, character controllers, replication, or multiplayer. Timeline animation remains limited to the properties exposed by the editor; the curve editor provides cubic-Bezier easing rather than a full arbitrary multi-channel graph editor. The render compositor includes bloom, vignette, color grading, chromatic aberration, grain, lens distortion, focus blur, anamorphic flare, lens dirt, optical halos and screen-space light shafts. Particle layers have blend/depth/order controls and a stack manager; these are not a general-purpose Nuke-style node compositor.

## Roblox account and avatar preview

The start gate uses Roblox's public username lookup to resolve a profile and retrieve public avatar preview data. A username is not an account login and does not prove account ownership. The avatar-3D API is beta and may return no OBJ for some accounts; in that case Play falls back to the locally animated rig. The loaded OBJ is a visual mesh preview and does not contain Roblox's original skeletal animation.

## Cloudflare gateway and MCP connection

The Cloudflare Worker `radinvfx-mcp-gateway` is deployed on the account's `radiin1992.workers.dev` subdomain. It is a streaming HTTP gateway to the Cloudflare Pages origin; the browser editor uses the same gateway for scene synchronization. Project scenes, animation data, and version history are persisted through Cloudflare Pages Functions and D1.

## MCP connection and ChatGPT OAuth

The public Streamable HTTP MCP URL is:

`https://radinvfx-mcp-gateway.radiin1992.workers.dev/mcp`

The editor's **Generate MCP token** button calls `POST /api/token` through the gateway and stores a stable project-owner token in this browser. That token is used by the editor's scene sync and to approve a ChatGPT OAuth connection. It is not a static credential to paste into ChatGPT's connector authentication field.

For ChatGPT's **Add custom MCP server** flow:
1. Enter the public MCP URL above.
2. Select **OAuth** authentication.
3. Continue to the radinVFX authorization page when ChatGPT opens it.
4. Copy the project token from the radinVFX connection panel and paste it into the radinVFX authorization page.
5. Approve access. The authorization server uses OAuth 2.1 authorization code with PKCE S256, one-time authorization codes, short-lived access tokens, and rotating refresh tokens.

The OAuth authorization server publishes protected-resource and authorization-server discovery metadata, supports Dynamic Client Registration, and stores client, authorization-code, and refresh-token records in D1. Access tokens are audience-bound to the public MCP resource. Revoking the project token invalidates subsequent MCP access and refresh attempts. Legacy static bearer tokens remain supported for existing MCP clients, but ChatGPT should use OAuth.

The Worker source is maintained in `cloudflare/worker.js`. The account currently has no Cloudflare-managed DNS zone, so the gateway uses its `workers.dev` address rather than a custom domain.

The current MCP surface is grouped into project inspection/validation, scene editing, procedural mesh creation and topology editing (vertex/edge/triangle operations and sculpt), VFX emitters/graphs/attachments, animation clips/tracks/keyframes/events and playback, hair systems, and procedural SFX design/layer editing/rendering/attachment. Use `engine_capabilities` to discover the exact tool names and input schemas supported by the deployed gateway; this avoids relying on a stale hard-coded list when the tool surface evolves. SFX WAV rendering and Luau export are available, but a rendered WAV still needs to be uploaded as a Roblox audio asset before Roblox can play it.

## Native RBXM through Roblox Studio

A Studio bridge plugin is provided at [studio-plugin/radinVFX-Studio-Bridge.lua](studio-plugin/radinVFX-Studio-Bridge.lua). **Setup:** open Roblox Studio on a computer, create a local plugin Script from this source, save/enable it, then open the **radinVFX** toolbar widget. In radinVFX, choose **Export JSON project**, copy the complete downloaded JSON text, paste it into the plugin's text area, and choose **Import into Workspace + Save .rbxm**. The plugin creates native Roblox Instances and invokes Studio's native save-selection dialog to write a genuine binary model file. This Studio-only path is separate from the browser's XML exporter and requires Roblox Studio; it has not yet been executed in a live Studio session.

The bridge supports Part, MeshPart (requires a valid mesh asset URI), SpecialMesh, Attachment, ParticleEmitter, Beam, Trail, PointLight, SpotLight, and SurfaceLight. The browser binary exporter now stages Part, MeshPart (with a valid mesh asset URI), SpecialMesh, Attachment, ParticleEmitter, Beam, Trail, and Point/Spot/Surface Lights; attachments, particle emitters, lights, and SpecialMesh children are preserved under exported Part/MeshPart hosts where supported. It imports Parts before Attachments and effects, resolves Attachment parents and Beam/Trail endpoints by object ID (with name fallback), and no longer creates dummy Beam/Trail endpoints. ParticleEmitter import covers native ranges and sequences, acceleration, drag, shape/orientation, wind/velocity inheritance, time scale, squash, and flipbook settings. Unsupported particle graph forces remain warnings rather than being silently misrepresented; unsupported classes and MeshParts without a mesh asset are reported.

## Important limitations
Project scenes, animation clips, version history, and OAuth authorization records use Cloudflare D1 persistence through Cloudflare Pages Functions. The deployed Pages MCP endpoint does not require a Render service or Render storage credentials. The Cloudflare MCP schema exposes the expanded ParticleEmitter shape, motion, sequence, and flipbook controls, plus graph editing. Some advanced particle graph forces are still preview-only and are not converted one-to-one into Roblox native emitter properties. The browser `.rbxm` button now converts the staged Roblox DOM into a real binary stream using Rojo's `rbx_binary` crate in Rust/WASM and decodes it again as a structural round-trip check. The Studio bridge remains available as an alternate native import/save path. Some advanced preview graph nodes (especially force/turbulence/velocity behavior) are not translated one-to-one into native Roblox properties. Beam viewport previews render curved additive ribbons from their width and curve settings. Trail previews record movement history and generate fading ribbons. Both can now bind to real Attachment objects selected by ID in the inspector, and the XML exporter preserves those references rather than inventing replacement endpoints. Preview texture sampling, exact Roblox replication, and native Beam/Trail behavior remain approximations. Native Beam/Trail XML has not yet been imported and verified in Roblox Studio. The compositor now has a persistent ordered image-flow node chain for Bloom Composite, Vignette, and Color/Lens Grade; arbitrary branching/merge nodes and user-authored shader nodes are not yet implemented. Timeline channels now keep independent cubic-Bezier curves for transforms, color, transparency, emitter values, and light values, and baking preserves those per-channel curves. The curve editor supports direct pointer/touch dragging of both Bezier handles, with numeric sliders retained for precise adjustments. Advanced physical simulation remains approximate.

This is an actively developed foundation, not a finished production VFX engine.

## Current Roblox export coverage

The browser editor's binary `.rbxm` pipeline stages a Roblox model document for Parts, MeshParts, SpecialMeshes, ParticleEmitters, Attachments, Beams, Trails, and Point/Spot/Surface Lights before Rust/WASM binary serialization; the `.rbxmx` button remains a human-readable debug export. ParticleEmitter export includes numeric ranges, multi-point color/size/transparency/squash sequences, acceleration, drag, emission direction, orientation, emitter shape, wind/velocity inheritance, time scale, and flipbook layout/mode. Attachments are emitted as real instances under their parent Part where possible; Beam and Trail `Attachment0`/`Attachment1` properties reference those same exported instances. Beam export includes widths, curve sizes, segments, Z offset, texture URI/mode/length/speed, and light settings. Trail export includes lifetime, minimum length, width-scale and transparency sequences, texture settings, and light settings. Light export includes brightness, range, enabled state, shadows, and cone angle/face where applicable.

The Roblox Studio bridge imports parent Parts before Attachments and effects, resolves Beam/Trail references by object ID (with name fallback), and maps native ParticleEmitter ranges, sequences, shape, motion, and flipbook properties before opening Studio's native save-selection dialog for a genuine binary `.rbxm` file. The exporter and plugin source are covered by automated tests, including a binary serializer round-trip. Actual compatibility still requires opening the generated `.rbxm` in Roblox Studio; that live application import has not yet been performed.


## Hosting

The browser studio is served from **Cloudflare Pages** at https://radinvfx-studio.pages.dev. The public MCP gateway is a Cloudflare Worker and routes requests to the Pages origin. GitHub is connected to the Cloudflare Pages project so updates to the frontend can trigger deployments.


### Browser build artifacts

The Rust WebAssembly runtime and its `wasm-bindgen` browser loader are generated and validated by the GitHub Actions `rust-core` job, then packaged by Cloudflare Pages from `public/wasm/`. The Pages build does not compile native C dependencies inside its restricted build container.


### Roblox part physics flags

Part and MeshPart objects expose `Anchored`, `CanCollide`, `CanTouch`, and `CanQuery` in the inspector. The binary RBXM/RBXL serializer preserves these flags; generated attachment-host Parts remain anchored and non-collidable. Play-mode character collision checks respect `CanCollide`.

## Release verification

The Android single-file bundle is generated from the source modules and checked by `npm run build:standalone` and `npm test`. The CI release pipeline also runs the Python engine tests, Rust serializer round-trip tests, the `wasm32-unknown-unknown` build, and `wasm-bindgen` browser-loader generation. The app still needs final hands-on verification in the Android HTML-to-APK Builder/WebView and an import check in Roblox Studio; those device/application checks must not be reported as passed until actually performed.


### Direct viewport sculpting

The Blender workspace includes an optional touch-first viewport sculpt mode for editable `SpecialMesh` and `MeshPart` objects. Enable **Direct viewport sculpting**, choose Inflate, Smooth, Flatten, Noise, Grab, Pinch, or Twist, set Smooth, Linear, Sharp, or Constant brush falloff, then drag directly across the selected surface. The brush raycasts against the visible mesh, converts hit points and normals into mesh-local coordinates, applies a radial smooth falloff, updates the live geometry, and records one undo snapshot per drag. Sculpted vertex data is persisted with the project. The pure sculpt engine is covered by `tests/sculpt-engine.test.mjs`.


### Timeline-driven VFX emission

Timeline events can start or stop continuous emission on a selected ParticleEmitter without disabling the particle system itself. Stopping emission leaves already spawned particles alive to finish their lifetime; starting emission resets the emitter accumulator for a clean restart. Existing bounded burst events remain available alongside attached SFX playback and visibility/property events. VFX start/stop events validate their target type and are saved with the project.


Animation JSON export (format version 4) preserves the complete timeline event list together with playback speed and loop mode. This keeps authored attached-SFX playback, VFX emission start/stop, particle bursts, visibility changes and supported property events alongside keyframe tracks when transferring an animation project.


### Timeline playback and VFX/SFX synchronization
- Timeline event markers can trigger attached spatial SFX playback/stop and reversible SFX volume fades, ParticleEmitter start/stop/bursts, visibility changes, and supported object-property changes. SFX gain automation updates the attached emitter for future playback and ramps an active Web Audio voice; reverse playback restores the captured prior gain. Event markers are saved with the project and can optionally fire during reverse playback.
- Playback traversal is handled by a tested bounded segment engine. Large frame stalls can cross multiple loop or ping-pong boundaries without losing event order; once playback clamps at its end, loop mode wraps through time zero, and ping-pong reverses direction at each endpoint.
- Excessive catch-up is capped to protect mobile responsiveness, and the timeline reports when a frame exceeded the safe catch-up budget.

Animation JSON import restores versioned timeline events, playback speed, and loop mode as well as object/character tracks. Imported events are filtered by supported action, stable target ID, finite timestamp, and clip bounds; unrelated declared file formats are rejected before editor state is changed.


### Sculpt mirror symmetry
Direct viewport sculpting supports independent X, Y, and Z mirror axes around the selected object's local origin. Enable one or more axes in the Sculpt panel; each brush sample is mirrored across the selected planes, and mirrored grab displacement and brush orientation are reflected consistently. Symmetry preferences are saved with the project. This is brush symmetry for the current mesh origin, not automatic topology welding or a live symmetry modifier.


### Surface-aware sculpt brush preview
- Direct viewport sculpting now displays a live torus cursor over the selected editable mesh while the pointer moves across its surface.
- The preview raycasts the same visible geometry used by sculpt strokes, aligns its plane to the hit surface normal, and scales to the configured brush radius in world space.
- The cursor hides when the pointer leaves the viewport, the selected object changes, sculpting is disabled, or the pointer is no longer over the mesh. It does not participate in mesh geometry, exports, or project data.
- UI regression tests cover cursor creation, surface alignment, radius scaling, and visibility lifecycle. Device-level touch verification remains pending.


### Expanded Blender workspace and modifier controls
- Added a sticky, touch-scrollable workspace shelf that jumps directly to Modeling, Edit Mode, Modifiers, Sculpt, UV, Shading, and Rigging sections in the selected mesh inspector.
- The modifier library now has a live search field across the full mesh modifier catalog.
- Modifier stack entries now have independent enable/disable toggles, editable strength, duplicate, reorder, and remove actions.
- Array and radial-array modifiers expose editable copy count and spacing in the stack.
- Modifier enabled state is persisted in project data and the mesh engines skip disabled entries without changing the source geometry.
- Regression tests cover disabled/enabled modifier evaluation in both typed and browser mesh engines, plus workspace navigation and stack controls.
- This is a broader mobile Blender-style tool surface, not a claim of full Blender feature parity.


### Blender edit selection and multi-vertex transforms
- Added explicit Vertex Mode and Face Mode controls in the mesh Edit Mode workspace.
- Vertex selection supports viewport point picking, comma-separated index sets, compact Select All state for dense meshes, and clearing the selection.
- Selected vertices can be merged through the existing topology operation.
- Added a shared multi-vertex transform operation in both typed and browser mesh engines: translation and axis scale are applied around the selected set's centroid, leaving unselected vertices untouched.
- The edit panel exposes per-axis Move and Scale controls for the active selection.
- Regression tests cover selected-only movement, untouched unselected vertices, empty-selection rejection, browser-engine parity, and UI controls.
- Viewport edge picking is available; persistent selected-edge highlighting and a full Blender-style component overlay remain future work.


### Blender Edge Mode and topology editing
- Added a deterministic unique-edge table derived from triangle topology in both typed and browser mesh engines.
- Edge Mode exposes edge-index selection and real Split, Move, and Collapse operations.
- Split inserts a midpoint and rewrites every incident triangle while retaining face colors and interpolated UV coordinates.
- Move translates both edge endpoints together; Collapse merges the endpoints through the existing validated vertex-weld operation.
- Added regression tests for unique edge listing, midpoint creation, incident-face subdivision, endpoint movement, collapse, invalid edge indices, and browser/typed engine parity.
- Edge Mode now supports viewport edge picking: tapping a visible triangle selects the nearest of its three real topology edges and updates the editable edge index. A persistent edge-highlight overlay remains future work.


### Android orientation and touch-panel reliability
- Mobile navigation now enters a 1.25-second quiet period after orientation changes; pointer and click events during the viewport transition are ignored to prevent Android WebView ghost taps from activating Create or another workspace.
- Rotation settling closes panels/docks repeatedly across animation frames and delayed viewport resize events, then releases the rotation lock.
- The mobile dock is made inert while closed and explicitly re-enabled when opened.
- Panel and dock close controls close on pointerdown as well as click, improving reliability on touch WebViews.
- The New Project dialog now has a dedicated accessible × close button and Escape-key handling in addition to Cancel and backdrop dismissal.
- Added CI regression tests for rotation suppression, panel/dock close behavior, dialog close accessibility, and rotation-lock hit testing.
- Physical Android device rotation testing is still required; CI verifies source contracts and generated standalone HTML, not OEM-specific touch behavior.


### Roblox model, animation, SFX and Blender interoperability
- Added a bounded, dependency-free RBXMX/RBXLX XML parser. It reads nested Roblox Content URLs, model hierarchy, Part transforms/size/color, MeshPart asset references, SpecialMesh metadata, Attachments, lights, ParticleEmitter sequences, Sound properties, SoundEffect DSP parameters, Beam and Trail metadata. Unsupported Roblox instance classes are reported as skipped instead of being silently represented as editable objects.
- Added binary RBXM/RBXL decoding in the Rust/WASM core by reading Roblox binary DOM and serializing it to XML before scene conversion. The browser bridge exposes this through the new radinvfx_rbxm_import ABI; generated WASM bindings must be refreshed when the Rust source is published.
- ZIP model bundles can now be extracted with path traversal, encrypted-entry, size, compression-method and CRC checks before routing Roblox model files or ordinary 3D assets to the appropriate importer.
- Added Roblox KeyframeSequence XML export from the character animation editor and import back into the character clip. JSON timeline export/import remains available for full RADINVFX tracks, easing, VFX/SFX events and playback settings.
- Python VFX cloud graph evaluator now covers the complete 25-node TypeScript graph type set, including gravity/spring/force fields, wind, curl noise, orbit/tornado, speed limiting and alpha/rotation/size/color over life. Deterministic regression tests exercise the complete set.
- Added Blender Python scene export for editable mesh geometry, UVs, PBR material values, embedded base-color textures, transforms, lights, rig hierarchy/weights where rig data is present, timeline animation keys, VFX graph metadata/native particle setup where supported, and spatial speaker attachment points.
- Blender particle lifetime graph export includes a bounded per-particle bake for SizeOverLife, ColorOverLife, AlphaOverLife, and RotationOverLife. Each particle's own birth time/lifetime drives its animated mesh-instance scale, object color, and alpha; sampling continues through the configured particle lifetime (bounded by the scene end), and copied per-emitter materials read per-object color/alpha without mutating source materials. Duplicate native particle rendering is disabled for successfully baked emitters. The current safety cap is 256 particle slots per emitter; larger systems remain on the native particle path with a Blender console warning. This is a generated Blender Python workflow and still requires execution in a supported Blender version for runtime verification.
- Added Blender ZIP package export that includes the generated scene script, rendered SFX WAV assets, animation/VFX/SFX timeline markers and a manifest. The Blender script loads those WAVs for speaker objects, creates supported native particle systems, and auto-saves a native .blend project beside the extracted package when run.
- Known boundaries: public Roblox MeshPart and FileMesh MeshId assets are resolved through a restricted Cloudflare Pages proxy, with a 16-unique-asset, 32 MB-per-asset, and 64 MB-per-import client limit; Roblox FileMesh versions 1.00–6.00 and version 7.00 Draco-compressed COREMESH payloads are decoded by the local parser; v7 decoder delivery uses the Three.js Draco worker from Google's gstatic CDN; FBX/glTF skinned-mesh bind-pose skeletons and normalized per-vertex skin weights (up to four influences) are imported into the editor rig; compatible quaternion/position animation tracks are retargeted into the scene timeline, while scale tracks and unmatched bone names remain unsupported; Roblox SoundId publishing still requires uploading the rendered WAV to Roblox and assigning the resulting asset ID; Blender's particle API varies by version and graph metadata is preserved even where native particle conversion is unavailable; native .blend import is not provided in the editor, so bring Blender files back through GLB/FBX/OBJ export. Android/WebView and actual Blender/Roblox Studio round-trip tests remain necessary.


## Interchange status (2026-12-28)

- **Rigged GLB/glTF export:** the portable exporter writes skin joint nodes, inverse-bind matrices, normalized JOINTS_0 / WEIGHTS_0 attributes, and animation samplers/channels from per-object rig timeline tracks. The same data is included in GLB because GLB packages the same glTF document and binary buffer.
- **Blender animation export:** Blender scene packages now keyframe imported per-object rig rotation and translation tracks on their generated armatures, in addition to object transform tracks and character-clip animation.
- **Still not native:** `.blend` is Blender's application project format and is not parsed inside the browser editor. Open it in Blender and export GLB/FBX/OBJ before importing it into RADINVFX. Roblox FileMesh v1.00–7.00 parsing is implemented, including v7 Draco through the online decoder worker; automatic remote MeshId resolution is implemented through the restricted Cloudflare asset proxy; the existing Roblox XML/binary model import preserves MeshId references and warns when source geometry is unavailable.
- **Validation boundary:** CI can validate source code, generated scripts, and format-level round trips. It cannot certify Blender GUI behavior, Roblox Studio import fidelity, or Android WebView touch/orientation without running those applications on real devices.

- FileMesh v7.00 support uses Three.js `DRACOLoader` with its decoder assets loaded from Google's gstatic CDN. The offline/no-network path is therefore not supported for v7 decoding; local v1–6 files do not need the remote decoder.

- Remote Roblox MeshPart / SpecialMesh FileMesh references in imported RBXMX/RBXLX/RBXM/RBXL scenes are resolved through `/api/roblox-mesh`, a fixed-host Asset Delivery proxy. The browser resolver deduplicates IDs and caps a single import at 16 unique assets, 32 MB per asset, and 64 MB total; unsupported asset IDs remain visible as warnings rather than placeholder geometry.


Blender particle life baking is transactional per emitter. Failed partial instances are removed and native rendering remains enabled; if no live particles are sampled, the native emitter is preserved.


## Mesh cleanup tools (2026-12-28)

The modeling workspace exposes **Clean & Weld Mesh**. It merges coincident vertices while keeping UV-distinct vertices separate, removes zero-area/degenerate and duplicate triangles, compacts unused vertices, and preserves per-face colors and compatible UV data. The mesh engine also exposes area-weighted vertex-normal recalculation for downstream shading tools. Cleanup reports merged vertices and removed faces in the returned mesh metadata. This is a geometry repair pass, not a substitute for manifold repair, automatic hole filling, or voxel remeshing.


## Global studio command palette

The editor includes a searchable command palette available from the **Search** control in the top bar or with **Ctrl/⌘ + K**. It indexes core workspace navigation, project save/storage/lobby actions, scene validation, import/export commands, MCP settings, viewport controls, undo/redo, and keyframe insertion. Results are filtered as you type; keyboard navigation, Enter-to-run, and Escape-to-close are supported. Commands are discovered from available controls, so unavailable actions are not shown.


## Studio preferences

A persistent **Settings** panel is available in the editor toolbar. It controls the live Three.js viewport renderer: quality profile, pixel-ratio cap, shadow-map enablement, tone mapping (ACES Filmic / Linear / None), exposure, and viewport background color. Applying preferences updates the active renderer and scene immediately and stores the choices in device-local storage. Reset restores device-aware defaults. Antialiasing is selected at renderer creation and cannot be toggled after startup; changing that option requires a renderer restart and is intentionally not presented as a live setting.


## AI MCP control of the editor

The authenticated project MCP toolset exposes the editor's existing scene/modeling, mesh topology and UV, material graph, rigging, VFX graph, animation timeline, hair, procedural SFX, validation, checkpoint and export workflows as individual AI-callable tools. The connected editor already synchronizes scene changes through its project token.

Two additional project-scoped MCP tools expose the live Studio Preferences panel:

- `studio_preferences_get` reads quality profile, pixel-ratio cap, shadow maps, tone mapping, exposure and viewport background.
- `studio_preferences_set` validates and writes those settings. The open editor polls the authenticated `/api/studio/preferences` endpoint and applies remote AI changes automatically (normally within one polling interval, about 3.5 seconds).

Preferences are isolated by project token. They are not global settings for other users or projects. The preferences table is created on first use by the Cloudflare D1 worker/API. The browser continues to retain a device-local copy for startup.

MCP scene/modeling/VFX/SFX/animation operations edit the cloud project state and the connected editor reconciles scene changes on its existing sync cycle. This does not mean every UI gesture or every renderer-only transient state is exposed as an MCP operation; only the operations advertised in the MCP tool list are callable. A branch build must be deployed to the Cloudflare Pages/Worker and gateway services before a production MCP client can use newly added tools.

### Authenticated animation synchronization API
- Added `GET /api/studio/animations` and `PUT /api/studio/animations`, scoped to the caller's project token and the same animation records used by MCP tools.
- The API validates clip, track, keyframe, event and playback payloads, limits request size to 2 MiB, and rejects invalid data before persistence.
- The editor polls the authenticated endpoint and converts the selected MCP clip into its native timeline tracks, mesh-face keys and event markers. MCP-authored changes are applied to the open editor on the next poll (about 3.5 seconds), and editor-side timeline edits are serialized back into the same MCP clip store. The bridge compares local and remote snapshots before writing; when both sides change between polls, it loads the MCP version while preserving the device-local project autosave, and reports a sync conflict in the Timeline status.

### Full editor appearance and viewport controls
- The Settings panel now includes three real themes: Atelier, Midnight and High Contrast, plus Comfortable/Compact interface density.
- Viewport controls include grid/axes visibility, triangulated mesh overlay, transform snapping and background color, alongside render quality, pixel ratio, shadow maps, tone mapping and exposure.
- Project workflow controls include local autosave intervals (1/2/5/10/15 seconds), undo history capacity (20–200 snapshots), and optional delete confirmation.
- Desktop workspace controls set the Objects and Properties panel widths and independently collapse either panel; panel visibility and widths are restored from the saved workspace layout on the next launch. Viewport frame-rate preferences offer 30/45/60 FPS or uncapped rendering to balance smoothness, mobile heat and battery use; MCP can change the same setting. An optional live performance HUD reports measured viewport FPS, draw calls, rendered triangles, scene object count, geometries and textures; the setting is synchronized through the project preferences API and MCP.
- Navigation and accessibility controls adjust orbit, zoom and pan sensitivity independently, and offer a reduced-motion mode for editor interface transitions.
- Settings are stored locally and synchronized through the authenticated project preferences API. The MCP tools `studio_preferences_get` and `studio_preferences_set` expose appearance, viewport, rendering, autosave, configurable 5/10/15/30/60-minute cloud checkpoints, undo, delete confirmation and panel-width preferences; the open editor applies remote changes on its next preferences poll.
- The standalone Android HTML build bundles the editor styles and scripts; no extra stylesheet or script download is required for these controls.

## Scene export formats

The mobile export dialog supports Roblox binary/place outputs, GLB, glTF, OBJ package, STL, and ASCII FBX. The FBX writer is an independent radinVFX implementation rather than copied RuForma source. It writes one FBX mesh/model/material set per visible mesh object, triangulated topology, per-vertex normals, UVs, local transforms, diffuse color, opacity, roughness and metalness values. It enforces the active engine profile's triangle budget and honors selected-only / hidden-object filtering in the editor.

FBX is currently a **static-mesh interchange export**. Image textures, animation tracks, lights, particle/beam/trail systems, and full node/constraint semantics are not embedded; the exporter and compatibility checker report those omissions. Use GLB/glTF when scene animation, embedded image textures, skins or supported light data must travel with the model. OBJ remains a ZIP package with MTL, supported image files and a manifest; STL remains geometry-only. The export UI describes these differences instead of presenting all formats as feature-equivalent.
