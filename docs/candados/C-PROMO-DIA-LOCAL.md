## C-PROMO-DIA-LOCAL (BRF-2, 2 nov 2026). Todos los países.

- **Qué se rompía y cómo se veía:** al crear una promoción nueva (panel del restaurante y app del restaurante), las fechas que vienen puestas («Empieza» y «Termina») salían con un día de más por la noche: en Miami, después de las 7 u 8 de la noche, «Empieza» ya decía mañana, y la promoción no arrancaba hoy si el dueño no lo notaba.
- **Causa real:** `hoy()` y `enUnMes()` se calculaban con `new Date().toISOString().slice(0, 10)`, que da el día de Londres (UTC), no el de quien está mirando.
- **Arreglo:** pieza única `diaDeHoyLocal(ms, zona?)` en `packages/compartido/src/horarios.ts` (día AAAA-MM-DD en la zona del celular o la computadora, con `fechaLocal`; si el aparato no dice su zona, UTC). La usan `apps/panel/src/panel/Promociones.tsx` y `apps/restaurante/src/Promociones.tsx`.
- **Commit:** fc543e102.
- **Prueba (comprobada en rojo el 2 nov, revirtiendo el arreglo en una copia aparte):** `packages/compartido/src/horarios.test.ts`, «BRF-2: el día de hoy en la hora de quien lo ve» (01:30 UTC del 3 nov es todavía 2 nov en Nueva York).
- **Cómo se comprueba:** `npx vitest run packages/compartido/src/horarios.test.ts`. En pantalla: abrir «Nueva promoción» de noche en Miami; «Empieza» dice el día de hoy.
- **Qué NO tocar:** nunca volver a `toISOString().slice(0, 10)` para un día que ve una persona; toda fecha de calendario de pantalla pasa por `diaDeHoyLocal` o `fechaLocal`.
