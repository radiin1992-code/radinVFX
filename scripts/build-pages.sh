#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain 1.85.0
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-engine/Cargo.toml
RUSTFLAGS="-C link-arg=--export-memory" cargo build --manifest-path rust-engine/Cargo.toml --release --target wasm32-unknown-unknown

mkdir -p dist/wasm
cat > dist/_headers <<'HEADERS'
/wasm/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Content-Type: application/wasm
HEADERS
cp index.html dist/index.html
cp rust-engine/target/wasm32-unknown-unknown/release/radinvfx_core.wasm dist/wasm/radinvfx_core.wasm
printf 'radinVFX Pages bundle ready (HTML + Rust WASM core).\n'
