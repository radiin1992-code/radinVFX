# radinVFX

Android-first, browser-based VFX authoring studio with an independent Streamable HTTP MCP endpoint.

## Android single-file delivery

The distributable editor is the root \`index.html\`. Run \`npm run build:standalone\` to inline the editor's HTML, CSS, and local JavaScript modules into that one file. GitHub Actions rebuilds and publishes this bundle whenever the source changes, and the smoke tests reject local \`/src\` or \`/styles\` runtime dependencies.

The app is online-first: Three.js modules are loaded from jsDelivr, while the Rust/WASM particle and Roblox binary serializer is loaded from the Cloudflare gateway's \`/wasm/\` route. The Android WebView therefore needs internet access and WebGL support. The final deliverable remains one HTML file; it is not an offline package containing every remote dependency.

## Run locally
```bash
npm install
npm start
```
Open `http://localhost:3000`. Health check: `/health`.

## RuForma-inspired editor architecture

The editor follows the useful workflow patterns of RuForma Studio—one persistent scene, a live 3D viewport, non-destructive mesh editing, animation/VFX/SFX workspaces, and explicit validation before export—while keeping radinVFX's own implementation and data formats.

- **Blender-style modeling:** Three.js viewport and the procedural mesh engine keep editable vertex/index geometry, UVs, face colors, and modifier settings in the project. Rust/WASM ABI v10 validates and analyzes indexed mesh buffers (topology, degenerate faces, surface area and bounds), runs eleven topology-preserving procedural deformation kernels, and performs indexed triangle subdivision with shared-edge midpoint reuse, deterministic smoothing/relax passes, center/normalize, triangle winding reversal and seam-safe per-corner UV projection (box, XY, XZ and YZ) before Roblox export; it does not claim to be the full Blender application or a complete Blender file writer.
- **UV mapping:** Rust/WASM generates normalized per-corner UV coordinates for box and planar XY/XZ/YZ projections. Splitting vertices at triangle corners preserves projection seams; the same operation is available to MCP agents as `modeling_mesh_generate_uv`.
- **VFX:** particle emitters, layered effect settings, graph operators, deterministic preview data, and Roblox-facing export remain separate from mesh objects while sharing scene attachment references.
- **SFX:** the procedural audio engine authors layered oscillator/noise/sample designs, renders stereo PCM WAV, and stores sound attachment metadata against scene objects.
- **Animation:** timeline tracks, keyframes, easing, and event markers can target scene objects and coordinate VFX/SFX triggers.
- **Baseplate:** the viewport can add a real 512×512 Roblox Part with a studded preview, Grass material, anchored/collidable properties, and Studs/Inlet surfaces. The same surface settings are included in RBXM/RBXL XML export; the play preview uses scene part bounds for ground height.

The baseplate is a scene object, not just a decorative viewport grid. The grid toggle remains independent.

## Blood SDF organic remeshing

The mesh editor's **Blood · Organic SDF Remesh** panel can replace a selected editable mesh with an indexed surface generated from smooth-unioned ellipsoid, capsule, rounded-box and torus distance fields. The presets include Creature, Blob, Tentacle and Organic Armor. Sampling is bounded for mobile memory use, and the marching-tetrahedra surface receives seam-aware per-corner box UVs without discarding its shared indexed topology. The editor validates the result and checks for boundary edges, non-manifold edges, winding conflicts and degenerate faces before accepting it; the previous geometry remains available through undo.

The Blood WASM kernel is built and tested separately from the editor bundle. On a production Pages deployment, the Cloudflare gateway proxies `/wasm/radinvfx_blood.wasm` to the Pages static asset. The PR CI verifies the actual Blood WASM-to-mesh pipeline, including closed indexed topology; the publishing job places the verified Rust and Blood browser runtimes together on `main`. This is an online feature and requires the deployed WASM asset.

## Multi-language engine architecture

radinVFX uses languages for real responsibilities instead of targeting arbitrary language percentages:

