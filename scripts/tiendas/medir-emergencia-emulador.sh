#!/bin/bash
# C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026): mide en el EMULADOR cuántos milisegundos pasan entre el toque
# y el marcador abierto con el número, en modo avión y con un servidor que acepta y no contesta nunca.
# NUNCA completa la llamada: solo comprueba que el marcador se abrió con el número y lo cierra.
# No compila, no enciende ni apaga el emulador, no toca las tiendas y se niega con un teléfono de verdad.
#
# Antes: la app de pruebas instalada, la cuenta de pruebas dentro y la pantalla del botón a la vista.
# Uso:
#   bash scripts/tiendas/medir-emergencia-emulador.sh revisar
#   bash scripts/tiendas/medir-emergencia-emulador.sh medir <avion|colgado|vivo> "<texto del botón>" <número>
#     Driver · Seguridad:      medir avion   "Llamar al 911" 911
#     Driver · en viaje:       medir colgado "Emergencia · 911" 911     (con el escudo abierto)
#     Divoox · en viaje:       medir colgado "Emergencia · 911" 911
#     ¿El aviso sale antes de que Android duerma la app?  medir vivo "Emergencia · 911" 911
#       Con la red normal se queda 60 s en el marcador SIN volver a la app. Si el caso aparece en el sitio
#       de pruebas con la hora del toque (la imprime el guion), el aviso salió antes de dormirse.
#   bash scripts/tiendas/medir-emergencia-emulador.sh restaurar
set -euo pipefail
ADB="$HOME/Library/Android/sdk/platform-tools/adb"
PUERTO=8911
PASO="${1:-}"

unico_emulador() {
  local lista
  lista=$("$ADB" devices | awk 'NR>1 && $2=="device"{print $1}')
  [ "$(printf '%s\n' "$lista" | grep -c .)" = 1 ] || { echo "Tiene que haber UN solo aparato conectado."; exit 2; }
  case "$lista" in emulator-*) ;; *) echo "Eso no es un emulador: no se toca."; exit 2 ;; esac
}
restaurar() {
  "$ADB" shell settings put global http_proxy :0
  "$ADB" shell cmd connectivity airplane-mode disable
  [ -n "${OYENTE:-}" ] && kill "$OYENTE" 2>/dev/null || true
}
# La pantalla como texto. uiautomator puede dar una lectura vieja si algo se anima: se borra antes.
pantalla() {
  "$ADB" shell rm -f /sdcard/divoox-ui.xml
  "$ADB" shell uiautomator dump /sdcard/divoox-ui.xml >/dev/null 2>&1 || true
  "$ADB" shell cat /sdcard/divoox-ui.xml 2>/dev/null || true
}

case "$PASO" in
revisar)
  LIBRES=$(df -g "$HOME" | awk 'NR==2{print $4}')
  echo "Disco libre: ${LIBRES} GB (hacen falta 40)"
  MAL=0
  [ "$LIBRES" -ge 40 ] || MAL=1
  if pgrep -fl 'qemu-system|emulator .*-avd|GradleDaemon|gradlew|xcodebuild|expo prebuild' ; then
    echo "Hay un emulador o una compilación en marcha (arriba): si no es tuya, no sigas."
    MAL=1
  fi
  uptime
  exit $MAL
  ;;
restaurar)
  unico_emulador
  restaurar
  echo "Sin modo avión y sin intermediario."
  ;;
medir)
  MODO="${2:?avion o colgado}"
  BOTON="${3:?el texto del botón}"
  NUMERO="${4:?el número esperado}"
  unico_emulador
  trap restaurar EXIT
  # El lugar del botón se busca ANTES de cortar la red.
  CAJA=$(pantalla | tr '>' '\n' | grep -F "\"$BOTON\"" | grep -o 'bounds="[^"]*"' | head -1 | grep -o '[0-9]*' | tr '\n' ' ' || true)
  [ -n "$CAJA" ] || { echo "No está a la vista el botón «$BOTON»."; exit 3; }
  read -r X1 Y1 X2 Y2 <<<"$CAJA"
  case "$MODO" in
  avion) "$ADB" shell cmd connectivity airplane-mode enable ;;
  colgado)
    # Acepta la conexión y no contesta jamás: la app espera, que no es lo mismo que un servidor caído.
    ANOTADAS=$(mktemp)
    python3 - "$PUERTO" "$ANOTADAS" <<'PY' &
