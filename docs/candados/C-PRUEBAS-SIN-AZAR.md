## C-PRUEBAS-SIN-AZAR · buscar un dato reservado no tropieza con un identificador al azar (12 dic 2026) — todos los países · pruebas del servidor

- **Qué se rompió:** el 12 dic la verificación completa salió en rojo por `fichaOperacion.test.ts` sin que nada estuviera mal. La prueba comprueba que el PIN (8642) no viaja en la ficha buscando esas cifras en todo el texto, y el identificador al azar del pasajero terminó en «…018642». Falla una vez cada tantas corridas y tumba un tren entero.
- **Dónde más vivía:** el mismo patrón en `comunicaciones.test.ts` (código del SMS), `lugaresInicio.test.ts` y `buscadorInterno.test.ts` (tres cifras de un teléfono: el más expuesto).
- **Qué se hizo:** `apps/servidor/src/pruebas/sinIdentificadores.ts` da el texto sin los identificadores al azar; las cuatro pruebas lo usan. El dato reservado se sigue buscando igual: no se bajó ninguna exigencia.
- **Prueba (vista en rojo con el caso real):** `apps/servidor/src/pruebas/sinIdentificadores.test.ts`; además recorre las pruebas del servidor y falla si alguna vuelve a buscar cifras en el texto crudo.
