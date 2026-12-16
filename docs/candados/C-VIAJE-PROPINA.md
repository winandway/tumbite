## C-VIAJE-PROPINA (29 oct 2026) — todos los países; donde Moto esté encendido

- **Qué es:** propina después de un viaje pagado con tarjeta (`POST /datos/viajes/:id/propina`, `propinaViaje` en `viajesCobro.ts`), con la tarjeta guardada, una vez y hasta 7 días después; va entera al conductor (`movimientos`, concepto `propina`, referencia `propina-viaje-<id>`) y solo si Stripe confirmó el cobro. App: botones de propina en `ViajeEnCurso.tsx`.
- **Prueba:** `viajeTarjeta.test.ts`.