import socket, sys, time
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", int(sys.argv[1]))); s.listen(64)
vivas = []
while True:
    c, _ = s.accept(); vivas.append(c)
    with open(sys.argv[2], "a") as f: f.write("%.3f\n" % time.time())
PY
    OYENTE=$!
    "$ADB" shell settings put global http_proxy "10.0.2.2:$PUERTO"
    ;;
  vivo) ;;
  *) echo "Modo: avion, colgado o vivo"; exit 2 ;;
  esac
  sleep 3
  "$ADB" logcat -c
  "$ADB" logcat -b events -c
  # Diferencia entre el reloj del emulador y el de esta Mac (el servidor mudo anota con el de la Mac).
  DESFASE=$(python3 -c 'import sys,time; print(int(sys.argv[1])/1000 - time.time())' "$("$ADB" shell date +%s%3N | tr -d '\r')")
  # Las dos horas son del reloj del emulador: la del toque y la del sistema al abrir el marcador.
  T0=$("$ADB" shell "date +%s%3N; input tap $(((X1 + X2) / 2)) $(((Y1 + Y2) / 2))" | head -1 | tr -d '\r')
  T1=""
  for _ in $(seq 1 100); do
    T1=$("$ADB" logcat -d -v epoch -s ActivityTaskManager:I | grep 'START' | grep 'dat=tel:' | head -1 | awk '{print $1}' || true)
    [ -n "$T1" ] && break
    sleep 0.4
  done
  [ -n "$T1" ] || { echo "MAL: en 40 s o más no se abrió el marcador ($MODO, «$BOTON»)."; exit 1; }
  sleep 2
  VISTO=$(pantalla | tr '>' '\n' | grep -i 'digits' | grep -o ' text="[^"]*"' | head -1 | tr -cd '0-9' || true)
  # Cuándo dejó Android la app en pausa (desde ahí puede dormirle los relojes).
  PAUSA=$("$ADB" logcat -b events -d -v epoch | grep 'wm_on_paused_called' | grep 'com.windoce.tumbite' | head -1 | awk '{print $1}' || true)
  if [ "$MODO" = vivo ]; then
    echo "Toque a las $(date -u -r "$((T0 / 1000))" '+%Y-%m-%d %H:%M:%S') UTC. Me quedo 60 s en el marcador sin volver a la app."
    sleep 60
  fi
  # Se cierra sin llamar.
  "$ADB" shell input keyevent KEYCODE_HOME
  "$ADB" shell dumpsys telecom | grep -q 'state=\(DIALING\|ACTIVE\|CONNECTING\)' && { echo "MAL: hay una llamada en curso; ciérrala ya."; exit 1; }
  awk -v a="$T0" -v b="$T1" -v m="$MODO" -v t="$BOTON" -v v="$VISTO" -v n="$NUMERO" 'BEGIN{
    printf "%s · «%s» · marcador en %.2f s · número en pantalla: %s (esperado %s)\n", m, t, b - a/1000, v, n }'
  [ -n "$PAUSA" ] && awk -v a="$T0" -v p="$PAUSA" 'BEGIN{printf "La app quedó en pausa a los %.2f s del toque\n", p - a/1000}'
  if [ "$MODO" = colgado ]; then
    # Las lecturas de fondo de la app también pasan por aquí: la prueba firme de que salió el aviso es «vivo».
    awk -v a="$T0" -v d="$DESFASE" '{t = $1 + d - a/1000; if (t >= -0.05 && t < 5) printf "Petición que salió de la app a los %.2f s del toque\n", t}' "$ANOTADAS"
    echo "Conexiones que quedaron colgadas: $(grep -c . "$ANOTADAS" || true) (con cero, la app no pasó por el servidor mudo y la medida NO vale)"
  fi
  [ "$VISTO" = "$NUMERO" ] || { echo "MAL: el número no es el esperado."; exit 1; }
  ;;
*)
  sed -n '2,16p' "$0"
  exit 2
  ;;
esac
