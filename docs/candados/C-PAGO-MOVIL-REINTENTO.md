## C-PAGO-MOVIL-REINTENTO · El reintento de «sí me llegó» completa el cobro de un pedido (14 nov 2026) — Venezuela

- **Qué se rompió:** si «sí me llegó» quedaba anotado en `pedidos_pago_movil` pero `confirmarCobro` fallaba, el reintento respondía «igual» y el cobro quedaba pendiente para siempre.
- **Cómo funciona:** en `POST /datos/repartidor/pedidos/:id/pago-movil`, con la decisión «igual», estado `recibido`, `recibido: true` y `cobro_estado` pendiente, se llama `confirmarCobro` (que solo cambia un cobro pendiente: no confirma dos veces).
- **Prueba:** `rutas/comidaVenezuelaCircuito.test.ts` («C-PAGO-MOVIL-REINTENTO», en rojo antes del arreglo).
