#!/usr/bin/env bash
# C-META-MEDICION (30 nov 2026): carga en un sitio las variables de la medición de Meta y republica.
#   META_PIXEL_ID        el píxel «Divoox.com - Windoce» (público)
#   META_CAPI_TOKEN      token de la API de Conversiones (secreto): ~/.config/divoox/meta-capi-token
#   META_TEST_EVENT_CODE solo en pruebas: ~/.config/divoox/meta-test-event-code (código TEST… de
#                        «Probar eventos»). En producción se BORRA siempre.
# Nunca imprime el token. Uso (desde la raíz del repo):
#   bash scripts/meta/cargar-meta.sh pruebas
#   bash scripts/meta/cargar-meta.sh produccion --aprobado-por-richard
#   APAGAR=si bash scripts/meta/cargar-meta.sh pruebas   (borra las tres variables y republica)
set -euo pipefail
DESTINO="${1:-}"
PIXEL=4631060977137296
API=https://yapanel.yadominios.com/api/sitio/v1
CONF="$HOME/.config/divoox"
case "$DESTINO" in
  pruebas) LLAVE_VAR=YADOMINIOS_LLAVE_PRUEBAS; SITIO_ESPERADO=tumbite-pruebas ;;
  produccion)
    [[ "${2:-}" == "--aprobado-por-richard" ]] || { echo "PARADA: producción solo con la aprobación de Richard (--aprobado-por-richard)."; exit 1; }
    LLAVE_VAR=YADOMINIOS_LLAVE; SITIO_ESPERADO=tumbite ;;
  *) echo "Uso: cargar-meta.sh pruebas | produccion --aprobado-por-richard"; exit 1 ;;
esac
K="$(zsh -ic "printf %s \"\$$LLAVE_VAR\"" 2>/dev/null)"
[[ "$K" == ydk_* ]] || { echo "Falta la llave del sitio ($LLAVE_VAR). No se hizo nada."; exit 1; }
SITIO="$(curl -s -X POST "$API/estado_del_sitio" -H "Authorization: Bearer $K" | python3 -c 'import sys,json; print((json.load(sys.stdin).get("resultado") or {}).get("nombre",""))')"
[[ "$SITIO" == "$SITIO_ESPERADO" ]] || { echo "PARADA: la llave es del sitio «$SITIO», no de «$SITIO_ESPERADO». No se hizo nada."; exit 1; }
guardar() { # clave valor secreto
  python3 -c 'import json,sys; print(json.dumps({"clave":sys.argv[1],"valor":sys.argv[2],"secreto":sys.argv[3]=="si"}))' "$1" "$2" "$3" \
    | curl -s -X POST "$API/guardar_variable" -H "Authorization: Bearer $K" -H 'content-type: application/json' --data @- \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print('$1', 'ok' if d.get('ok') else d.get('error'))"
}
borrar() {
  python3 -c 'import json,sys; print(json.dumps({"clave":sys.argv[1]}))' "$1" \
    | curl -s -X POST "$API/borrar_variable" -H "Authorization: Bearer $K" -H 'content-type: application/json' --data @- >/dev/null || true
  echo "$1 borrada"
}
if [[ "${APAGAR:-}" == si ]]; then
  borrar META_PIXEL_ID; borrar META_CAPI_TOKEN; borrar META_TEST_EVENT_CODE
  curl -s -X POST "$API/republicar" -H "Authorization: Bearer $K" >/dev/null
  echo "Listo: medición de Meta apagada en $SITIO y republicado."; exit 0
fi
guardar META_PIXEL_ID "$PIXEL" no
if [[ -s "$CONF/meta-capi-token" ]]; then
  guardar META_CAPI_TOKEN "$(tr -d '[:space:]' < "$CONF/meta-capi-token")" si
else
  echo "Sin token de la API de Conversiones todavía ($CONF/meta-capi-token): solo el píxel del navegador."
fi
if [[ "$DESTINO" == pruebas && -s "$CONF/meta-test-event-code" ]]; then
  guardar META_TEST_EVENT_CODE "$(tr -d '[:space:]' < "$CONF/meta-test-event-code")" no
else
  borrar META_TEST_EVENT_CODE
fi
curl -s -X POST "$API/republicar" -H "Authorization: Bearer $K" >/dev/null
echo "Listo: medición de Meta cargada en $SITIO y republicado."
