## C-MAPA-DEL-PASAJERO · El pasajero ve la ruta real por las calles y abre el mapa a pantalla completa (26 dic 2026, Richard) — todos los países

**Qué pasó.** Richard hizo un viaje real de Carro en Novi, Michigan. En la app del cliente el mapa era una tarjeta chica que no se abría, con una raya punteada RECTA entre el carro y el destino (cruzando casas), que además apuntaba al destino aunque el conductor todavía viniera a buscarlo. Sus palabras: «la del cliente también estaba fea y desencajada, y el mapa de cliente no se abre… en Uber el cliente puede ver por dónde va en su mapa con más facilidad».

**Causa real.** No era un fallo de Estados Unidos: era una función que faltaba, igual en todos los países. El servidor ya calculaba y guardaba la línea por las calles de cada viaje (para la hora de llegada), pero nunca se la mandaba al pasajero. El mapa del cliente dibujaba una recta de adorno y se volvía a encuadrar con cada ubicación nueva, deshaciendo lo que la persona movía.

**Qué se hizo.**

- Servidor: el viaje trae `rutaMarca` y la ruta nueva `GET /datos/viajes/:id/ruta-mapa` entrega la línea ya guardada del tramo en marcha (viniendo a la recogida, o yendo al destino). Solo el pasajero de ese viaje. **Cero consultas nuevas a Google y cero escrituras**: una lectura por llave primaria.
- App del cliente (`apps/cliente/src/viajes/rutaPasajero.ts`, sin pantalla, se prueba sola): la línea es la real o ninguna, **nunca una recta que parezca ruta**; se borra lo ya recorrido; si el carro se sale más de 150 m se oculta hasta el cálculo siguiente; el conductor se pinta encajado sobre la calle; sin señal del conductor no hay línea y su marca se ve apagada.
- La cámara respeta a la persona: encuadra al abrir y al cambiar de etapa; si movió el mapa, no se le mueve más y aparece «Volver a centrar».
- Botón «Ver mapa»: el mismo mapa a pantalla completa, con el estado, la hora de llegada y el conductor abajo. «Atrás» de Android lo cierra sin salir del viaje.
- Web del cliente: la misma línea sobre el mapa de Google. La línea es «viva»: se actualiza con cada ubicación sin redibujar el mapa ni volver a encuadrarlo (`lineasFijas` y `ponerLineasVivas` en `packages/compartido/src/mapaWebGoogle.tsx`).
- Mientras llega la línea nueva de la misma etapa se sigue viendo la anterior; la de otra etapa nunca se muestra.

**Límites conocidos (no son descuidos).**

- **iPhone:** las apps dibujan el mapa de Apple y los términos de Google prohíben poner su línea ahí. En iPhone el pasajero ve los puntos y el carro, la pantalla completa y «Volver a centrar», pero **sin línea**, hasta que el mapa de Google entre en iPhone (hace falta la llave de iOS y compilación; Apple lo lleva Astra).
- La línea se recalcula como mucho cada 90 segundos; tras un desvío puede tardar. Pasado el tope del día de cálculos con tráfico no hay línea (y entonces no se pinta nada).
- La marca del conductor sigue siendo el isotipo (C-MAPA-ISOTIPO): no se cambió por un carro que gira.
- La página del enlace compartido (`/ride/…`) vive en el módulo congelado «web»: su mapa queda pendiente del papel de ese módulo.

**Cómo comprobar.** `npx vitest run apps/cliente/src/viajes/rutaPasajero.test.ts apps/cliente/src/viajes/candadoMapaDelPasajero.test.ts apps/servidor/src/llegadaEstimada.test.ts`. Cada regla se vio en rojo rompiéndola a propósito. En vivo: un viaje en el sitio de pruebas; mientras el conductor viene, la línea oscura va del carro a la recogida por las calles; a bordo, al destino. Regla de mapas: probar manejando, con video, antes de lanzar.

**Qué NO tocar.** No volver a pintar una recta entre los pines en un viaje. No pedir la línea a Google desde la ruta del pasajero (mirar no gasta). No reencuadrar con cada ubicación. No poner la línea de Google sobre el mapa de Apple.

Ficha: `docs/investigaciones-rea/2026-12-26-mapa-del-pasajero-en-viaje.md`.

**El enlace compartido también (C-MAPA-EN-EL-ENLACE, 26 dic 2026, Richard por Gerencia) — todos los países.** La página `/ride/…` que recibe el familiar o la persona sin app no tenía mapa: sacaba a Google Maps con un punto. Ahora muestra el mapa en vivo con la misma ruta real (`apps/panel/src/sitio/ViajeCompartido.tsx`, pieza `MapaDelEnlace`). La línea sale de `GET /datos/publico/viaje/:codigo/ruta-mapa`: solo con un enlace válido, sin cuenta, sin llamar a Google y sin escribir; con el viaje terminado no entrega nada. La lógica de la ruta (`lineaDelPasajero`, `carroEnElMapa`, `debePedirLinea`) pasó a `packages/compartido/src/rutaPasajero.ts` para que la app y la página usen la misma. Sin llave de mapas queda el enlace de siempre. Pruebas: `apps/panel/src/sitio/ViajeCompartido.test.tsx` (ruta desde el carro hacia adelante; sin línea no hay recta; línea de otro tramo no se pinta; sin llave no hay mapa) y `apps/servidor/src/llegadaEstimada.test.ts` (el enlace ve la línea sin escrituras; un enlace inventado, 404). Papel del congelamiento: `docs/autorizaciones/2026-12-26-web-mapa-enlace.md`.

**Corrección del 26 dic (devolución del revisor):** el carro del enlace se encaja en el comienzo de lo que FALTA por recorrer (no en el de la línea guardada) y la cámara no se reencuadra con cada ubicación (`deslizar`). El mapa del enlace no se carga en la página: va en el marco de C-MAPA-EN-MARCO, porque la dirección lleva un código secreto.
