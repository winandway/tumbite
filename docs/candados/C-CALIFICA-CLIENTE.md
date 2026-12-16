## C-CALIFICA-CLIENTE (29 oct 2026) — todos los países

- **Qué faltaba:** el repartidor no podía decir cómo le fue con un cliente (Uber lo tiene).
- **Arreglo:** tabla `calificaciones_cliente` (una por pedido). `GET /datos/repartidor/por-calificar` (entregas de las últimas 24 h sin calificar) y `POST /datos/repartidor/pedidos/:id/calificar-cliente` (solo su repartidor, una vez; motivo solo con 3 estrellas o menos) en `rutas/repartidorGrandes.ts`. Superadmin: «Nota de los repartidores» en la ficha del cliente. App Driver: «Califica a tus clientes de hoy» en Pedidos (`grandes/CalificarCliente.tsx`). Solo lo ve soporte; no bloquea a nadie. Docs: guía «rate-customer».
- **Prueba:** «C-CALIFICA-CLIENTE» en `rutas/operacion.test.ts`.
