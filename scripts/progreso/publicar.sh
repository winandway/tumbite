#!/usr/bin/env bash
# Publica la página de progreso (carpeta progreso/) en el sitio divoox-progreso de YaDominios Cloud.
# El sitio está conectado a la rama «progreso-sitio», que solo lleva el contenido de progreso/.
# Uso: 1) bash scripts/progreso/publicar.sh traer   (deja en progreso/ lo último publicado)
#      2) editar progreso/datos.json
#      3) bash scripts/progreso/publicar.sh
# Si otra computadora publicó después de «traer», el paso 3 se niega: su edición se habría tapado
# (pasó el 23 dic 2026 entre las dos Macs).
set -euo pipefail
cd "$(dirname "$0")/../.."
base="$(git rev-parse --git-dir)/progreso-base"
git fetch -q origin progreso-sitio
publicado=$(git rev-parse FETCH_HEAD)
if [ "${1:-}" = traer ]; then
  git archive "$publicado" | tar -x -C progreso
  echo "$publicado" >"$base"
  echo "Listo: progreso/ tiene lo último publicado. Edita progreso/datos.json y publica."
  exit 0
fi
if [ "$(cat "$base" 2>/dev/null)" != "$publicado" ]; then
  echo "NO se publicó: la página cambió desde que la trajiste. Corre «publicar.sh traer» y repite tu edición." >&2
  exit 1
fi
# Foto del estado de Divoox con su hora (la página la muestra; un sitio no alcanza a otro en vivo).
curl -s --max-time 15 https://divoox.com/datos/salud | python3 -c '
import json, sys, datetime
d = json.load(sys.stdin)
salida = {"ok": d.get("ok", False), "piezas": d.get("piezas", {}), "medido": datetime.datetime.now(datetime.timezone.utc).isoformat()}
open("progreso/salud.json", "w").write(json.dumps(salida, ensure_ascii=False, indent=2) + "\n")
' || echo "aviso: no se pudo leer el estado de Divoox; se publica sin foto nueva"
# Apps de prueba (C-PROGRESO-APPS-AL-DIA): el enlace y el código QR más nuevos de cada app.
EXPO_TOKEN=$(cat ~/.config/tumbite/expo-token 2>/dev/null || true) node scripts/progreso/apps-de-prueba.mjs >/dev/null || echo "aviso: no se pudieron refrescar las apps de prueba; se publica con las que había"
git add progreso
# Solo la carpeta progreso: el índice lo comparten varias sesiones (C-PROGRESO-SOLO-LO-SUYO).
git diff --cached --quiet -- progreso || git commit -q -m "chore(progreso): actualiza la página de progreso [skip ci]" -- progreso
# Un commit nuevo encima de lo publicado, con la carpeta tal como quedó. Antes se rehacía la historia
# entera con «git subtree split»: más de nueve minutos sin terminar en la Mac 2019 (23 dic 2026). Sin
# -f: si otra computadora publicó antes, git lo rechaza en vez de borrar lo suyo.
arbol=$(git rev-parse HEAD:progreso)
if [ "$arbol" != "$(git rev-parse "$publicado^{tree}")" ]; then
  rama=$(git commit-tree "$arbol" -p "$publicado" -m "chore(progreso): actualiza la página de progreso [skip ci]")
  git push origin "${rama}:refs/heads/progreso-sitio"
  echo "$rama" >"$base"
fi
llave=$(cat ~/.config/tumbite/progreso-llave 2>/dev/null || true)
if [ -n "$llave" ]; then
  curl -s -X POST https://yapanel.yadominios.com/api/sitio/v1/republicar -H "authorization: Bearer $llave" >/dev/null || true
fi
echo "Publicado: https://divoox-progreso.sitios.dev"
