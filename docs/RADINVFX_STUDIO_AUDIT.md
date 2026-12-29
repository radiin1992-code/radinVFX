# radinVFX Studio — product and architecture audit

This document records a source-based comparison with RuForma Studio and distinguishes existing RadinVFX capabilities from work still required. It is an engineering plan, not a claim that every listed feature is already implemented.

## RuForma source review

The public RuForma repository is a Rust desktop/mobile 3D editor. Its inspected source includes:
- Rust + egui/egui_glow for the native editor and viewport.
- glam for vector/matrix math; rbx_binary, rbx_xml, rbx_dom_weak and rbx_types for Roblox data.
- RustPython with bundled bpy, bmesh and mathutils modules for Blender-style procedural modeling.
- Rhai for constrained scripting; TypeScript for MCP tool definitions and transport.
- Separate source modules for scene, mesh, CSG, modifiers, sculpt, rigging, animation, texture, lighting, VFX, sound, media, timeline, UI panels, theme, screens and MCP.
- Modeling operations include edit-mode geometry tools, non-destructive modifiers, sculpt brushes, curves/sweeps/lofts, rigging and animation.
- Its MCP tools include scene inspection, structured build steps, procedural scripts, proportions, model checks, references, sound and video workflows.

The reference project is GPL-3.0-only. RadinVFX should implement compatible concepts independently unless a deliberate GPL-compliant reuse decision is made. Do not copy its source files or assets verbatim.

## Existing RadinVFX capabilities confirmed in source

- Browser/WebGL editor based on Three.js, with a Rust/WASM core and a standalone HTML build pipeline for Android WebView.
- Project lobby, local project library, IndexedDB/local persistence, autosave and cloud checkpoints.
- Procedural mesh engine and Roblox export modules, including RBXM/RBXL adapters and validation.
- Blender-inspired modeling workspace and modifier stack already present in the editor source.
- VFX authoring, particle graph nodes, weather, day/night, atmosphere, reflections and compositor controls.
- Animation timeline, keyframes, character animation tools and timeline events.
- Procedural SFX engine with layered oscillators/noise/samples, envelopes, automation, filters, delay, chorus, reverb, WAV/JSON export and spatial attachments.
- MCP server and Cloudflare gateway with project tokens, OAuth support, scene tools, SFX tools, project checkpoints and particle baking.
- Android mobile shell, touch-aware panels, viewport controls and responsive layout.

## Gaps and implementation priorities

### P0 — reliability and product shell
- First-run tour, searchable help, settings and diagnostics.
- One coherent workspace navigation model on desktop and Android.
- Honest feature states, progress/errors and no decorative controls that do nothing.
- Preserve offline/local editing when cloud services are unavailable; clearly mark MCP/cloud-only features.

### P1 — modeling and scripting
- A proper code editor with syntax highlighting, examples, safe execution, scene transaction/undo and readable errors.
- A stable scene scripting API for objects, mesh vertices/faces, materials, transforms, curves, modifiers, UVs and hierarchy.
- Topology editing and sculpt parity: vertex/edge/face selection, extrusion, inset, bevel, bridge, knife, loop cut, fill, normals, masking and symmetry.
- Rigging, weights, constraints, IK/FK and reusable animation clips.
- Mesh validation, decimation and export budgets with actionable warnings.

### P1 — audio and VFX
- SFX timeline/waveform editing, full-length WAV rendering, sample management and spatial preview.
- Sound event markers and attachment validation against the scene.
- VFX graph versioning, reusable presets, deterministic previews and budget diagnostics.
- Render profiles and mobile-safe quality settings.

### P1 — Roblox pipeline
- RBXM/RBXMX and RBXL/RBXLX with validated hierarchy and property types.
- Native Part/WedgePart fallback for geometry that can be represented safely.
- Companion asset bundle for source meshes and manifest.
- MeshPart with an existing valid MeshId; do not fabricate MeshIds.
- Explicit reports for unsupported classes/properties, triangle budgets, animation and texture limitations.
- Optional Studio-side plugin workflow for engine-native serialization and asset upload, always requiring user authorization.

### P2 — production workflow
- Asset browser, reusable materials, texture maps, reference board and project templates.
- Render queue, thumbnails, version diffs and recovery snapshots.
- Import/export coverage for GLB/GLTF, OBJ, FBX and supported image/audio formats.
- Plugin/tool registry, MCP capability discovery, permission scopes, token rotation and connection diagnostics.
- Localization, accessibility, keyboard mapping and user-defined workspaces.

## Current branch work

The current development branch is `feat/roblox-asset-bundle-export`, attached to draft PR #3. Its RBXM companion bundle work is partial and is not merged or deployed. CI has passed the smoke, Python and Rust/WASM jobs for the recorded PR run; this is not a live Cloudflare MCP end-to-end test.

## Important Roblox format constraint

A third-party RBXM writer cannot mint a valid Roblox MeshId for arbitrary embedded vertex buffers. Detailed meshes need an asset-upload step to obtain a real MeshId, or must be delivered as companion source assets for import in Studio. Roblox's SerializationService can serialize Instances to RBXM, but the official API documents it as available only to Studio plugins or Open Cloud Luau Execution Sessions and does not promise a stable binary composition for third-party parsers.

## Next engineering sequence

1. Stabilize the project shell, preferences, intro and diagnostics.
2. Finish SFX duration/preview/export correctness and add regression tests.
3. Build the in-app code modeling environment and safe scene API.
4. Expand mesh topology tools, UV/material handling, rigging and animation.
5. Finish Roblox serialization coverage and verify round-trip behavior in Roblox Studio.
6. Run Android WebView, browser, Rust/WASM, Python, MCP transport and Cloudflare gateway integration tests before declaring a release complete.
