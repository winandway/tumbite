## C-MAS-PEDIDOS (2 nov 2026) — todos los países

- **Qué es:** «Lo más pedido» arriba del menú del restaurante, con «N.º 1 más pedido» en el primero (como «Most Ordered» de DoorDash).
- **Cómo funciona:** `GET /datos/restaurantes/:id` devuelve `masPedidos` (ids) con `contarMasPedidos` de `packages/compartido/src/masPedidos.ts`: unidades de pedidos ENTREGADOS de los últimos 30 días, solo platos visibles hoy, mínimo 3 unidades, máximo 5. La app los pinta en `apps/cliente/src/app/restaurant/[id].tsx`.
- **Prueba:** `apps/servidor/src/masPedidos.test.ts` (en rojo sin el mínimo de unidades).
- **Qué NO tocar:** el mínimo de unidades (evita un «N.º 1» con un solo pedido).