- **Rust → WebAssembly:** batch particle integration, indexed-mesh validation and topology diagnostics, eleven topology-preserving mesh modifier kernels, indexed triangle subdivision, deterministic smoothing/relax, center/normalize, normal reversal and seam-safe UV projection, plus the RBXM/RBXL binary serializer; compiled for the browser and loaded by the editor.
- **Python → cloud processing:** deterministic effect-graph evaluation and transparent PNG flipbook baking through FastAPI.
- **TypeScript → editor core:** typed effect-graph validation, cycle detection, link integrity, and deterministic topological ordering. Cloudflare builds compile this module and inline it into the generated HTML; the source HTML keeps a compact JavaScript fallback so the Android HTML-to-APK workflow stays single-file.
- **JavaScript → editor runtime:** Three.js viewport, interaction, project state, and the WASM/API adapters.
- **WGSL → GPU shader foundation:** portable point-particle shader source for a future WebGPU renderer. The current Android-compatible preview still uses Three.js WebGL.
- **Luau → optional Roblox extension contracts:** typed graph shapes for Roblox-facing adapters; Luau is not required to run the independent editor.
- **HTML/CSS → Android wrapper UI:** a single HTML entry point remains compatible with HTML to APK Builder.

The Rust module is compiled to WebAssembly and processed with the matching `wasm-bindgen` browser glue. The app dynamically loads `radinvfx_core.js` and `radinvfx_core_bg.wasm` from the Cloudflare gateway, and falls back to JavaScript particle and mesh paths if either asset cannot load. TypeScript graph-core regression tests, Rust tests, Python tests, Node/MCP smoke tests, and a WASM compile are included in GitHub Actions.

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

## Skeletal rigging, weight paint and animation

The Blender workspace includes a real skeletal-rig workflow for editable meshes:

- Create a seven-bone starter humanoid rig, then add custom child bones under any selected parent to build creature-specific hierarchies.
- Generate automatic inverse-distance skin weights, normalized to one with at most four bone influences per vertex.
- Paint weights directly on the 3D viewport with a radial brush (replace, add, subtract and adjacency-aware smooth), plus a per-vertex heatmap.
- Pose bones with quaternion-based local rotations and translations; the mesh deforms with linear-blend skinning from immutable rest positions.
- Solve a two-bone IK target and key bone poses directly into the animation timeline. Playback interpolates bone rotations with shortest-path quaternion slerp; timeline baking preserves skeletal pose tracks.
- Portable glTF/GLB export writes `JOINTS_0`, `WEIGHTS_0`, the bone hierarchy, inverse-bind matrices and skeletal animation channels. The export validator checks skin and animation references.

MCP agents can create complete custom rigs and operate them with `modeling_rig_create`, `modeling_rig_auto_weights`, `modeling_rig_paint_weights`, `modeling_rig_pose`, `modeling_rig_reset_pose`, `modeling_rig_analyze` and `modeling_rig_solve_ik`. Topology-changing edits invalidate the old weight layout; the editor and MCP require weights to be recalculated before painting or posing again.

This is a practical skeletal foundation, not a complete Blender rigging system: automatic humanoid detection, multi-chain IK/constraints, advanced deformers and Roblox Studio round-trip verification remain separate work.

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

