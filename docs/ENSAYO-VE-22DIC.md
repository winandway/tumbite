# Venezuela · Recuperación y reversión · 22 de diciembre de 2026

**Sin autorización de corte.** Ensayo con usuarios ficticios, SQLite en memoria y almacenamiento simulado. No se consultaron ni alteraron cuentas externas en esta prueba. Los saldos son sintéticos.

## Qué cubre

El ensayo previo de restauración trabajaba en 25 destinos. La migración completa de ida y vuelta con interrupción solo se comprobaba en Carabobo. Ahora el ensayo ampliado repite esa secuencia en cada código oficial. Conserva también el caso anterior de Valencia sin región explícita. Mantener el prefijo nacional VE y elegir el estado por región. Con una zona sintética sin prefijo nacional fallaron los 25 casos nuevos al no encontrar datos para mover.

Cada ejecución contiene tres cuentas ficticias, un viaje, un pedido, 2.050 mensajes y dos apuntes en el libro que suman 400 centavos. Se interrumpe la copia, se exige el rechazo del cambio de directorio prematuro, se repiten copia y comprobación y se restaura una copia en otra base. La sesión queda fuera del respaldo. El regreso desde la base territorial se prueba por separado. Se comparan 13 tablas de la muestra, los saldos, las relaciones y la integridad.

## Repetición local

Desde la copia de trabajo de Divoox con dependencias ya instaladas, ejecutar la primera línea para el esquema del piloto y el bloque siguiente para aislar el cambio de esquema. La carpeta temporal conserva el registro de pruebas y no contiene credenciales.

```bash
cd /Users/windocellc/Divoox/.worktrees/expansion-tres-22dic && ENSAYO_VE_25=1 node_modules/.bin/vitest run caraboboSintetico.test.ts territoriosRecuperacion.test.ts aceptacionTerritorial.test.ts
```

```bash
cd /Users/windocellc/Divoox/.worktrees/expansion-tres-22dic || exit 1
set -e
origen="$PWD"
tmp=$(mktemp -d /private/tmp/divoox-ve-ensayo.XXXXXX)
echo "$tmp"
git archive b6bca7f72b apps/servidor apps/panel/public/lugares/VE packages/compartido tsconfig.base.json vitest.config.mts vitest.setup.ts package.json | tar -xf - -C "$tmp"
git show 293793d149:schema.sql > "$tmp/schema.sql"
cp apps/servidor/src/caraboboSintetico.test.ts "$tmp/apps/servidor/src/"
ln -s "$origen/node_modules" "$tmp/node_modules"
cd "$tmp"
ENSAYO_VE_25=1 node_modules/.bin/vitest run caraboboSintetico.test.ts territoriosRecuperacion.test.ts aceptacionTerritorial.test.ts --reporter=verbose > ensayo.log 2>&1 || { tail -24 ensayo.log; exit 1; }
tail -7 ensayo.log
```

## Resultado verificado

- Piloto b6bca7f72b. Las cinco pruebas originales pasaron en 35,58 segundos. La ejecución ampliada de Carabobo y los 25 códigos oficiales pasó 26 de 26 en 107,16 segundos. Todos los respaldos de esta serie tuvieron 519 tablas y 2.362 filas cada uno.
- Piloto con schema.sql del origen 293793d149. Las 26 pruebas de ida y vuelta más la recuperación de los 25 libros pasaron. El cambio de esquema añade 16 tablas, de modo que los respaldos de ida y vuelta dieron 535 tablas y 2.362 filas cada uno. En la primera copia temporal faltó el catálogo de poblados de Venezuela. Fallaron los tres casos de aceptación, que pasaron los tres al incorporar el catálogo y repetirlos por separado en 24,86 segundos. El comando anterior ya incluye el catálogo.
- No se insertaron operaciones en las 16 tablas nuevas. No se probó el código completo de main, cuyo motor de mudanza también difiere del piloto. Antes de mover usuarios hay que reconciliar ambas ramas, incluir datos sintéticos de las tablas nuevas, revisar la clasificación de cuentas y comprobar las copias reales por destino. No se certifican cobros, capacidad remota ni recuperación de producción.
