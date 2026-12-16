## C-ACEPTAR-SOLO (30 oct 2026) — todos los países

- **Qué es:** el «auto-confirm» de DoorDash. Columna `restaurantes.aceptar_solo` (vía COLUMNAS), ruta `PATCH /datos/mi-restaurante/aceptar-solo` (dueño o manager), pieza `aceptarSiEsAutomatico` en `apps/servidor/src/rutas/operacion.ts`.
- **Dónde corre:** al final de `correosDePedidoPagado` (todos los caminos de pago: tarjeta, aviso de Stripe, cobro directo), en un `finally` para que un correo caído no la salte, y en el vigilante (`manager.ts`) para los programados cuya ventana se abrió y los que esperaban la decisión de un plato agotado.
- **Candados:** `operacion.test.ts` («aceptación automática») y `PedidosAceptarSolo.test.tsx`. Ficha: `docs/investigaciones-rea/2026-10-30-aceptar-solo.md`. Guía pública: Docs → Para restaurantes → «Aceptar pedidos automáticamente».
- **No tocar:** nunca aceptar un pedido con un plato agotado pendiente ni un programado fuera de su ventana.
