# radinVFX Rust core

Small, allocation-conscious batch integration kernel shared by native Rust tests and the browser's WebAssembly runtime.

- Native: `cargo test --manifest-path rust-engine/Cargo.toml`
- WASM: `cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown`
- ABI: `radinvfx_alloc`, `radinvfx_integrate_batch`, `radinvfx_free`, `radinvfx_version`

Each particle is six float32 values: position XYZ followed by velocity XYZ. The JS adapter batches a whole emitter update into one WASM call. Higher-level graph evaluation and PNG baking remain in Python; browser WebGL remains responsible for drawing.
