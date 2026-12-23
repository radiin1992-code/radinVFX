# Build scripts

`build-pages.sh` is the Cloudflare Pages build command. It keeps the Android-friendly single HTML frontend and also compiles the Rust core to `dist/wasm/radinvfx_core.wasm`, which the editor loads at runtime. Python remains a separate online service.
