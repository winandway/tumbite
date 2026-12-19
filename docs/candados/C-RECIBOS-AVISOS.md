## C-RECIBOS-AVISOS: cada aviso de campaña guarda su ticket y el reloj pide el recibo de entrega (6 dic 2026, apertura de Guayana) — todos los países

- **Qué se rompió:** la campaña «28 personas · 9 con notificaciones activas» decía que los avisos salían «sin fallos», pero nadie sabía si llegaban. Expo contesta «ok» cuando TOMA el aviso; si llegó al teléfono se sabe solo por el **recibo**, que se pide aparte con el número del ticket. No se guardaba el ticket: el recibo nunca se pedía.
- **Prueba real del 6 dic:** la cuenta de prueba «Soporte Prueba Conductor» tenía su teléfono «activo» en la base; el aviso de prueba salió «ok» y el recibo dijo `DeviceNotRegistered` (la app ya no estaba en ese teléfono). Es decir: **«con notificaciones activas» contaba teléfonos muertos**.
- **Qué se hizo:** tabla `avisos_recibos` (ticket, campaña, persona, token, estado, motivo). `enviarALosTelefonos` devuelve los tickets; la ruta de envío de Marketing los guarda; la tarea del reloj `recibos_avisos` pide los recibos pasados 15 minutos (hasta 1000 por vuelta), anota `entregado` o `fallo` con el motivo y apaga el teléfono con `DeviceNotRegistered`. Un ticket sin recibo pasado un día queda `sin_recibo`. Se borra con la cuenta.
- **Prueba en rojo:** `apps/servidor/src/recibosAvisos.test.ts` (comprobada en rojo quitando el guardado de tickets).
- **Guion:** `scripts/produccion/aviso-prueba-cuenta.mjs <id> [--esperar]` manda un aviso de prueba a UNA cuenta marcada de prueba y espera su recibo (solo lee la base).
- **Qué NO tocar:** no pedir recibos antes de 15 minutos (Expo todavía no los tiene); no quitar el apagado por `DeviceNotRegistered`; no contar como «avisos activos» lo que el recibo ya dio por muerto.

### Registro renovado · ensayo del 19 de diciembre de 2026

La migración de COLUMNAS en apps/servidor/src/esquema.ts incorpora avisos_recibos.registro_visto_en TEXT nullable a bases existentes. schema.sql y esquemaColumnas.ts cubren instalaciones nuevas. Sin rellenar históricos. Un recibo solo apaga el dispositivo del titular si conserva la inscripción observada al seleccionar el envío y es anterior al ticket. Verificar en ensayo la migración repetida y la salud de cada base antes de publicar. Para revertir el servidor conservar la columna opcional.
