## El dinero de cada uno en el recorrido y C-BILLETERA-MENSAJES (13 oct 2026)

- **Recorrido:** beneficios del restaurante (lo que le toca = su venta entregada), billetera del repartidor con conectar el banco y retirar (saldo en cero al final) y una oferta rechazada que no se le asigna. Capturas en las guías de beneficios y de billetera.
- **Fallo real que destapó (C-BILLETERA-MENSAJES):** en la billetera del repartidor, «Retirar a mi banco» no mostraba ni la confirmación ni el error; solo salían en la pantalla de inicio. Ahora salen en la misma billetera. Candado: `billeteraMensajes.test.ts` (en rojo comprobado).
- **Detalles:** la fecha de los movimientos del restaurante salía con segundos («10/13/2026, 7:26:33 PM»); ahora sale como en la billetera del repartidor («13 oct, 19:28»). El ejemplo de dinero de la guía «Un pedido de punta a punta» venía de un plan anterior; ahora cuenta lo que pasa en la prueba con el plan Inicial (restaurante 17.11, repartidor 8.70, Tumbite 0.37).
- **Para que la segunda corrida no se trabe:** al final de cada corrida no queda ningún pedido aceptado sin repartidor (si quedaba, la oferta le llegaba al repartidor de la corrida siguiente).
