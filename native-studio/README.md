# radinVFX Native Studio

A separate native Rust editor target. This target does not use HTML, CSS, JavaScript, or a WebView for its UI.

## Implemented in this branch

- Native eframe / egui desktop application shell, with an Android native-activity dependency configuration.
- Shared Rust scene graph used by the editor and MCP JSON-RPC commands.
- Persistent line-delimited JSON-RPC stdio transport, with MCP requests dispatched on the UI thread into the same live scene.
- Custom Radin visual identity: ink-dark panels, acid-mint highlights, cobalt tool markers, orange Blood accents, compact monospace labels, scene graph dock, inspector dock, and floating Create tool deck.
- Custom spatial canvas with a calibrated grid, colored origin axes, selected-object halo/label, orbit and zoom; scene hierarchy and transform inspector.
- Indexed primitive meshes: cube, UV sphere, cylinder, cone, torus, capsule, plane, wedge, ring.
- Topology operations: indexed triangle subdivision, selected-face extrusion with manifold side walls, winding flip, smooth-normal recalculation, edge/boundary/non-manifold statistics.
- Undo/redo history for editor actions, JSON project persistence, and native desktop Save / Save As / Open file dialogs. Android currently falls back to the app working directory; the Android Storage Access Framework picker is still pending.
- Blood SDF field sampling and marching-tetrahedra mesh generation with shared edge caching and closed-manifold validation, including a multi-part smooth-union creature generator.
- AI command surface for create, duplicate, delete, rename, transform, mesh statistics, SDF mesh generation (ellipsoid, capsule, rounded box, torus, and composite creature), subdivision, face extrusion, winding flip, normal recalculation, and scene inspection.
- Create panel can be toggled from the toolbar and closed with its window close control or Escape.

## Build and test

Desktop:

    cargo run --manifest-path native-studio/Cargo.toml
    cargo test --manifest-path native-studio/Cargo.toml

To link the compiled Blood native library, build the Blood package for the host target and set RADINVFX_BLOOD_LIB_DIR, then enable the blood-native feature.

## Explicitly not complete yet

- GPU shaded renderer, picking/gizmos, and a production-grade camera system.
- Bevel, loop-cut, bridge, UV unwrap, sculpt, texture painting, and mesh import.
- Rig hierarchy, skin weights, IK, animation timeline, and animation export.
- Shader-backed PBR materials, particle simulation, volumetric effects, spatial audio, and mixer.
- Remote network/Cloudflare MCP bridge and external connection lifecycle management (local stdio transport is implemented).
- Native RBXM/RBXL serializer and Roblox custom MeshPart upload.
- Android APK packaging, Android SAF document picker, and physical-device verification.

The legacy browser editor remains in the repository during migration. The native target is an incremental foundation, not a finished replacement or a verified Android release.
