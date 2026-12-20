# Mudanza de Carabobo: dónde quedó (20 dic 2026)

**Estado:** Carabobo sigue en la base principal. La mudanza está CANCELADA por orden de Richard (por Gerencia) y se reprograma solo cuando él lo ordene. No hay cuentas mudadas, reflejos ni sesiones movidas en producción, y no queda ninguna espera programada.

## Lo que ya está en vivo (todos los países)

- Modo visitante, panel del equipo sobre una cuenta y colas de todos los estados (candados C-MODO-VISITANTE, C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA, C-COLAS-DE-TODOS-LOS-ESTADOS).
- Topes de gasto únicos y «Gastos» sumando todas las bases (C-TOPES-DE-TODOS-LOS-ESTADOS), en vivo desde el 18 dic con la punta 4745f9f. Producción corría 899e5ae el 20 dic. Las celdas siguen apagadas.

## Lo que falta

Solo los pasos de la noche, con `node scripts/celdas/mudar-estado.mjs produccion VE-CAR <paso>`:

1. Medición previa (5 min antes, solo lecturas). **No empezar** si hubo saturaciones («overloaded» o ruta «saturaciones» en `errores_servidor`) en la hora previa, si hay viajes de Carabobo en `asignada` o `en_curso` con conductor, si la salud no da 200, o si ya hay reflejos (`clave_hash = '!reflejo'`) en la central.
2. `ensayo` (respaldo de las dos bases, plan, copia y verificación).
3. `encender`; si algo falla, `terminar` o `vuelta`.
4. Diez minutos sin errores y una hora más de vigilancia. Avisar a Gerencia al empezar y al cerrar.

## Reglas de esa noche

- Hora más calmada de Carabobo: 03:00 UTC (11 p. m. de Venezuela). En siete días no hubo viajes nuevos a esa hora. Ningún tren entre 01:30 y 04:30 UTC.
- A main solo sube la sesión de trenes. Nunca `--no-verify`.
- En producción solo SELECT, salvo los pasos del guion de mudanza. Cloudflare siempre con `HOME=~/.tumbite-cloudflare`.
- Antes de empezar, confirmar con curl a `/datos/version` que la versión en vivo incluye 4745f9f.
- Los viajes viejos en `sin_conductor` no frenan: la regla de «nada abierto» los protege.

## Pendiente anotado

- Un Gerente con zonas en dos estados encendidos ve solo el estado de su cuenta: está en `FILA.md`; hoy no frena nada.
