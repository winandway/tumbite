## C-PRECISION-PEDIDOS (29 oct 2026) — todos los países

- **Qué es (como la «precisión de pedidos» de DoorDash Merchant):** el tablero del restaurante (`GET /datos/restaurante/tablero` en `rutas/operacion.ts`) suma `pedidosConProblemasMes` (pedidos con queja de plato faltante, equivocado o dañado en 30 días), `precisionPct` (entregados sin problema) y `reembolsosMes` (devoluciones del mes en su moneda). Se ve en el panel (`TableroRestaurante.tsx`) y en la app (`Estadisticas.tsx`, «Con problemas»). Docs: guía «dashboard».
- **Prueba:** `rutas/operacion.test.ts` (tablero).
