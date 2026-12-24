#!/bin/bash
# Solo lectura. Iniciar con el viaje de prueba visible y ANDROID_SERIAL definido.
# Detecta incluso un reinicio que deje de nuevo el mapa abierto.
set -euo pipefail
[[ ${ANDROID_SERIAL:-} =~ ^emulator-[0-9]+$ ]] || { echo 'Selecciona un emulador Android.' >&2; exit 2; }
duracion=${1:-120}
[[ $duracion =~ ^[1-9][0-9]*$ ]] || exit 2
proceso() { adb shell pidof com.windoce.tumbite.driver || true; }
version_google() {
  adb shell dumpsys package com.google.android.gms | awk '/versionCode=/{if (!v) v=$1} END {print v}'
}
version=$(version_google)
pid=$(proceso)
[[ -n $pid && -n $version ]] || { echo 'Falta Driver abierto o Google Play Services.' >&2; exit 2; }
echo "Driver PID $pid · Google Play Services $version"
fin=$((SECONDS + duracion))
while (( SECONDS < fin )); do
  sleep 1
  if [[ $(proceso) != "$pid" ]]; then
    echo 'Driver se cerró o reinició. Revisar el registro antes de repetir.' >&2
    adb logcat -d -v threadtime --pid="$pid" 'DynamiteLoaderV2Impl:W' 'Process:I' '*:S' | tail -8
    exit 1
  fi
done
[[ $(version_google) == "$version" ]] || { echo 'Google cambió durante la prueba. Repetir.' >&2; exit 1; }
echo 'Driver mantuvo el mismo proceso y Google Play Services la misma versión.'
