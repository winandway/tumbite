## C-MAPA-GOOGLE-EN-IPHONE · El mapa de Google en iPhone queda listo detrás de una variable (26 dic 2026, Richard y Gerencia) — todos los países

**Qué pasó.** En la prueba real de Carro en Novi, el Driver de Richard era un iPhone y el mapa mostraba una raya recta. En iPhone las apps dibujan el mapa de Apple, y los términos de Google no permiten poner su ruta sobre un mapa que no sea de Google. Por eso el iPhone nunca pidió la ruta por las calles (C-RUTA-AL-PASAJERO), ni en Driver ni en la app del cliente (C-MAPA-DEL-PASAJERO). Pasa igual en todos los países.

**Qué se hizo.** El código quedó completo y APAGADO, a la espera de una sola cosa: la llave.

- `packages/compartido/mapaIphone.cjs` (`conMapaGoogleEnIphone`): la llaman los `app.config.js` de Divoox y de Driver. Si la compilación trae `GOOGLE_MAPS_IOS_KEY`, agrega el complemento de mapas con la llave de iPhone y la marca `extra.mapaGoogleIphone`. Sin la variable devuelve la configuración tal cual: ni un paquete nuevo, ni una línea distinta.
- `packages/movil/src/mapaGoogle.ts`: `esMapaDeGoogle()` (Android siempre; iPhone solo con la marca) y `proveedorDelMapa()`. Es la ÚNICA pieza que decide si se pide y se pinta la ruta de Google.
- Mapas que la usan: el del viaje del cliente (`MapaEntrega.tsx`) y los dos de manejo de Driver (`piezas/Mapa.tsx` y `piezas/MapaViaje.tsx`). Los demás mapas del iPhone siguen con el de Apple.
- `scripts/tiendas/guardia-nube.mjs` (`llaveMapaIphone`): al compilar en esta Mac, si existe el archivo `google-maps-ios-key` en la carpeta de claves del proyecto, pasa la variable sola.

**Cómo se enciende (solo falta esto).**

1. Richard enciende «Maps SDK for iOS» en el proyecto de Google de las apps y crea una llave restringida a las dos apps de iPhone (Divoox y Driver). Es un cambio de un servicio de la cuenta: lo hace él, nadie más.
2. La llave se guarda una sola vez en la carpeta de claves del proyecto, con el nombre `google-maps-ios-key`.
3. Se compila el iPhone de Divoox y de Driver como siempre. La compilación la lleva Astra por TestFlight (Apple lo lleva Astra; desde aquí no se toca App Store Connect).
4. Se prueba manejando, con video, antes de mandarlo a revisión (regla de mapas).

**La otra vía, para comparar (no construida): ruta de Apple sobre el mapa de Apple.**

- Costo y términos: las direcciones de Apple (MapKit) no cobran por consulta dentro de una app de iPhone y no tocan Google. No hace falta ninguna llave ni servicio nuevo. Pero la biblioteca de mapas que usamos no las trae: habría que escribir un módulo nativo propio para pedirlas, y mantenerlo.
- Qué tan igual queda a Android: distinto. La ruta la calcula Apple, no el servidor, así que puede ir por otras calles que la del Android del otro lado, y la hora de llegada seguiría saliendo de Google: línea y minutos no cuadrarían. Además, en Venezuela los mapas de Apple tienen menos calles y sectores que los de Google, que es donde más usamos la app.
- Recomendación: la vía de Google. Es la misma ruta y los mismos minutos en iPhone, Android y web, sin código nativo propio. Cuesta la carga de mapa de iPhone dentro del mismo plan de Google, sin consultas nuevas de rutas.

**Pruebas (vistas en rojo).** `packages/compartido/src/mapaIphone.test.ts` (sin llave no cambia nada; con llave enciende; un relleno para la compilación; los mapas y la ruta pasan por la pieza), `packages/movil/src/mapaGoogle.test.ts` (qué mapa pinta cada teléfono), `apps/repartidor/src/viajes/rutaAlPasajero.test.ts` (Driver no pide la ruta sobre el mapa de Apple) y `scripts/tiendas/llaveMapaIphone.test.mjs`.

**Trampa que ya se pisó (revisor, 26 dic).** El complemento de mapas, cuando recibe solo la llave de iPhone, BORRA la llave de Android del manifiesto: los Android siguientes habrían salido sin mapa. Por eso la pieza le pasa siempre las dos. Se comprobó mirando el manifiesto final de Divoox y de Driver (`expo config --type introspect`, con llaves de mentira): la llave de Android está con y sin la de iPhone. Al tocar esta pieza se repite esa mirada.

**Qué NO tocar.**

- No poner la llave en el repositorio ni en `app.json`.
- No pintar la ruta de Google sobre el mapa de Apple «para que se vea igual»: lo prohíben los términos de Google.
- No encender el servicio ni crear la llave por iniciativa propia.
- No decidir «es Google» mirando solo si es Android: siempre `esMapaDeGoogle()`.

**Pendiente de comprobar con la llave puesta:** que el marcador del conductor gire bien y que el mapa de noche se vea igual con el mapa de Google en iPhone. Hoy no se puede probar sin la llave.
