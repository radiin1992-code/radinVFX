# radinVFX Rust core

Allocation-conscious WebAssembly core shared by native Rust tests and the Android-first browser editor.

- Native: `cargo test --manifest-path rust-engine/Cargo.toml`
- WASM: `cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown`
- ABI v4: particle allocation/integration, indexed triangle-mesh validation (`radinvfx_mesh_validate`), byte allocation, and verified RBXM/RBXL binary serialization.

Each particle is six float32 values: position XYZ followed by velocity XYZ. The mesh validator and analyzer check finite XYZ buffers, index bounds, triangle-list shape, edge topology, degenerate triangles, surface area and bounds before the editor exports custom geometry. Mesh editing and modifiers remain in the browser's editable scene model; the Rust validator is not a full Blender mesh editor. The JS adapter batches emitter updates into WASM calls. Browser WebGL remains responsible for drawing, while SFX synthesis and timeline authoring remain in their dedicated engines.
