## C-PROMO-USOS-PAGADOS (BRF-3, 2 nov 2026). Todos los países.

- **Qué se rompía y cómo se veía:** en «Promociones» del restaurante, la columna de usos contaba también pedidos que el cliente nunca pagó (estado `pago_pendiente`): el restaurante veía «1 uso» de una promoción sin que hubiera entrado ninguna venta.
- **Causa real:** `resumenPromociones` (apps/servidor/src/promociones.ts) usaba la misma cuenta `USOS` del tope (todo lo que no está cancelado) para mostrar los usos.
- **Arreglo:** dos cuentas. `USOS` (no cancelados, incluye los que esperan el pago) sigue mandando para el tope y para «disponible», así dos clientes no se llevan el último uso; `USOS_PAGADOS` (sin `cancelado` ni `pago_pendiente`) es la que ve el restaurante. Si el pago no llega, el pedido abandonado se cancela solo y libera el uso (C-ABANDONADOS).
- **Commit:** 3077e4418.
- **Prueba (comprobada en rojo el 2 nov, revirtiendo el arreglo en una copia aparte):** `apps/servidor/src/promocionesRestaurante.test.ts`, «BRF-3: un pedido sin pagar no aparece como uso…» (pedido con descuento sin pagar → `usos: 0`).
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/promocionesRestaurante.test.ts`.
- **Qué NO tocar:** el tope de usos sigue contando los `pago_pendiente`; no unificar las dos cuentas.
