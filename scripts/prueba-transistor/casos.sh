#!/bin/bash
# PRUEBA DE TRANSISTOR: los casos del adaptador y de la medida (packages/prueba-transistor), en la Mac,
# con el compilador de Kotlin de la caché de Gradle. No descarga nada. Igual que scripts/rastreo-nativo.
set -euo pipefail
cd "$(dirname "$0")/../.."
CACHE="${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1"
NUESTRO=packages/rastreo-nativo/android/src/main/java/com/divoox/rastreo
MODULO=packages/prueba-transistor/android/src
SALIDA="$(mktemp -d)"
trap 'rm -r "$SALIDA"' EXIT
jar() { find "$CACHE/$1" -name "$2" 2>/dev/null | sort -V | tail -1; }
KC=$(jar org.jetbrains.kotlin/kotlin-compiler-embeddable 'kotlin-compiler-embeddable-*.jar')
V=$(basename "$KC" .jar | sed 's/kotlin-compiler-embeddable-//')
STD=$(jar "org.jetbrains.kotlin/kotlin-stdlib/$V" "kotlin-stdlib-$V.jar")
JSON=$(jar org.json/json 'json-*.jar')
CP="$KC:$STD"
for e in "org.jetbrains.kotlin/kotlin-script-runtime/$V|kotlin-script-runtime-$V.jar" \
  "org.jetbrains.kotlin/kotlin-daemon-embeddable/$V|kotlin-daemon-embeddable-$V.jar" \
  "org.jetbrains.kotlin/kotlin-reflect|kotlin-reflect-1.6.10.jar" \
  "org.jetbrains.intellij.deps/trove4j|trove4j-*.jar" \
  "org.jetbrains.kotlinx/kotlinx-coroutines-core-jvm|kotlinx-coroutines-core-jvm-*.jar" \
  "org.jetbrains/annotations|annotations-*.jar"; do
  j=$(jar "${e%%|*}" "${e##*|}")
  [ -n "$j" ] || { echo "No está en la caché de Gradle: ${e%%|*}" >&2; exit 2; }
  CP="$CP:$j"
done
PUROS=$(grep -LE '^import (android|androidx|com\.google|okhttp3|expo)\.' "$NUESTRO"/*.kt "$MODULO"/main/java/com/divoox/pruebamotor/*.kt)
# shellcheck disable=SC2086
java -cp "$CP" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -nowarn \
  -cp "$STD:$JSON" -d "$SALIDA" $PUROS "$MODULO/test/java/com/divoox/pruebamotor/CasosPrueba.kt"
java -cp "$SALIDA:$STD:$JSON" com.divoox.pruebamotor.CasosPrueba
