## C-ESQUEMA-SIN-ATASCO (29 oct 2026) — todos los países

- **Qué se rompía:** en el sitio de pruebas, algunas peticiones (la sesión y el resumen del superadmin) se quedaban colgadas minutos, mientras otras contestaban al instante. Una respuesta vacía tardaba uno o dos segundos.
- **Causa:** cada servidor que arranca en frío corre la revisión del esquema (unas diez consultas a la base, varias de escritura) y TODAS sus peticiones esperan esa promesa compartida. Si una consulta se trababa, la promesa no terminaba nunca y ese servidor colgaba todo lo que le llegaba. Además, la sincronización de servicios reescribía la fecha de despliegue en cada arranque, así que la base se ocupaba con escrituras sin cambios.
- **Arreglo (`apps/servidor/src/esquema.ts`):** ninguna petición espera más de `ESPERA_ESQUEMA_MS` (8 s); una migración que pasa de `ESQUEMA_TRABADO_MS` (30 s) se descarta y se reintenta, y `ultimoErrorEsquema` lo deja visible en la salud. La sincronización de servicios solo escribe si cambió el contrato.
- **Prueba:** `apps/servidor/src/esquemaSinAtasco.test.ts` (tres casos, comprobados en rojo quitando cada parte del arreglo).
- **No tocar:** no quitar el tope de espera ni volver a escribir `desplegado_en` en cada arranque.
