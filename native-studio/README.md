# radinVFX Native Studio

A native Rust 3D/VFX editor. The repository branch contains no HTML or CSS files, and the editor UI does not use JavaScript or a WebView.

## Implemented in this branch

- Native eframe / egui desktop application shell, with an Android native-activity dependency configuration.
- Shared Rust scene graph used by the editor and MCP JSON-RPC commands.
- Persistent line-delimited JSON-RPC stdio transport, with MCP requests dispatched on the UI thread into the same live scene.
- Custom Radin visual identity: ink-dark panels, acid-mint highlights, cobalt tool markers, orange Blood accents, compact monospace labels, scene graph dock, inspector dock, and floating Create tool deck.
- Custom perspective spatial canvas with shaded indexed triangles, calibrated grid, colored origin axes, object and face picking, selected-face highlighting, touch-sized world-axis translation gizmo, orbit and zoom.
- Closed indexed primitive meshes: cube, UV sphere, geodesic icosphere, capped cylinder, cone, torus, capsule, wedge and ring; open plane primitive.
- Topology operations: indexed triangle subdivision, selected-face extrusion with manifold side walls, winding flip, smooth-normal recalculation, edge/boundary/non-manifold statistics.
- Undo/redo history for editor actions, JSON project persistence, and native desktop Save / Save As / Open file dialogs. Android currently falls back to the app working directory; the Android Storage Access Framework picker is still pending.
- Blood SDF field sampling and marching-tetrahedra mesh generation with shared edge caching and closed-manifold validation, including a multi-part smooth-union creature generator.
- AI command surface for create, duplicate, delete, rename, transform, mesh statistics, SDF mesh generation (ellipsoid, capsule, rounded box, torus, and composite creature), subdivision, face extrusion, winding flip, normal recalculation, and scene inspection.
- Create panel can be toggled from the toolbar and closed with its window close control or Escape.

## Build and test

Desktop:

    cargo run --manifest-path native-studio/Cargo.toml
    cargo test --manifest-path native-studio/Cargo.toml

Android APK (Android SDK/NDK required):

    rustup target add aarch64-linux-android
    cargo install cargo-apk --locked
    cd native-studio
    cargo apk build --release --target aarch64-linux-android --lib

To link the compiled Blood native library, build the Blood package for the host target and set RADINVFX_BLOOD_LIB_DIR, then enable the blood-native feature.

## Explicitly not complete yet

- Production GPU renderer, depth-tested solid rendering, camera controls beyond the current perspective/orbit implementation, and more complete transform tools.
- Bevel, loop-cut, bridge, UV unwrap, sculpt, texture painting, and mesh import.
- Rig hierarchy, skin weights, IK, animation timeline, and animation export.
- Shader-backed PBR materials, particle simulation, volumetric effects, spatial audio, and mixer.
- Remote network/Cloudflare MCP bridge and external connection lifecycle management (local stdio transport is implemented).
- Native RBXM/RBXL serializer and Roblox custom MeshPart upload.
- Android Storage Access Framework document picker and physical-device verification. A CI job is configured to build the native Android APK.

The browser editor UI has been removed from this branch: the native application is Rust/egui only. This is still an incremental foundation, not a finished production release; the Android APK must pass CI and be tested on a physical device before it can be called a verified release.
