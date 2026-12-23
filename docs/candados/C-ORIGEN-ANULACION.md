## C-ORIGEN-ANULACION · la devolución de un cargo por cancelación anulado dice de dónde viene (23 dic 2026, Gerencia) — todos los países · servidor (billetera de Driver)

- **Qué se rompió:** al anular a mano el cargo por una cancelación cobrada en mano, `anularDeudaPasajero` (`cancelacionCredito.ts`) devuelve el descuento con un movimiento positivo de referencia «deuda-viaje:<id>:anulada». Ese movimiento llegaba a la app sin `origen`, y Driver lo sumaba como un cobro nuevo: con 1400 ganados mostraba 1550.
- **Causa real:** `GET /datos/billetera` (`rutas/dinero.ts`) le pone `origen` a cada referencia conocida, y esa no estaba en la lista.
- **Qué se hizo:**
  - La billetera da `origen: 'anulacion_cancelacion'` a esa referencia, igual que ya hace con `saldo_a_ganancias`. Astra prepara la app para ese nombre exacto.
  - Las apps viejas no conocen ese origen y lo leen por su concepto («ajuste»), como hasta ahora.
  - No cambian montos, asientos ni lo que se puede retirar.
  - El cargo original (negativo) sigue con `cancelacion_cobrada`. Los totales del servidor suman todos los movimientos, así que el cargo y su devolución se cancelan: el saldo vuelve a lo de antes del cargo. Ningún total del servidor cuenta los positivos de «ajuste» como ganancia.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/unViajeUnConductorDueno.test.ts -t ORIGEN-ANULACION`. Antes, la devolución salía con `origen: null`.
- **Qué NO tocar:**
  - No renombrar «anulacion_cancelacion»: la app lo lee por ese nombre exacto.
  - No cambiar la referencia «deuda-viaje:<id>:anulada»: de ella dependen la anulación que se hace una sola vez y este origen.
