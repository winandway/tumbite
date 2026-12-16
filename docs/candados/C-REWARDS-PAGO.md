## C-REWARDS-PAGO (30 oct 2026) — todos los países

- **Qué es:** `pagarPremios` (corre al final del cálculo diario): un premio «ganado», con 14 días sin reclamos (`DIAS_RETENCION`) y su presupuesto reservado, pasa a «pagado» con UNA sentencia condicionada y acredita la billetera con un movimiento `ajuste`, referencia `premio:<programa>:<hito>` e id fijo `premio-<repartidor>-<programa>-<hito>` (nunca dos veces). Paga el menor entre el monto del hito y lo reservado. Sin reserva no paga. Queda en `rewards_eventos`.
- **Ojo:** la tabla `movimientos` no admite el concepto «premio» (su CHECK); por eso es `ajuste` con su referencia. Para reportes, filtrar `referencia LIKE 'premio:%'`.
- **Candado:** `sombra.test.ts` (diez a la vez = un pago y un evento; dentro de los 14 días no paga; sin reserva no paga).
