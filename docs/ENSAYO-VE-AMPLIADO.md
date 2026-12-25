# Carabobo con las 16 tablas pobladas · 22 de diciembre de 2026

**Corte real pendiente.** Se verificó exclusivamente una copia temporal del código de `293793d149` con bases en memoria y almacenamiento simulado. No se aplicó el parche al servidor publicado.

## Causa y corrección ensayada

El motor de esa revisión aceptó el paso de directorio después de interrumpir la copia, sin exigir una verificación completa. La prueba falló al exigir su rechazo. El parche local incorpora las protecciones de `mudanza.ts` del piloto `c3ca066ce5` conservando la configuración de llamadas de la revisión principal. Comprueba lecturas del plan, región, secuencia de fases, igualdad de libros y retirada controlada. Rechazó el cambio prematuro y permitió completar la secuencia después de verificar.

## Resultados

- Se introdujo una fila de prueba en cada una de las 16 tablas nuevas y seis filas auxiliares. Las muestras de estados de viaje verifican la copia de filas independientemente de las reglas comerciales.
- Se restauraron 2.385 filas en 535 tablas antes del traslado. De las 536 tablas funcionales, solo `sesiones` queda excluida del respaldo de forma deliberada según `apps/servidor/src/copiaBase.ts`, líneas 52 y 53.
- Tras la interrupción se repitieron copia y verificación. Pasaron 15 tablas nuevas con sus registros vinculados. Una tarifa cancelada permaneció en la central. Su existencia allí no demuestra distribución territorial de tarifas.
- Se restauraron 2.384 filas en el destino y se completó la vuelta con 400 centavos sintéticos conciliados, 2.050 mensajes y comprobaciones de integridad y relaciones.
- Antes de un corte se requiere integrar y validar el motor corregido, además de resolver los controles operativos. El parche se aplica solo en el directorio temporal generado por el ensayo.

## Reproducción local

El primer comando debe fallar al detectar el cambio prematuro. El segundo debe completar el recorrido.

```bash
cd /Users/windocellc/Divoox/.worktrees/expansion-tres-22dic && python3 scripts/ensayo-ve-ampliado.py --sin-correccion
```

```bash
cd /Users/windocellc/Divoox/.worktrees/expansion-tres-22dic && python3 scripts/ensayo-ve-ampliado.py
```
