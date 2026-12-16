## C-HORARIO-2359 — «cierra 23:59» es abierto hasta el final del día (17 nov 2026) — todos los países

- **Qué se rompió:** la verificación del principal falló a las 11:59 p. m. de Miami: el restaurante de prueba, abierto «00:00 a 23:59» todos los días, rechazó el pedido con «el restaurante está cerrado a esta hora». Le pasaba igual a cualquier restaurante real con ese horario durante el último minuto del día (y a las franjas del menú).
- **Causa real:** `abiertoPorHorario` (`packages/compartido/src/horarios.ts`) trataba «23:59» como cierre exacto a las 23:59, y 23:59 es la última hora que se puede escribir.
- **Arreglo:** «23:59» cuenta como fin del día (minuto 1440). Las demás horas no cambian.
- **Candado (visto en rojo):** «C-HORARIO-2359» en `packages/compartido/src/horarios.test.ts` (11:59:30 p. m. abierto; las 12:00 a. m. ya son del día siguiente).
- **No tocar:** no volver a comparar «23:59» como un cierre normal.
