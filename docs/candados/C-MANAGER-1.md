## C-MANAGER-1: ningún pedido pagado se queda olvidado (12 oct 2026, noche)

- **Qué se arregló:** un pedido pagado podía quedarse para siempre esperando al restaurante, con el dinero del cliente cobrado y sin nadie que se diera cuenta. El cliente tampoco podía arrepentirse, aunque los términos lo prometen.
- **Pieza única de cancelación** (`apps/servidor/src/manager.ts`, `cancelarConReembolso`): primero aparta el pedido (nadie más lo acepta), después pide la devolución a Stripe con llave de idempotencia `reembolso-<pedido>`, y si Stripe falla lo deja como estaba y devuelve error. **Nunca queda un pedido cancelado con el dinero sin devolver.** La usan el rechazo del restaurante, la cancelación del cliente (`POST /datos/pedidos/:id/cancelar`, solo en `pago_pendiente` o `pagado` y solo su dueño) y el Manager.
- **Manager con reglas, sin IA ni costo** (`vigilarPedidos`): a los 3 y 6 minutos sin aceptar, aviso al celular del restaurante (una sola vez cada uno); a los 10, cancela y devuelve el dinero y avisa a los dos; si un pedido aceptado lleva 15 minutos sin repartidor, correo a `ADMIN_CORREOS` una sola vez. Los tiempos están en `REGLAS`. Corre en el reloj (`/datos/reloj`) y también en el seguimiento del cliente, que pregunta cada 5 segundos: así no depende de que GitHub sea puntual.
- **Bitácora** (tabla `bitacora_pedidos`, un evento por pedido y tipo con `UNIQUE`, que es lo que impide repetir avisos): se ve en el superadmin en `/<dirección secreta>/pedidos/<id>` (`SuperPedido.tsx`, ruta `GET /datos/admin/pedidos/:id`), con estados, quién, hora y lo que hizo el Manager. Se llega desde las compras del cliente y los últimos pedidos del restaurante.
- **App del cliente:** «Cancelar el pedido» en el seguimiento, con confirmación, solo antes de que acepten.
- **Pruebas (comprobadas en rojo):** `operacion.test.ts` bloque C-MANAGER-1 (cancelar, no cancelar ajeno ni aceptado, Stripe caído no cancela, recordatorios una vez, cancelación a los 10 con una sola devolución, seguimiento dispara la regla, alerta sin repartidor una vez, bitácora solo admin), `cancelarApp.test.ts`, `SuperPedido.test.tsx`.
- **No tocar:** el orden «apartar → devolver → si falla, volver atrás». Al revés, una carrera dejaba el dinero devuelto y el pedido aceptado.
- **Sin probar con Stripe real:** anotado en rojo en `VERIFICAR-PAGOS.md`.

### Datos de relleno en producción (12 oct 2026)

Cuatro ciudades con código (MIA, NOV, ORL, TPA; Orlando y Tampa creadas inactivas y con «(pruebas)» en el nombre), seis repartidores y cinco clientes por ciudad, todos con correo `prueba.<rep|cli>.<ciudad>.<n>@ejemplo.com` y «(prueba)» en el nombre. Para borrarlos antes del lanzamiento abierto (con el sí de Richard): primero sus filas en `repartidores`, `repartidor_datos`, `sesiones` y `pedidos`, después `DELETE FROM usuarios WHERE correo LIKE 'prueba.%@ejemplo.com'`, y por último las zonas `US-FL-ORLANDO` y `US-FL-TAMPA` si siguen sin restaurantes reales.

### C-MANAGER-1, segunda parte: semáforo, pedidos en curso y KYC en las fichas (12 oct 2026, noche)

- **Semáforo** (`packages/compartido/src/semaforo.ts`, `semaforoPedido`): una sola pieza que usan el servidor y el panel. Sin aceptar: amarillo a los 3 min, rojo a los 6 (a los 10 el Manager cancela). En cocina: amarillo al pasar el tiempo prometido, rojo 10 min después. Lista sin repartidor: amarillo a los 5, rojo a los 15. En camino: amarillo a los 30, rojo a los 45. Las fechas de la base son UTC sin zona (`fechaBase`). Se muestra con `LuzSemaforo.tsx` (punto de color, minutos u horas, y el porqué si no va bien).
- **Dónde se ve:** en la lista de pedidos del restaurante y en el superadmin «Pedidos en curso» (`GET /datos/admin/pedidos?zona=`, hasta 300 pedidos vivos, rojos primero, se refresca cada 15 s, cada uno enlaza a su bitácora).
- **KYC en las fichas:** la ficha del repartidor y la del restaurante (el KYC es del dueño) traen `kyc` con el estado; si hay fotos, enlace a la revisión.
- **Pruebas (comprobadas en rojo):** `semaforo.test.ts`, `operacion.test.ts` (pedidos en curso solo admin y ordenados, KYC en la ficha), `SuperPedido.test.tsx` (tablero y semáforo del restaurante), `SuperFichas.test.tsx` (estado y enlace del KYC).
- **No tocar:** las reglas del semáforo y las de `REGLAS` en `manager.ts` van juntas; si se cambia una, se cambia la otra.
