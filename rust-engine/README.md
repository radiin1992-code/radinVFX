# radinVFX Rust core

Allocation-conscious WebAssembly core shared by native Rust tests and the Android-first browser editor.

- Native: `cargo test --manifest-path rust-engine/Cargo.toml`
- WASM: `cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown`
- ABI v9: particle allocation/integration, indexed triangle-mesh validation (`radinvfx_mesh_validate`), topology analysis (`radinvfx_mesh_analyze`), and topology-preserving procedural deformation (`radinvfx_mesh_deform`), indexed triangle subdivision with shared-edge midpoint reuse (`radinvfx_mesh_subdivide`), deterministic indexed-neighbour smoothing (`radinvfx_mesh_smooth`), center/normalize transforms (`radinvfx_mesh_center_normalize`), and triangle winding reversal (`radinvfx_mesh_flip_normals`), byte allocation, and verified RBXM/RBXL binary serialization.

Each particle is six float32 values: position XYZ followed by velocity XYZ. The mesh validator and analyzer check finite XYZ buffers, index bounds, triangle-list shape, edge topology, degenerate triangles, surface area and bounds before the editor exports custom geometry. The scene remains editable in the browser; other topology-changing operations remain in the editor mesh model, while indexed triangle subdivision and eleven topology-preserving numeric modifiers can run in Rust/WASM with the JavaScript implementation retained as a fallback. The JS adapter uses the matching generated `wasm-bindgen` glue to provide imports required by the Roblox serialization dependencies, then batches emitter updates and mesh operations into WASM calls. Browser WebGL remains responsible for drawing, while SFX synthesis and timeline authoring remain in their dedicated engines.
