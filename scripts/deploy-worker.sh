#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "→ Checking the Worker source"
pnpm exec tsc -p backend/tsconfig.json --pretty false

echo "→ Deploying ahadu-tools-api to Cloudflare Workers"
cd "$ROOT/backend"
WRANGLER_HIDE_BANNER=true pnpm exec wrangler deploy
