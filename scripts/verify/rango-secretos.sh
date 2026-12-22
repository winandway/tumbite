#!/usr/bin/env bash
# C-SECRETOS-SIN-LICENCIA (22 dic 2026): qué commits revisa gitleaks en la compuerta.
# Una rama: lo que trae frente a main (aunque se haya rebasado o empujado a la fuerza).
# main: lo que trae el empuje; si el «antes» no existe (rama nueva, empuje forzado), solo el último commit.
# Entrada por variables: RAMA, ANTES, VERSION. Imprime el rango para --log-opts.
set -euo pipefail
: "${RAMA:?falta RAMA}" "${VERSION:?falta VERSION}"
CEROS=0000000000000000000000000000000000000000
if [ "$RAMA" != "main" ]; then
  echo "origin/main..${VERSION}"
elif [ -n "${ANTES:-}" ] && [ "$ANTES" != "$CEROS" ] && git cat-file -e "${ANTES}^{commit}" 2>/dev/null; then
  echo "${ANTES}..${VERSION}"
else
  echo "${VERSION}~1..${VERSION}"
fi
