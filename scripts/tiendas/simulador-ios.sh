#!/bin/bash
# Apps de iPhone para el SIMULADOR, apuntando al sitio de pruebas (31 oct 2026). Sirve para el repaso
# de las apps nativas antes de que lo vea Richard o el revisor de Apple: prebuild de iOS, compilación
# Release para el simulador firmada ad hoc (sin firma se rompe el llavero y no se puede entrar) e
# instalación en el simulador encendido. No usa la cuenta de Apple ni toca las tiendas.
# Uso: bash scripts/tiendas/simulador-ios.sh [cliente|repartidor|restaurante ...]
# SIMULADOR_API=https://divoox.com apunta a producción (las capturas de la ficha de Apple, 4 nov 2026:
# solo pantallas sin cuenta o con la cuenta de revisión, nada que escriba en producción).
set -euo pipefail
# CocoaPods falla con texto Unicode si la terminal no está en UTF-8.
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd "$(dirname "$0")/../.."
RAIZ=$(pwd)
SALIDA="$RAIZ/apks-pruebas/ios-simulador"
mkdir -p "$SALIDA"
API=${SIMULADOR_API:-https://staging.tumbite.com}
APPS=("$@")
[ ${#APPS[@]} -eq 0 ] && APPS=(cliente repartidor restaurante)
SIM=$(xcrun simctl list devices booted | grep -m1 -oE '\([0-9A-F-]{36}\)' | tr -d '()')
[ -n "$SIM" ] || { echo "No hay un simulador encendido."; exit 2; }

for app in "${APPS[@]}"; do
  echo "── $app: prebuild de iOS contra $API"
  cd "$RAIZ/apps/$app"
  # C-IPHONE-SOLO-VIAJES (11 dic 2026): el iPhone de la app de clientes es la variante «viajes» (solo
  # Moto y Carro); el simulador prueba esa misma. Las otras apps no tienen variante.
  if [ "$app" = cliente ]; then export EXPO_PUBLIC_DIVOOX_VARIANTE=viajes; else unset EXPO_PUBLIC_DIVOOX_VARIANTE; fi
  EXPO_PUBLIC_API_URL=$API npx expo prebuild -p ios --clean --no-install >/dev/null
  # El prebuild reescribe los comandos «ios»/«android» de package.json: se dejan como estaban.
  git checkout -- package.json
  (cd ios && pod install >/dev/null)
  WS=$(ls -d ios/*.xcworkspace | head -1)
  ESQUEMA=$(basename "$WS" .xcworkspace)
  echo "── $app: compilando $ESQUEMA para el simulador"
  EXPO_PUBLIC_API_URL=$API xcodebuild \
    -workspace "$WS" -scheme "$ESQUEMA" -configuration Release -sdk iphonesimulator \
    -destination "id=$SIM" -derivedDataPath ios/build \
    CODE_SIGN_IDENTITY=- CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO -quiet
  APP=$(ls -d ios/build/Build/Products/Release-iphonesimulator/*.app | head -1)
  rm -rf "${SALIDA:?}/tumbite-$app.app"
  cp -R "$APP" "$SALIDA/tumbite-$app.app"
  # El paquete de viajes se revisa ya armado: si adentro viaja comida, no se instala.
  [ "$app" != cliente ] || node "$RAIZ/scripts/tiendas/revisar-paquete-viajes.mjs" "$SALIDA/tumbite-$app.app"
  xcrun simctl install "$SIM" "$SALIDA/tumbite-$app.app"
  echo "── $app: instalada en el simulador ($SIM)"
done
