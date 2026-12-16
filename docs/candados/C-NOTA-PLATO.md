## C-NOTA-PLATO (30 oct 2026) — todos los países

- **Qué es:** «Instrucciones especiales» por plato (Uber Eats y DoorDash). La nota viaja en cada línea (`nota`, máximo 140 letras, limpia con `limpiarNotaPlato`), el mismo plato con otra nota es otra línea del carrito (`claveDeLinea` la incluye) y `textoLinea` la escribe («· Nota: …»), así que sale sola en el carrito, el panel, la comanda, la app del restaurante, la del repartidor y los correos.
- **Candados:** `packages/compartido/src/notaPlato.test.ts`, `pedidos.test.ts` («nota por plato») y `e2e/recorrido/notaPlato.spec.ts` (en rojo con la versión anterior). Captura: `docs/capturas/nota-plato-carrito-es.png`. Guía: Docs → «Instrucciones especiales para un plato».
