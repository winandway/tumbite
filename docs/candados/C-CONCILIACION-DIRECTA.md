## C-CONCILIACION-DIRECTA: la conciliación diaria no mezcla el cobro en mano (19 oct 2026)

- **Qué se rompía:** la conciliación del día sumaba los pedidos en efectivo o transferencia al repartidor como si hubieran pasado por Stripe y la billetera. Desde el primer pedido en mano el día salía «no cuadra» (se esperaba un abono al restaurante que nunca existe) y un pedido en mano cancelado contaba como «devuelto».
- **Cómo quedó:** `apps/servidor/src/conciliacion.ts` cuenta solo `metodo_pago = 'tarjeta'` en vendido, abonos, capturado y devuelto. Los pedidos en mano van aparte en el detalle, por moneda: `directos_<MONEDA>`, `directosConDiferencia_<MONEDA>`, `directosPendientes_<MONEDA>`. Cada pedido en mano tiene su propia conciliación (`conciliacion_estado`). Estados Unidos con tarjeta no cambia.
- **Prueba:** `internacional.test.ts`, «la conciliación diaria no mezcla el cobro en mano…». Rojo comprobado sin el arreglo (`cuadra` daba falso).
- **No tocar:** no sumar montos de monedas distintas en una misma cifra.
