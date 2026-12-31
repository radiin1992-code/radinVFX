# radinVFX — Native Studio

radinVFX is being rebuilt as a **native Rust 3D/VFX editor**. The editor interface and viewport are native Rust/egui; the native application does not embed a browser, WebView, HTML, CSS, or a JavaScript UI.

## Native application

The native project lives in [native-studio](native-studio/).

- Native Rust application shell and custom RADIN visual identity.
- Perspective 3D workspace with orbit/zoom, grid, shaded indexed meshes, object selection, and a live scene hierarchy.
- Primitive mesh creation, editable transforms, mesh statistics, undo/redo, and JSON project persistence.
- Blood signed-distance-field mesh generation using the compiled Blood kernel, with a Rust fallback for development.
- Line-delimited MCP stdio transport dispatching AI commands into the same live scene as manual editor operations.
- Click-to-select triangle faces, touch-friendly axis translation, and manifold face extrusion.
- Native test and build instructions are in [native-studio/README.md](native-studio/README.md).

## Build and test

Desktop development:

```sh
cargo test --manifest-path native-studio/Cargo.toml
cargo run --manifest-path native-studio/Cargo.toml
```

The CI pipeline compiles the Blood source, links its native shared library, runs native scene/mesh/SDF/AI tests, and checks an optimized native build. The separate Rust geometry/serialization crate is tested with:

```sh
cargo test --manifest-path rust-engine/Cargo.toml
```

## Engine services

The repository retains the Cloudflare MCP gateway and server-side project/storage endpoints. These are service-side integrations; they are not the native editor UI. The native editor exposes a line-delimited JSON-RPC MCP stdio transport; tool calls are applied to the same live scene as manual edits. A remote network/Cloudflare bridge is still under development.

The optional Python engine remains in `python-engine/` and is tested independently.

## Current limitations

This is an incremental native migration, not a finished production release. The native target still needs a production GPU renderer, more modeling operations, rigging/animation, PBR materials, VFX/SFX engines, a remote Cloudflare MCP bridge and Android Storage Access Framework integration. A CI workflow now attempts a native Android APK build; its result must be verified before treating an APK as available. Native RBXM/RBXL export also needs to be connected to the editor's scene data and verified in Roblox Studio. No Android APK or device-tested release is claimed.

The native editor source contains no HTML UI.
