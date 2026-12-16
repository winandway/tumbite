## C-OFERTA-VENCIDA-SE-CIERRA en comida (16 dic 2026, todos los países · Driver)

- **Qué se rompió:** en el sitio de pruebas, un pedido de comida en Novi pasó más de quince minutos sin que el único conductor conectado viera ninguna oferta. El servidor sí se la ofrecía cada dos minutos.
- **Causa real:** el teléfono guardaba como vencido el PEDIDO entero (clave `comida@<pedido>`). Si el conductor dejaba pasar la primera oferta, la reoferta del mismo pedido nunca se mostraba durante toda la sesión. En los viajes ya se había resuelto con `claveOferta` (viaje y vencimiento); en comida faltaba.
- **Qué se hizo:** `claveOfertaComida` (pedido y hora de la oferta) y `ofertaComidaParaMostrar` en `apps/repartidor/src/viajes/ofertaTiempo.ts`; el inicio la usa para elegir la tarjeta, como `key` (cuenta atrás y alarma desde cero) y al vencer.
- **Pruebas:** `ofertaComidaReoferta.test.ts` (comprobada en rojo) y `ofertaVencida.test.ts` al día.
- **Qué NO tocar:** la clave de una oferta de comida nunca vuelve a ser solo el pedido.
