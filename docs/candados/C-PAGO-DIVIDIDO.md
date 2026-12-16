## C-PAGO-DIVIDIDO · Saldo Divoox, Pago Móvil y efectivo en cualquier combinación (30 nov 2026, orden de Richard por Gerencia) — Venezuela y todo país con pago en mano · servidor, apps y panel

- **Qué hace:** en viajes de moto y carro, envíos y comida, el cliente paga primero con su Saldo Divoox hasta donde alcance. El resto va todo en efectivo, todo por Pago Móvil o dividido: una parte por Pago Móvil, que el cliente elige de 1 $ en 1 $ y deja al menos 1 $ de cada lado, y el resto en efectivo. La ficha de investigación está en `docs/investigaciones-rea/2026-11-30-pago-dividido.md`: ningún grande documenta la división en tres, y se hace por orden de Richard.
- **Una sola regla:** `partesEnMano`, `rangoParteDividida` y `partesConMonto` en `packages/compartido/src/saldoDivoox.ts`. Las usan el servidor, Driver, la app de clientes y el panel. Si el total sube después de pedir, la diferencia va al efectivo; si baja, se recorta primero el Pago Móvil.
- **Viajes y envíos:**
  - Al pedir se manda `pagoMovilParte` con `metodoPago: 'pago_movil'`, y se guarda en `viajes.pago_movil_parte` (también en `viajes_programados`).
  - El Pago Móvil esperado es solo su parte.
  - El efectivo se confirma con `POST /conductor/operaciones/:id/efectivo`. «No me pagó» abre el caso `efectivo_viaje` con lo esperado y no toca el pago del conductor.
- **Comida:**
  - El saldo cubre lo que cobra el repartidor: el total sin propina y, con pago directo, sin la comida. Se aparta al pedir con la clave `pedido:<id>` en `usos_saldo_divoox`.
  - El saldo vuelve al cancelar (`cancelarConReembolso`, y el reloj como respaldo en `barrerSaldosDePedidos`). Se le paga al repartidor al conciliar.
  - Dividido, el repartidor confirma primero el Pago Móvil (no cierra el cobro) y después escribe el efectivo. «Cobré» suma las dos partes; si falta algo, queda como deuda del cliente, como siempre.
- **Pruebas en rojo comprobado:** `pagoDivididoViajes.test.ts` (diez casos; nueve en rojo sin el arreglo), el bloque C-PAGO-DIVIDIDO de `comidaVenezuelaCircuito.test.ts` (siete casos; cinco en rojo) y las de `saldoDivoox.test.ts` y `decisionPago.test.ts`.
- **Qué NO tocar:**
  - El orden saldo primero y resto en mano.
  - Que la parte de Pago Móvil no crezca si el total sube.
  - La clave `pedido:` del saldo de comida: `barrerSaldos` de los viajes la excluye; si se quita, el reloj devolvería el saldo de un pedido vivo a los 30 minutos.
