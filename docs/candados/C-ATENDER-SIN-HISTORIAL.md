## C-ATENDER-SIN-HISTORIAL · atender a una persona no lee los viajes de las demás (16 dic 2026, fase cero F0-3, autorizada por Richard) — todos los países · servidor (esquema)

- **Qué se rompió:** nada visible todavía. Cuatro consultas de un viaje leían los viajes guardados de toda la gente para atender a una sola persona, y su costo crecía con cada viaje guardado.
- **Causa real:** faltaban tres índices. Al pedir un viaje y al sumar los puntos por esperar, la base elegía el índice del tablero del superadmin (`operaciones_viaje_creado`) en vez de uno de la persona. Al buscar conductor, `viajes` no tenía índice de los viajes vivos (por empezar y con el pago sin terminar).
- **Qué se hizo:**
  - Tres índices en la lista `INDICES` de `apps/servidor/src/esquema.ts`, junto a `operaciones_viaje_creado`: `operaciones_cliente_tipo` (los viajes de una persona por tipo), `viajes_por_empezar` (parcial: asignados y con el conductor en el punto) y `viajes_pago_pendiente` (parcial: el pago sin terminar). Cada uno suma una fila por viaje.
  - El medidor de lecturas de las pruebas (`pruebas/lecturas.ts`) cuenta un recorrido por un índice parcial con las filas que ese índice guarda, no con la tabla entera.
  - Se crean solos al publicar, con el resto del esquema.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run src/atenderSinHistorial.test.ts` (servidor). Guarda miles de viajes de otras personas y mide un viaje entero, de pedir a terminar, con una vuelta de cada app en medio. Sin los tres índices falla y nombra las cuatro consultas (pedir el viaje, «¿sigues en camino?», los pagos sin terminar y los puntos por esperar); con ellos pasa. Comprobado el 16 dic quitándolos.
- **Qué NO tocar:** no quitar ninguno de los tres (hacen falta los tres juntos); no cambiar las columnas ni la condición de los parciales sin volver a medir con esta prueba; no subir el umbral de la prueba para que una consulta nueva pase: se arregla la consulta o se le da su índice.