Procedural mesh geometry and its modifier stack are saved in project JSON and rendered in the browser. Mesh Surface emission is currently a browser-preview feature; Python flipbook baking supports Point, Sphere and Box origins. Custom procedural meshes without an uploaded Roblox asset are exported as editable Roblox surface assemblies: coplanar rectangular faces are merged into thin Parts, while remaining triangles become paired WedgeParts. This is native Roblox geometry, not an embedded MeshPart asset. It preserves per-face color where the source has face colors, but cannot preserve UV textures, normal maps, smooth vertex shading, or arbitrary shader materials. The browser conversion currently enforces a 3,000-triangle per-object safety budget so expanded RBXMX input remains within the Rust/WASM serializer's memory limits; higher-detail meshes must be simplified before export. External MeshPart URIs still require a valid Roblox asset. Live reflection probes use a manually captured scene cube map (64/128/256 resolution) and a procedural studio fallback; captures are not continuous and a single global environment is used rather than spatially blended probes. The particle simulation is a browser preview approximation; it does not reproduce Roblox rendering exactly. Play mode is also a lightweight local Three.js preview with simple movement, gravity, basic Part/MeshPart blocking, and a follow camera; it is not the Rustudio/Roblox engine, does not execute Luau, and does not provide full Roblox physics, character controllers, replication, or multiplayer. Timeline animation remains limited to the properties exposed by the editor; the curve editor provides cubic-Bezier easing rather than a full arbitrary multi-channel graph editor. The render compositor includes bloom, vignette, color grading, chromatic aberration, grain, lens distortion, focus blur, anamorphic flare, lens dirt, optical halos and screen-space light shafts. Particle layers have blend/depth/order controls and a stack manager; these are not a general-purpose Nuke-style node compositor.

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

Available tools: `scene_list`, `scene_add_object`, `scene_update_object`, `scene_remove_object`, `scene_clear`, `scene_add_graph_node`, `scene_remove_graph_node`, `scene_connect_graph_nodes`, `scene_disconnect_graph_nodes`, `scene_validate`, `scene_export_json`, `engine_capabilities`, `scene_bake_particles`, `project_version_list`, `project_version_create`, `project_version_restore`.

## Native RBXM through Roblox Studio

A Studio bridge plugin is provided at [studio-plugin/radinVFX-Studio-Bridge.lua](studio-plugin/radinVFX-Studio-Bridge.lua). **Setup:** open Roblox Studio on a computer, create a local plugin Script from this source, save/enable it, then open the **radinVFX** toolbar widget. In radinVFX, choose **Export JSON project**, copy the complete downloaded JSON text, paste it into the plugin's text area, and choose **Import into Workspace + Save .rbxm**. The plugin creates native Roblox Instances and invokes Studio's native save-selection dialog to write a genuine binary model file. This Studio-only path is separate from the browser's XML exporter and requires Roblox Studio; it has not yet been executed in a live Studio session.

The bridge supports Part, MeshPart (requires a valid mesh asset URI), SpecialMesh, Attachment, ParticleEmitter, Beam, Trail, PointLight, SpotLight, and SurfaceLight. The browser binary exporter stages Part, MeshPart (with a valid mesh asset URI or native geometry fallback), SpecialMesh, Attachment, ParticleEmitter, Beam, Trail, and Point/Spot/Surface Lights; attachments, particle emitters, lights, and SpecialMesh children are preserved under exported Part/MeshPart hosts where supported. It imports Parts before Attachments and effects, resolves Attachment parents and Beam/Trail endpoints by object ID (with name fallback), and no longer creates dummy Beam/Trail endpoints. ParticleEmitter import covers native ranges and sequences, acceleration, drag, shape/orientation, wind/velocity inheritance, time scale, squash, and flipbook settings. Unsupported particle graph forces remain warnings rather than being silently misrepresented; unsupported classes and MeshParts without a mesh asset are reported.

## Important limitations
Project scenes, animation clips, version history, and OAuth authorization records use Cloudflare D1 persistence through Cloudflare Pages Functions. The deployed Pages MCP endpoint does not require a Render service or Render storage credentials. The Cloudflare MCP schema exposes the expanded ParticleEmitter shape, motion, sequence, and flipbook controls, plus graph editing. Some advanced particle graph forces are still preview-only and are not converted one-to-one into Roblox native emitter properties. The browser `.rbxm` button now converts the staged Roblox DOM into a real binary stream using Rojo's `rbx_binary` crate in Rust/WASM and decodes it again as a structural round-trip check. The Studio bridge remains available as an alternate native import/save path. Some advanced preview graph nodes (especially force/turbulence/velocity behavior) are not translated one-to-one into native Roblox properties. Beam viewport previews render curved additive ribbons from their width and curve settings. Trail previews record movement history and generate fading ribbons. Both can now bind to real Attachment objects selected by ID in the inspector, and the XML exporter preserves those references rather than inventing replacement endpoints. Preview texture sampling, exact Roblox replication, and native Beam/Trail behavior remain approximations. Native Beam/Trail XML has not yet been imported and verified in Roblox Studio. The compositor now has a persistent ordered image-flow node chain for Bloom Composite, Vignette, and Color/Lens Grade; arbitrary branching/merge nodes and user-authored shader nodes are not yet implemented. Timeline channels now keep independent cubic-Bezier curves for transforms, color, transparency, emitter values, and light values, and baking preserves those per-channel curves. The curve editor supports direct pointer/touch dragging of both Bezier handles, with numeric sliders retained for precise adjustments. Advanced physical simulation remains approximate.

