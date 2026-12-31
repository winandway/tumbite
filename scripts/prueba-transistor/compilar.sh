#!/bin/bash
# PRUEBA DE TRANSISTOR: compila una de las dos copias de comparación de Driver (depuración, con el
# JavaScript dentro, contra el sitio de pruebas). Nunca es para una tienda ni para repartir: la licencia
# de Transistor (3.5 y 3.6) solo deja estas compilaciones en teléfonos y emuladores nuestros.
# Uso: bash scripts/prueba-transistor/compilar.sh transistor|propio
set -euo pipefail
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
MOTOR="${1:?transistor o propio}"
cd "$(dirname "$0")/../.."
RAIZ=$(pwd)
libres() { df -k "$RAIZ" | awk 'NR==2{printf "%d", $4*1024/1000000000}'; } # GB
MINIMO="${MINIMO_GB:-25}"
[ "$(libres)" -gt "$MINIMO" ] || { echo "Hacen falta más de $MINIMO GB libres; hay $(libres)."; exit 2; }
export ANDROID_HOME="$HOME/Library/Android/sdk"
JAVA_HOME=$(node -e "import('./scripts/tiendas/guardia-nube.mjs').then(g=>console.log(g.javaDeEstaMac()))")
export JAVA_HOME
export DIVOOX_MOTOR_PRUEBA="$MOTOR" EXPO_PUBLIC_MOTOR_PRUEBA="$MOTOR"
export EXPO_PUBLIC_API_URL=https://staging.tumbite.com EAS_BUILD_PROFILE=pruebas NODE_ENV=production
[ "$MOTOR" = propio ] && export DIVOOX_MOTOR_NATIVO=1 || export DIVOOX_MOTOR_NATIVO=0
# Ninguna clave entra en estas copias: sin mapa de Google, sin avisos de Google y sin Meta.
unset GOOGLE_MAPS_ANDROID_KEY GOOGLE_SERVICES_JSON META_CLIENT_TOKEN
SALIDA="$RAIZ/apks-pruebas/motor"
mkdir -p "$SALIDA"
cd apps/repartidor
cp package.json "$SALIDA/package.json.antes"
npx expo prebuild -p android --clean --no-install
cp "$SALIDA/package.json.antes" package.json
TMPDIR="$(mktemp -d)"
export TMPDIR
cd android
./gradlew assembleDebug --no-daemon -PreactNativeArchitectures="${ARQUITECTURAS:-arm64-v8a,armeabi-v7a}" > "$SALIDA/compila-$MOTOR.log" 2>&1 &
GRADLE=$!
while kill -0 "$GRADLE" 2>/dev/null; do
  if [ "$(libres)" -lt 16 ]; then
    echo "Menos de 15 GB libres: se para esta compilación."
    kill "$GRADLE"
    break
  fi
  sleep 10
done
wait "$GRADLE"
APK=$(ls app/build/outputs/apk/debug/*.apk | head -1)
cp "$APK" "$SALIDA/driver-pruebas-$MOTOR.apk"
ls -l "$SALIDA/driver-pruebas-$MOTOR.apk"
