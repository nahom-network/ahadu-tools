#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/wasm/mobi_core"

if ! rustup target list --installed | grep -q '^wasm32-unknown-unknown$'; then
  rustup target add wasm32-unknown-unknown
fi

cargo build --release --target wasm32-unknown-unknown
mkdir -p "$ROOT/public/wasm" "$ROOT/src/wasm"
cp target/wasm32-unknown-unknown/release/mobi_core.wasm "$ROOT/public/wasm/mobi_core.wasm"
cp target/wasm32-unknown-unknown/release/mobi_core.wasm "$ROOT/src/wasm/mobi_core.wasm"

SIZE=$(wc -c < "$ROOT/public/wasm/mobi_core.wasm" | tr -d ' ')
echo "Built public/wasm/mobi_core.wasm and src/wasm/mobi_core.wasm (${SIZE} bytes)"
