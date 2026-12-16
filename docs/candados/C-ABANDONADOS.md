## C-ABANDONADOS (2 nov 2026, CON-5) — todos los países

- **Qué se vio:** el embudo de producción cuadra (31 pedidos empezados, 11 pagados, 11 aceptados, 11 entregados, 18 abandonados sin pagar y cerrados), pero dos pedidos del 12 oct seguían «esperando el pago» tres semanas después, aunque el vigilante corre bien cada pocas horas.
- **Causa:** si Stripe no deja anular el cobro (ya venció, ya se anuló o no existe con la llave actual), el vigilante lo atrapaba, lo escribía solo en la consola y lo volvía a intentar para siempre.
- **Arreglo:** `apps/servidor/src/manager.ts` mira el estado real del cobro: anulado o inexistente → el pedido se cierra; pagado o sin respuesta → no se toca y queda en el registro de errores del superadmin («manager:abandonado:…»), que pone la salud en «pendiente».
- **Prueba:** `operacion.test.ts`, «si Stripe no deja anular porque el cobro ya venció…», comprobada en rojo.
- **Cómo se comprueba en producción después de publicar:** `SELECT COUNT(*) FROM pedidos WHERE estado = 'pago_pendiente' AND creado_en < datetime('now','-1 day')` tiene que dar cero después de la siguiente vuelta del reloj.
