## C-QUEJA-SIN-COBRO · un pedido que nunca se cobró no propone reembolso (17 dic 2026, Gerencia por Richard) — todos los países · servidor

- **Qué se rompió:** la cuenta de cliente de la revisión abrió el reporte #C2D7 («Pepperoni pizza was missing») sobre un pedido de noviembre que se canceló sin pagarse. El servidor propuso 14 dólares «a revisar» y la app le dijo a la persona que se revisaría ese monto, sobre un pedido que nunca se le cobró.
- **Causa real:** `POST /datos/quejas` calculaba el monto propuesto con el valor de los platos elegidos sin mirar si el pedido llegó a cobrarse.
- **Qué se hizo:** un pedido `cancelado` sin `pagado_en` abre la queja igual (la persona queda escuchada) pero con propuesta en cero. Prueba en rojo en `quejasGuiadas.test.ts`.
- **Cómo comprobar:** `cd apps/servidor && npx vitest run src/quejasGuiadas.test.ts`; quitar la condición `nuncaSeCobro` en `rutas/tickets.ts` y la prueba «C-QUEJA-SIN-COBRO» se pone en rojo.
- **Qué NO tocar:** el reembolso automático sigue exigiendo pedido `entregado`; un pedido cancelado que sí se pagó conserva su propuesta. La cuenta de revisión no tiene trato especial: la regla es igual para todos.
