#!/bin/bash
# Solo compila y restaura en local. No importa en Cloudflare.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
d=scripts/escala/global
out=$d/.dist-worker
mkdir -p "$out"
export WRANGLER_LOG_PATH="$PWD/$out/wrangler.log" WRANGLER_SEND_METRICS=false
node_modules/.bin/tsc -p "$d"
node_modules/.bin/wrangler deploy --config "$d/wrangler.json" --minify --dry-run --outdir "$PWD/$out"
cp "$out/worker.js" "$out/worker.mjs"
cp "$d/lecturas.mjs" "$d/entrada.mjs" "$out/"
node_modules/.bin/vitest run --config "$d/vitest.config.mts" --disableConsoleIntercept > "$out/prueba.log" 2>&1 || { tail -25 "$out/prueba.log"; exit 1; }
grep '^F13D1 ' "$out/prueba.log"
python3 "$d/semilla.py" "$out/prueba.log"