This is an actively developed foundation, not a finished production VFX engine.

## Current Roblox export coverage

The browser editor's binary `.rbxm` pipeline stages a Roblox model document for Parts, MeshParts, SpecialMeshes, ParticleEmitters, Attachments, Beams, Trails, and Point/Spot/Surface Lights before Rust/WASM binary serialization. Custom procedural meshes without a Roblox MeshId are converted to native rectangular Parts and WedgeParts, using the same rectangular-face optimization and wedge-pair construction pattern as RuForma Studio; the `.rbxmx` button remains a human-readable debug export. ParticleEmitter export includes numeric ranges, multi-point color/size/transparency/squash sequences, acceleration, drag, emission direction, orientation, emitter shape, wind/velocity inheritance, time scale, and flipbook layout/mode. Attachments are emitted as real instances under their parent Part where possible; Beam and Trail `Attachment0`/`Attachment1` properties reference those same exported instances. Beam export includes widths, curve sizes, segments, Z offset, texture URI/mode/length/speed, and light settings. Trail export includes lifetime, minimum length, width-scale and transparency sequences, texture settings, and light settings. Light export includes brightness, range, enabled state, shadows, and cone angle/face where applicable.

The Roblox Studio bridge imports parent Parts before Attachments and effects, resolves Beam/Trail references by object ID (with name fallback), and maps native ParticleEmitter ranges, sequences, shape, motion, and flipbook properties before opening Studio's native save-selection dialog for a genuine binary `.rbxm` file. The exporter and plugin source are covered by automated tests, including a binary serializer round-trip. Actual compatibility still requires opening the generated `.rbxm` in Roblox Studio; that live application import has not yet been performed.


## Hosting

The browser studio is served from **Cloudflare Pages** at https://radinvfx-studio.pages.dev. The public MCP gateway is a Cloudflare Worker and routes requests to the Pages origin. GitHub is connected to the Cloudflare Pages project so updates to the frontend can trigger deployments.


### Browser build artifacts

The Rust WebAssembly runtime is compiled, processed with the matching `wasm-bindgen` CLI, and validated by the GitHub Actions `rust-core` job. Its generated JavaScript import glue and binary are packaged by Cloudflare Pages from `public/wasm/`. The Pages build packages the verified Rust binary and generated browser glue; Rust compilation and binding generation happen in GitHub Actions.


### Roblox part physics flags

Part and MeshPart objects expose `Anchored`, `CanCollide`, `CanTouch`, and `CanQuery` in the inspector. The binary RBXM/RBXL serializer preserves these flags; generated attachment-host Parts remain anchored and non-collidable. Play-mode character collision checks respect `CanCollide`.

## Release verification

The Android single-file bundle is generated from the source modules and checked by `npm run build:standalone` and `npm test`. The CI release pipeline also runs the Python engine tests, Rust serializer round-trip tests, and the `wasm32-unknown-unknown` build plus direct WebAssembly ABI smoke tests. The app still needs final hands-on verification in the Android HTML-to-APK Builder/WebView and an import check in Roblox Studio; those device/application checks must not be reported as passed until actually performed.


## Live AI agent in the 3D viewport

