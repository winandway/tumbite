## C-COBRO-DIRECTO (pantallas, C.6, 18 oct 2026)

- Cliente: en el carrito, «¿Cómo pagas?» (tarjeta / efectivo al recibir / transferencia al repartidor) solo si `GET /datos/pais` lo permite; «Pedir y pagar al recibir» crea el pedido sin tarjeta; el seguimiento muestra «Pagas al recibir» con el monto sin propina o la cuenta publicada del repartidor, y «Tengo un problema con el cobro» (ticket de queja).
- Repartidor: en la puerta, tarjeta «Cobra al cliente» con el monto sin propina, lo recibido, «Cobré» y «El cliente no pagó» (confirmación); en Ganancias, «Saldo para comisiones» (disponible, apartado, canje de código) cuando el país lo permite.
- Restaurante: en el pedido, «El repartidor paga este pedido en el mostrador… entrégale el ticket».
- Docs: guías `pay-on-delivery` (clientes) y `cash-orders-and-top-ups` (repartidores), es/en.
- Prueba: `internacional.test.ts` → «pantallas del cobro directo…». Capturas del recorrido: cuando Richard encienda un país en staging (hoy todo apagado).
