## C-TASA-DEL-PAGO (8 dic 2026) — Venezuela

- **Regla de Richard:** los bolívares de un pago al conductor salen de la tasa oficial del DÍA EN QUE EL GERENTE LO MARCA PAGADO, no del día en que el conductor lo pidió.
- **Cómo:** `pagarRetiroPagoMovil` llama a `tasaVigente` en el momento del pago y guarda `pago_tasa` y `pago_monto_local`.
- **Prueba:** `apps/servidor/src/retirosPagoMovil.test.ts` («C-TASA-DEL-PAGO»): pedido con tasa 100, pagado al día siguiente con tasa 200 → vale 200. En ROJO usando la tasa del día anterior.
