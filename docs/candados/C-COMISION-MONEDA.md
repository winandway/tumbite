## C-COMISION-MONEDA · Un viaje no se activa en una moneda sin comisión (13 nov 2026) — Venezuela y todos los países

- **Qué se rompía (en silencio):** la política de comisión del prepago exige la MISMA moneda que el viaje (`elegirPolitica`, `packages/compartido/src/finanzas.ts`). Una ciudad de Venezuela con la tarifa en dólares y la política en bolívares no cobraba ninguna comisión y nadie se enteraba.
- **Arreglo:** `exigirComisionEnMoneda` (`apps/servidor/src/finanzas/conductor.ts`) responde 409 `campo: 'moneda'` si el país cobra por prepago ese servicio pero no en la moneda de la ciudad. Corre al crear la tarifa (`POST /datos/admin/viajes/tarifas`) y al encender un servicio de viajes en una zona (`PUT /datos/admin/servicios/:id/zonas/:zona`). EE. UU. no tiene prepago (Stripe Connect): no cambia nada.
- **Canario:** la pieza `viajes` de `/datos/salud` (`saludViajes`) cuenta las tarifas activas en una moneda que la comisión del país no cubre: si hay alguna, «error».
- **Prueba:** `apps/servidor/src/rutas/comisionMoneda.test.ts` (3), comprobada en rojo quitando las dos llamadas y la cuenta del canario.
- **Qué NO tocar:** no «arreglar» el canario relajando la comparación de moneda en `elegirPolitica`: la comisión se cobra en la moneda del viaje, nunca convertida.
