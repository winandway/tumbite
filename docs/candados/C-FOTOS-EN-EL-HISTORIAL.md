## C-FOTOS-EN-EL-HISTORIAL · Las dos fotos del pedido quedan en el historial del cliente y del restaurante (25 dic 2026, Richard) — todos los países

- **Qué pidió Richard:** en el recorrido de la prueba de comida, «ambas fotos quedan en el historial del restaurante y del cliente»: la que el conductor toma al recoger en el restaurante y la de la entrega en mano.
- **Qué pasaba:** el restaurante ya veía las dos en su pedido entregado (`FotosDelPedido` en `apps/restaurante/src/Inicio.tsx`). El cliente veía la de entrega al terminar, pero la de recogida solo mientras el pedido iba en camino: al entregarse desaparecía de su pedido.
- **Qué se hizo:** la regla vive en una sola pieza, `muestraFotoRecogida` (`apps/cliente/src/fotosDelPedido.ts`): la foto de recogida se muestra en camino y también con el pedido entregado, siempre que el restaurante haya confirmado que se lo entregó al conductor. La pantalla del pedido (`apps/cliente/src/app/order/[id].tsx`) usa esa pieza. El servidor no cambió: ya le entregaba la foto al cliente del pedido (`GET /datos/pedidos/:id/evidencia/recogida`).
- **Cómo se comprueba:** `npx vitest run apps/cliente/src/fotosDelPedido.test.ts`. Comprobado en rojo: dejando solo «en camino», la primera prueba falla.
- **Qué NO tocar:** no volver a atar la foto de recogida solo al estado «en camino». No mostrarla sin la confirmación del restaurante. La foto de la puerta de la casa del cliente es otra cosa y el equipo no la ve (C-FOTO-PUERTA).
- **Llega con la app:** el cambio es de la app del cliente; sale con su próxima versión en las tiendas.
