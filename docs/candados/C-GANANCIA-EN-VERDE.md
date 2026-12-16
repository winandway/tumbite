## C-GANANCIA-EN-VERDE en Driver (16 dic 2026, todos los países · Driver)

- **Qué se rompió:** en «Ganancias» de Driver, el total del periodo, el desglose (base, propinas, total) y lo ganado en cada pedido salían en negro. La regla de Richard del 15 dic dice que toda ganancia va en verde, sobre una tarjeta verde suave. El auditor de tiendas lo vio en las capturas.
- **Qué se hizo:** también la píldora «$X today» de arriba del mapa (`PildoraGanancias`, `packages/movil/src/driverKit.tsx`) pasó de negra a verde sobre verde suave. Y la tarjeta del total con fondo `COLOR.exitoSuave` y borde `COLOR.exitoBorde`, y las cifras en `C.exito`, en `Inicio.tsx` y `grandes/Ganancias.tsx`.
- **Prueba:** `apps/repartidor/src/gananciaEnVerde.test.ts`, comprobada en rojo con el color viejo.
- **Qué NO tocar:** ninguna cifra de ganancia de Driver vuelve a negro ni a rojo.
