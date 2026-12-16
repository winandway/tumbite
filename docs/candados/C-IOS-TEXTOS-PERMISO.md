## C-IOS-TEXTOS-PERMISO (30 oct 2026) — EE. UU. (App Store)

- **Qué se rompió:** las compilaciones de iPhone de Divoox y Divoox Driver «se subieron» bien según Expo, pero nunca aparecieron en App Store Connect. Apple las rechazó al procesarlas con el error 90683: faltaba `NSMotionUsageDescription` (una librería toca el sensor de movimiento aunque la app no lo pida).
- **Cómo se ve el motivo:** `GET /v1/apps/<id>/buildUploads` con la llave de la API muestra `state.errors` de cada subida (el listado de compilaciones no muestra las rechazadas).
- **Causa real:** `expo-location` estaba configurado con `motionUsagePermission: false`, y ese `false` BORRA el texto al generar el proyecto nativo (el primer arreglo, solo en `infoPlist`, dio verde y Apple siguió rechazando la compilación 7 del cliente y la 2 de Driver). Se comprueba con `npx expo config --type introspect` dentro de la app: tiene que salir `NSMotionUsageDescription`.
- **Arreglo:** el texto en `expo.ios.infoPlist` de las tres apps y en `motionUsagePermission` de `expo-location`. La prueba `packages/compartido/src/textosPermisosIos.test.ts` se pone en rojo si a una app le falta un texto exigido o si un plugin tiene el permiso de movimiento en `false` (las dos comprobadas en rojo).
- **No tocar:** ningún texto de permiso se quita de `app.json` sin comprobar antes en `buildUploads` que Apple acepta la compilación.
