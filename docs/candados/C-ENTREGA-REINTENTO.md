## C-ENTREGA-REINTENTO · Reintentar «entregado» no da error ni paga dos veces (28 oct 2026)

- **Qué se rompió y cómo se vio:** en el recorrido del sitio de pruebas, la respuesta de «entregado» se perdió en el camino; la app reintentó y el servidor contestó «Este pedido no está en camino contigo» (409) aunque el pedido YA estaba entregado. Con mala señal (Venezuela) el repartidor vería un error en la puerta. Se encontró leyendo el rastro de red del recorrido.
- **Arreglo:** `POST /datos/repartidor/pedidos/:id/entregado`: si el pedido ya está entregado por ESE repartidor, responde 200 con `yaEntregado: true`; otro repartidor sigue recibiendo 409. No se acredita nada de nuevo.
- **Prueba:** `rutas/operacion.test.ts` («de pagado a entregado, con dinero acreditado una sola vez»), comprobada en rojo.