When an MCP client initializes, radinVFX records its advertised client name for that project and displays a small animated block avatar in the live scene. The avatar is separate from project geometry and is not included in Roblox exports. Its identity tag follows its world-space position and reports its current activity.

The MCP agent tools are:
- `agent_get_state`: read the connected client identity, current position, activity and command.
- `agent_set_status`: set the visible status and activity label.
- `agent_move_to`: move the avatar to any world-space XYZ coordinate.
- `agent_follow_object`: follow an object by exact ID or name.
- `agent_observe`: move an independent AI inspection camera to a world-space position, aim at a target, and return a real rendered scene image. This does not move the user's camera.
- `agent_screenshot`: capture the independent AI camera's current view.
- `agent_stop`: stop movement or following.

Agent state is stored per authenticated MCP project in the Cloudflare D1 database. The editor sends a small heartbeat with the avatar position and activity; screenshot data is cleared from persistent state after it has been returned to the MCP client. The observation camera uses a 480 × 270 render target to limit mobile GPU and network cost.

## Organic creature generation and experimental Blood kernel

The MCP tool `modeling_create_creature` builds one continuous local triangle mesh from signed-distance shapes. Shapes currently include `Ball`, `Limb`, and `Box`; `Add` blends them together, `Cut` carves away material, `Keep` intersects the current result, and `mirror` creates a matching shape across the X axis. The result is one scene `MeshPart` with UV coordinates and a bounded triangle budget, rather than a collection of separate Parts.

Example shape recipe (pass as the `shapes` field to the MCP tool):

```json
{
  "name": "Stone Golem",
  "position": [0, 3, 0],
  "detail": 22,
  "blend": 0.2,
  "color": "#8b9baf",
  "shapes": [
    { "form": "Ball", "how": "Add", "at": [0, 0, 0], "size": [2.4, 2.8, 1.7] },
    { "form": "Ball", "how": "Add", "at": [0, 1.65, 0], "size": [1.35, 1.3, 1.25] },
    { "form": "Limb", "how": "Add", "at": [-0.85, 0.45, 0], "to": [-1.25, -0.85, 0], "radius": 0.42, "end_radius": 0.3, "mirror": true },
    { "form": "Limb", "how": "Add", "at": [-0.45, 2.05, 0], "to": [-0.7, 2.65, 0], "radius": 0.2, "end_radius": 0.04, "mirror": true },
    { "form": "Ball", "how": "Cut", "at": [0, 1.7, -0.61], "size": [0.8, 0.24, 0.3] }
  ]
}
```

This generator is still a foundation rather than a finished sculpting suite. The editor now has localized Inflate, Smooth, Flatten, Grab, Pinch, Twist and Noise brush operations with radius/falloff, and a viewport surface-pick action applies a brush stamp at the tapped mesh position without discarding the custom geometry. Continuous drag-sculpt strokes, remeshing, paint regions, fur/scales, a full skeleton workflow and automatic Roblox mesh-asset upload are still future work. A generated local mesh can be inspected and edited in radinVFX; a Roblox `MeshPart` that references a custom mesh asset still requires a valid uploaded Roblox asset ID.

**Sculpt interaction note:** the current touch workflow applies one localized brush stamp at a tapped surface point. It is not yet a continuous finger-drag sculpt stroke, and high-resolution remeshing is not yet implemented.

The repository also contains an **experimental Blood 0.0.27** kernel under `blood-engine/`. Blood is now used for a broader scalar SDF kernel compiled to `wasm32-unknown`, including ellipsoid, capsule, rounded-box and torus distance fields plus smooth union/intersection operations. The kernel is called from CI ABI tests and is being evaluated as a second geometry-compute backend; it is not replacing Rust yet. Rust remains the production geometry and serialization core while the Blood kernel is checked and benchmarked against it. CI builds the Blood WebAssembly module and smoke-tests its exported scalar functions.



Blood compiler pin: `0.0.27`. Blood remains experimental/pre-alpha; production file serialization and scene validation stay on the Rust path until the Blood backend has passed equivalent compatibility and fuzz tests.