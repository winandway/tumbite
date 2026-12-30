#!/bin/bash
# C-RASTREO-NATIVO: corre la lista de casos compartida (packages/rastreo-nativo/casos/reglas.json)
# contra las reglas en Kotlin (Reglas.kt), SIN Gradle y sin compilar la app. La nube no compila
# Android: esta mitad corre aquí, en la Mac, con el compilador de Kotlin que Gradle ya dejó en su
# caché al compilar Driver alguna vez. No descarga nada. Si la caché no lo tiene, lo dice y sale 2.
#
#   bash scripts/rastreo-nativo/casos-kotlin.sh            → corre los casos
#   bash scripts/rastreo-nativo/casos-kotlin.sh --todo     → además comprueba que TODO el Kotlin del
#        módulo compila contra el SDK de Android (menos PuenteModule, que necesita la librería de Expo)
set -euo pipefail
cd "$(dirname "$0")/../.."
CACHE="${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1"
MODULO=packages/rastreo-nativo
FUENTES=$MODULO/android/src/main/java/com/divoox/rastreo
PRUEBAS=$MODULO/android/src/test/java/com/divoox/rastreo
SALIDA="${TMPDIR:-/tmp}/divoox-rastreo-nativo-$$"

# El jar más nuevo de un artefacto en la caché de Gradle (vacío si no está).
jar() { find "$CACHE/$1" -name "$2" 2>/dev/null | sort -V | tail -1; }
falta() { echo "No está en la caché de Gradle: $1. Compila Driver una vez en esta Mac y repite." >&2; exit 2; }

KC=$(jar org.jetbrains.kotlin/kotlin-compiler-embeddable 'kotlin-compiler-embeddable-*.jar')
[ -n "$KC" ] || falta "el compilador de Kotlin"
VERSION=$(basename "$KC" .jar | sed 's/kotlin-compiler-embeddable-//')
STD=$(jar "org.jetbrains.kotlin/kotlin-stdlib/$VERSION" "kotlin-stdlib-$VERSION.jar")
[ -n "$STD" ] || falta "kotlin-stdlib $VERSION"
JSON=$(jar org.json/json 'json-*.jar')
[ -n "$JSON" ] || falta "org.json"
COMPILADOR="$KC:$STD"
for extra in \
  "org.jetbrains.kotlin/kotlin-script-runtime/$VERSION|kotlin-script-runtime-$VERSION.jar" \
  "org.jetbrains.kotlin/kotlin-daemon-embeddable/$VERSION|kotlin-daemon-embeddable-$VERSION.jar" \
  "org.jetbrains.kotlin/kotlin-reflect|kotlin-reflect-1.6.10.jar" \
  "org.jetbrains.intellij.deps/trove4j|trove4j-*.jar" \
  "org.jetbrains.kotlinx/kotlinx-coroutines-core-jvm|kotlinx-coroutines-core-jvm-*.jar" \
  "org.jetbrains/annotations|annotations-*.jar"; do
  j=$(jar "${extra%%|*}" "${extra##*|}")
  [ -n "$j" ] || falta "${extra%%|*}"
  COMPILADOR="$COMPILADOR:$j"
done
kotlinc() { java -cp "$COMPILADOR" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect "$@"; }

# Lo que no importa nada de Android se compila solo con Kotlin y se EJECUTA aquí, con dobles.
PUROS=$(grep -LE '^import (android|androidx|com\.google|okhttp3|expo)\.' "$FUENTES"/*.kt)
mkdir -p "$SALIDA/puros"
# shellcheck disable=SC2086
kotlinc -cp "$STD:$JSON" -d "$SALIDA/puros" $PUROS "$PRUEBAS/CasosReglas.kt" "$PRUEBAS/EnvioCasos.kt"
java -cp "$SALIDA/puros:$STD:$JSON" com.divoox.rastreo.CasosReglas "$MODULO/casos/reglas.json"
java -cp "$SALIDA/puros:$STD:$JSON" com.divoox.rastreo.EnvioCasos

if [ "${1:-}" = "--red" ]; then
  OKHTTP=$(jar com.squareup.okhttp3/okhttp/4.9.2 'okhttp-4.9.2.jar')
  OKIO=$(jar com.squareup.okio/okio-jvm 'okio-jvm-*.jar')
  [ -n "$OKHTTP" ] && [ -n "$OKIO" ] || falta "okhttp 4.9.2 y okio"
  CP="$SALIDA/puros:$STD:$JSON:$OKHTTP:$OKIO"
  kotlinc -cp "$CP" -d "$SALIDA/red" "$FUENTES/TransporteOkHttp.kt" scripts/rastreo-nativo/RedLocal.kt
  java -cp "$SALIDA/red:$CP" com.divoox.rastreo.RedLocal "${2:-1}"
fi

if [ "${1:-}" = "--todo" ]; then
  SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  ANDROID=$(find "$SDK/platforms" -name android.jar 2>/dev/null | sort -V | tail -1)
  [ -n "$ANDROID" ] || falta "android.jar (SDK de Android en $SDK)"
  LIBS="$STD:$ANDROID"
  # androidx.core y sus anotaciones vienen como .aar: se saca su classes.jar.
  mkdir -p "$SALIDA/aar"
  for aar in $(find "$CACHE/androidx.core/core" "$CACHE/androidx.core/core-ktx" -name '*.aar' 2>/dev/null | sort -V | tail -2); do
    d="$SALIDA/aar/$(basename "$aar" .aar)"
    mkdir -p "$d" && unzip -qo "$aar" classes.jar -d "$d" && LIBS="$LIBS:$d/classes.jar"
  done
  for j in $(find "$CACHE/androidx.annotation" -name 'annotation-jvm-*.jar' 2>/dev/null | sort -V | tail -1); do LIBS="$LIBS:$j"; done
  # Las mismas librerías y versiones que declara el build.gradle del módulo (ya vienen en Driver).
  for aar in \
    "com.google.android.gms/play-services-location/21.0.1" \
    "com.google.android.gms/play-services-base/18.1.0" \
    "com.google.android.gms/play-services-basement/18.1.0" \
    "com.google.android.gms/play-services-tasks/18.0.2"; do
    a=$(find "$CACHE/$aar" -name '*.aar' 2>/dev/null | head -1)
    [ -n "$a" ] || falta "$aar"
    d="$SALIDA/aar/$(basename "$a" .aar)"
    mkdir -p "$d" && unzip -qo "$a" classes.jar -d "$d" && LIBS="$LIBS:$d/classes.jar"
  done
  OKHTTP=$(find "$CACHE/com.squareup.okhttp3/okhttp/4.9.2" -name 'okhttp-4.9.2.jar' 2>/dev/null | head -1)
  [ -n "$OKHTTP" ] || falta "okhttp 4.9.2"
  OKIO=$(find "$CACHE/com.squareup.okio/okio" "$CACHE/com.squareup.okio/okio-jvm" -name 'okio*.jar' ! -name '*sources*' 2>/dev/null | sort -V | head -1)
  [ -n "$OKIO" ] || falta "okio"
  LIBS="$LIBS:$OKHTTP:$OKIO"
  mkdir -p "$SALIDA/todo"
  # shellcheck disable=SC2046
  kotlinc -cp "$LIBS" -d "$SALIDA/todo" $(find "$FUENTES" -name '*.kt' ! -name 'PuenteModule.kt')
  echo "Kotlin: el módulo compila contra $(basename "$(dirname "$ANDROID")") (sin PuenteModule)"
fi
