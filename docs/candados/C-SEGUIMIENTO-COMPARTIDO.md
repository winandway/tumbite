## C-SEGUIMIENTO-COMPARTIDO (29 oct 2026) — todos los países

- **Qué faltaba:** el cliente no podía mostrarle a otra persona cómo iba su pedido (Uber Eats lo tiene; Moto ya lo tenía con su viaje).
- **Arreglo:** tabla `pedidos_compartidos` (solo la huella del código). `POST /datos/pedidos/:id/compartir` (solo el dueño, pedido vivo) y `GET /datos/publico/pedido/:codigo` (`apps/servidor/src/rutas/pedidoCompartido.ts`): estado, restaurante, primer nombre del repartidor y su ubicación SOLO en camino; nunca dirección, nombre del cliente ni dinero; sin indexar; terminado = sin datos. Página `/order-status/<código>` (`apps/panel/src/sitio/PedidoCompartido.tsx`), botón «Compartir el seguimiento» en el pedido del cliente. Docs: guía «share-tracking».
- **Prueba:** «C-SEGUIMIENTO-COMPARTIDO» en `rutas/operacion.test.ts`.
