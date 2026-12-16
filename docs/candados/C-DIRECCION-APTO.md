## C-DIRECCION-APTO (30 oct 2026) — todos los países

- **Qué es:** como DoorDash y Uber Eats, «Apto, piso o edificio» en su propia casilla del carrito (con borrador). Se guarda en `pedidos.apto` y `direcciones_cliente.apto` (vía COLUMNAS) y se suma a `pedidos.direccion` («… · Apto 4B»), así lo ven sin cambios el repartidor, el restaurante, los correos y el seguimiento. También al cambiar la dirección de un pedido en curso.
- **Candados:** `pedidos.test.ts` («apartamento, piso o edificio») y `e2e/recorrido/notaPlato.spec.ts` (la casilla existe y no se pierde al recargar; en rojo con la versión anterior).
