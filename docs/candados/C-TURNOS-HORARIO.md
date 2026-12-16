## C-TURNOS-HORARIO (29 oct 2026) — todos los países

- **Qué se rompió:** en «Mis turnos» del Driver el domingo 1 de noviembre salía dos veces y, desde ahí, cada día empezaba a las 11 p. m. del anterior: se sumaban 24 horas y el día del cambio de hora dura 25.
- **Arreglo:** `inicioDelDia(ahora, n)` en `packages/compartido/src/turnos.ts` (por calendario, con `setDate`); `apps/repartidor/src/grandes/Turnos.tsx` lo usa para los días y para las horas de cada día.
- **Prueba:** `packages/compartido/src/turnos.test.ts`, en la hora de Miami aunque la nube corra en UTC; comprobada en rojo con la suma de 24 horas.
