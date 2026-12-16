## C-VIAJE-TARJETA (29 oct 2026) — todos los países; solo donde Moto esté encendido (hoy, el sitio de pruebas)

- **Qué es (como Uber, con el circuito de Comida):** `POST /datos/viajes` con `metodoPago: 'tarjeta'` deja el viaje en `pago_pendiente` y abre una autorización por el precio fijo (`abrirCobroViaje`, `apps/servidor/src/viajesCobro.ts`, tabla `cobros_viaje`). Solo el aviso firmado `payment_intent.amount_capturable_updated` con el monto exacto lo pasa a `buscando`. Al terminar se captura lo final, nunca más de lo autorizado, y lo cobrado se acredita entero al conductor en `movimientos` (la comisión sigue saliendo de su prepago). Cancelar: sin cargo se anula la autorización; con cargo se captura solo el cargo y no queda deuda. «No se presentó» cobra su cargo igual. Sin conductor, o un pago que nunca se autorizó en 20 minutos: se anula.
- **App:** `PedirMoto.tsx` con «Efectivo | Tarjeta» y la hoja de pago de siempre (`PagoTarjeta`).
- **Prueba:** `apps/servidor/src/viajeTarjeta.test.ts` (rojo comprobado quitando el cobro al terminar).
- **Sin probar con dinero real.** Moto sigue apagada en producción.
