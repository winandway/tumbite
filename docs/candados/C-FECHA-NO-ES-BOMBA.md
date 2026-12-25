## C-FECHA-NO-ES-BOMBA · Ningún recorrido escribe una fecha fija en una casilla (25 dic 2026) — todos los países · pruebas

- **Qué se rompió.** El recorrido completo de un pedido probaba «Festivos y cierres» marcando al restaurante cerrado el `2026-12-25`. Ese día llegó: el restaurante quedó cerrado de verdad a mitad del recorrido, el pedido no avanzaba y la prueba se quedaba sin tiempo. Desde la medianoche del 25 de diciembre ningún tren pudo subir a main, de ninguna sesión.
- **Qué se hizo.** La fecha se calcula: la próxima Navidad que quede a más de treinta días (`proximaNavidadLejana` en `e2e/recorrido/recorrido.spec.ts`). Una prueba recorre los recorridos y falla si alguno llena una casilla con una fecha escrita a mano.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/fechaFijaRecorrido.test.ts` (en rojo si se vuelve a escribir `.fill('2026-12-25')`).
- **Qué NO tocar.** No escribir fechas fijas en casillas de un recorrido. Las pruebas visuales con reloj fijo (`HORA_FIJA`) no entran aquí: su reloj no avanza.
