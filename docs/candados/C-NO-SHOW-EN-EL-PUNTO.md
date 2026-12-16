## C-NO-SHOW-EN-EL-PUNTO · «no se presentó» solo desde el punto de recogida (7 dic 2026) — todos los países

- **Qué se rompió.** En Guayana (viaje 7F6C43) el conductor marcó «no se presentó» a 1,4 km del punto, siete minutos después de «llegué», y al pasajero se le cobraron 0,75 dólares.
- **Causa real.** El paso `no-se-presento` solo exigía los 5 minutos de espera; no miraba dónde estaba el conductor (llegar e iniciar sí).
- **Qué se hizo.** `no-se-presento` pasa por la misma comprobación de ubicación fresca dentro del radio de llegada que `llegue` e `iniciar` (`rutas/viajes.ts`). Como Uber: el cargo por no presentarse solo desde el punto.
- **Cómo comprobar.** `apps/servidor/src/cancelacionJusta.test.ts` («solo si el conductor sigue en el punto de recogida»), en rojo si se quita `nombre === 'no-se-presento'` de la condición.
- **Qué NO tocar.** Ningún cargo al pasajero por no presentarse sin la ubicación del conductor en el punto.
