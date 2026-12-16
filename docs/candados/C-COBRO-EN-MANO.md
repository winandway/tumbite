## C-COBRO-EN-MANO · Pedido que se cobra al recibir: textos fieles a cómo se cerró (14 nov 2026) — Venezuela y Colombia (todo pago directo)

- **Qué se rompió:** un pedido en efectivo cerrado con «El cliente no pagó» le decía al cliente «Si ya habías pagado, te devolvimos todo el dinero» (falso: no pagó y quedó con deuda) y el tipo de entrega decía «Dejar en la puerta».
- **Arreglo:** el seguimiento (`GET /datos/pedidos/:id/seguimiento`, `rutas/operacion.ts`) devuelve `motivoCancelacion: 'no_pago'` cuando `cobro_estado = 'no_pagado'`; `entrega` sale `mano` para todo pedido que no es con tarjeta (`rutas/pedidos.ts`, también los viejos). En la app del cliente (`app/order/[id].tsx`) los pedidos de pago directo usan `motivosDirecto` («No se te cobró nada», o la deuda pendiente si no pagó); los textos de devolución a la tarjeta quedan solo para tarjeta.
- **Prueba:** `rutas/comidaVenezuelaCircuito.test.ts` («el cliente no pagó…»), rojo comprobado con el código anterior.
- **No tocar:** no se cambia la `entrega` guardada al crear el pedido (el paso de entregar en la puerta del circuito lo usa); solo lo que se muestra.
