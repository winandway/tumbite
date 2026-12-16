## C-UNIONES-D1 · La base real no une más de cinco consultas (22 nov 2026) — todos los países

- **Qué se rompió y cómo se veía:** al sumar el comprobante del pago de la comida al borrado de cuenta, «Borrar mi cuenta» respondió «Algo salió mal» (500) en el sitio de pruebas y en el recorrido local. Las pruebas del servidor estaban en verde.
- **Causa real:** la consulta de las fotos del borrado pasó de cinco a seis `SELECT` unidos con `UNION`. D1 corta en cinco («too many terms in compound SELECT»); el motor de las pruebas automáticas no tiene ese tope.
- **Qué se hizo:** el comprobante va en su propia consulta (`borrarCuenta.ts`). Se vio antes de publicar: nunca llegó a producción.
- **Candado:** `apps/servidor/src/unionesD1.test.ts` lee todo el código del servidor y falla si una plantilla une más de cinco `SELECT` (visto en rojo con la consulta de seis). El recorrido `e2e/recorrido/pantallasDeEntrada.spec.ts` («Restaurants: la cuenta se crea desde el teléfono») lo prueba contra la base de verdad.
- **Qué NO tocar:** no volver a sumar un sexto `UNION` a una consulta; se parte en dos.
