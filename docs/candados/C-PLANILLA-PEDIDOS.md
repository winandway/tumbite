## C-PLANILLA-PEDIDOS (2 nov 2026) — todos los países

- **Qué es:** «Descargar tus pedidos» al final del tablero del panel del restaurante: planilla CSV de un rango de fechas, como el reporte de pedidos de Uber Eats Manager.
- **Cómo funciona:** `GET /datos/mi-restaurante/pedidos/planilla?desde=&hasta=` en `apps/servidor/src/rutas/informes.ts` (dueño o manager, hasta 5.000 pedidos, sin `pago_pendiente`). Columnas: fecha, pedido (6 letras), estado, artículos, moneda, subtotal, comisión, tu pago y propina, con decimales (`montoATexto`) y celdas seguras (`celdaCsv`). Nada del cliente. El enlace del panel viaja con la cookie de la sesión (`apps/panel/src/panel/PlanillaPedidos.tsx`).
- **Prueba:** `apps/servidor/src/planillaPedidos.test.ts` (en rojo sin la ruta) y `apps/panel/src/panel/PlanillaPedidos.test.tsx`.
- **Qué NO tocar:** que no salgan nombre, teléfono ni dirección del cliente, y que solo vea los pedidos de su propio restaurante.
