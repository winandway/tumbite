## C-CORREO-CUPO-NACIONAL · el cupo diario de correo y la fila de correos en espera son uno, aunque un estado tenga su base (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). Con un estado en su propia base, sus correos no veían el cupo del día: salían aunque el país ya fuera por el 80 %, y lo aplazado quedaba en una fila que ningún reloj vaciaba.
- **Causa real:** `correo.ts` leía y escribía `correo_cuentas` y `correos_aplazados` en la base de la petición.
- **Qué se hizo:** el cupo, las cuentas del día y la fila de espera van siempre a la central. Al borrar una cuenta de un estado, sus correos en espera se borran también de la central.
- **Cómo comprobar (vistas en ROJO antes del arreglo):** `apps/servidor/src/correoCupo.test.ts`, bloque C-CORREO-CUPO-NACIONAL. Sin el arreglo, el correo salía («expected true to be false») y el correo en espera seguía en la central tras el borrado.
- **Qué NO tocar:** las dos tablas están en `QUEDAN_EN_LA_CENTRAL`. La variable no puede llevar la palabra «cupo» en una línea con números (C-CORREO-CUPO-DEL-PROVEEDOR).
