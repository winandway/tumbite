#!/bin/bash
# Igual que compilar-y-subir.mjs, pero compilando en esta Mac (sin gastar compilaciones de Expo, que
# en el plan gratis son limitadas por mes). Usa las credenciales de firma guardadas en Expo.
# Uso: bash scripts/tiendas/compilar-local-y-subir.sh [cliente repartidor restaurante]
set -euo pipefail
cd "$(dirname "$0")/../.."
# El Java 17 de esta computadora (cada Mac lo tiene en otro sitio).
JAVA_HOME="${JAVA_HOME:-$(node --input-type=module -e "import('./scripts/tiendas/guardia-nube.mjs').then((g) => console.log(g.javaDeEstaMac()))")}"
export JAVA_HOME
export ANDROID_HOME="$HOME/Library/Android/sdk"
export EXPO_TOKEN="$(cat "$HOME/.config/tumbite/expo-token")"
# Lo que la nube de Expo pone sola y esta Mac no: avisos y llave del mapa (C-COMPILA-EN-ESTA-MAC).
export GOOGLE_SERVICES_JSON="$HOME/.config/tumbite/google-services.json"
export GOOGLE_MAPS_ANDROID_KEY="$(cat "$HOME/.config/tumbite/google-maps-android-key")"
# C-META-MEDICION: el token de cliente del SDK de Meta (opcional: sin él no se miden los anuncios).
[ -f "$HOME/.config/divoox/meta-client-token" ] && export META_CLIENT_TOKEN="$(cat "$HOME/.config/divoox/meta-client-token")"
[ -f "$GOOGLE_SERVICES_JSON" ] && [ -n "$GOOGLE_MAPS_ANDROID_KEY" ] || { echo "Faltan los archivos de avisos o del mapa: no se compila."; exit 1; }
paquete() {
  case "$1" in
    cliente) echo com.windoce.tumbite ;;
    repartidor) echo com.windoce.tumbite.driver ;;
    restaurante) echo com.windoce.tumbite.restaurants ;;
  esac
}
SALIDA="$(mktemp -d)"
APPS="${*:-cliente repartidor restaurante}"
for a in $APPS; do
  {
    node --input-type=module -e "import('./scripts/tiendas/guardia-nube.mjs').then((g) => g.autorizarCompilacion({ donde: 'local', app: '$a', plataforma: 'android', perfil: 'production' }))"
    # C-VERSION-VISIBLE: la versión nativa 0.1.<compilación> (vacía si la consulta falla: queda app.json).
    NUMERO="$(node scripts/tiendas/numero-compilacion.mjs "$a" production)"
    # C-PAQUETE-A-SU-SERVIDOR: memoria temporal propia; publicar-google-play.mjs revisa la dirección.
    PROPIA="$(mktemp -d)"
    (cd "apps/$a" && TMPDIR="$PROPIA" DIVOOX_NUMERO_COMPILACION="$NUMERO" npx eas-cli build --local --platform android --profile production --non-interactive --output "$SALIDA/$a.aab")
    rm -rf "$PROPIA"
    if unzip -p "$SALIDA/$a.aab" base/manifest/AndroidManifest.xml | grep -a -q "PON_AQUI_LA_LLAVE"; then echo "$a: salió SIN la llave del mapa; no se sube."; exit 1; fi
    # C-EAS-SIN-IGNORADOS: Divoox y Driver tienen que llevar el SDK de Meta adentro.
    if ! node --input-type=module -e "import('./scripts/tiendas/guardia-nube.mjs').then((g) => process.exit(g.archivoSinSdkMeta('$a', '$SALIDA/$a.aab') ? 1 : 0))"; then echo "$a: salió SIN el SDK de Meta; no se sube."; exit 1; fi
    node scripts/tiendas/publicar-google-play.mjs "$(paquete "$a")" "$SALIDA/$a.aab" "local $(date +%Y-%m-%d)"
  }
done
