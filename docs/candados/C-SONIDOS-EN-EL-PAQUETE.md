## C-SONIDOS-EN-EL-PAQUETE · Ninguna app sale a la tienda sin sus sonidos (27 dic 2026) — todos los países · Android

- **Qué se rompió:** Divoox se publicó en Google Play con un solo sonido de los suyos (`panico.wav`). Faltaban `aviso.wav`, `llego.wav` y `dinero.wav`, y la próxima versión habría salido sin el timbre de llamada. Comprobado abriendo los paquetes 0.1.105 y 0.1.115.
- **Causa:** `enableShrinkResourcesInReleaseBuilds: true` en `apps/cliente/app.json`, desde el 5 dic (C-NO-RESPONDE-ANR). Quita los recursos que solo se piden por su nombre desde JavaScript. Driver y Merchant ya lo llevaban apagado por esto mismo.
- **Efecto (leído en el código de expo-notifications, sin medir en un teléfono):** si el archivo no está, el canal nace con el tono normal del teléfono, y Android no deja cambiarlo después.
- **Arreglo:** la opción queda en `false` en las tres apps. `enableMinifyInReleaseBuilds` sigue encendido: es lo que mide Google.
- **Candado:** `archivoSinSonidos` (`scripts/tiendas/guardia-nube.mjs`) abre el paquete y compara por contenido los sonidos que declara `app.json`. Frena en `compilar.mjs` (aparta el archivo como `.SIN-SONIDOS`) y en la subida (`sin-franja.mjs`). Las pruebas del código no lo podían ver: el archivo estaba en el proyecto y faltaba en el paquete.
- **Cómo comprobar:** `npx vitest run scripts/tiendas/sonidosEnElPaquete.test.mjs scripts/tiendas/direccionesDelPaquete.test.mjs`.
- **Límite conocido:** un teléfono que ya creó los canales `pedidos`, `llego` y `dinero` con una versión sin sonidos se queda con el tono normal aunque actualice. Para devolvérselos hacen falta canales con otro id, en la app y en el servidor. Está en la fila. El canal `llamada` es nuevo y nace bien.
- **Qué NO tocar:** no encender `enableShrinkResourcesInReleaseBuilds` en ninguna app, ni quitar la revisión para que un paquete pase.
