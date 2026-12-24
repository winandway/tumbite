## C-MERCHANT-R8 · Merchant se compila optimizado para cumplir con Google Play (24 dic 2026, Richard) — todos los países · Merchant Android

- **Qué se veía:** Play Console avisó en Driver «La optimización del código DEX está por debajo de nuestro umbral», con fecha febrero de 2027. Merchant era la única app que quedaba sin el optimizador de Android (R8): le iba a llegar el mismo aviso.
- **Qué se hizo:** la misma receta de Divoox (C-NO-RESPONDE-ANR) y de Driver (C-DRIVER-R8): `expo-build-properties` con `enableMinifyInReleaseBuilds` en `apps/restaurante/app.json` y `plugins/gradle-memoria` (4 GB; con 2 GB R8 se cae).
- **Sin reglas propias:** Merchant no lleva el SDK de Meta ni el plugin de rastreo en segundo plano, así que no levanta ninguna clase por su nombre. Si un día se le agrega un `Class.forName`, lleva su regla, como en Driver.
- **Recursos sin podar, a propósito** (`enableShrinkResourcesInReleaseBuilds: false`): la alarma del pedido nuevo, el dinero y el pánico se piden por nombre. Google mide el código, no los recursos. No encenderlo sin probar los cuatro sonidos.
- **Cómo comprobar:** `npx vitest run packages/compartido/src/merchantOptimizado.test.ts` (en rojo antes).
- **Antes de subir a la tienda, con el paquete firmado:** entrar; pedido nuevo con su alarma; aceptar y marcar listo; foto de un producto (cámara y galería); aviso de actualizar. Después, en Play Console, la ofuscación tiene que pasar de 25 %.
- **Probado en el emulador de Android el 24 dic 2026** (compilación de pruebas optimizada, firma oficial, sitio de pruebas): la app abre, entra con la cuenta demo y llega a la puerta de confirmar el celular, sin ninguna clase faltante en el registro; los sonidos van dentro del paquete. **No probado en pantalla:** el pedido nuevo con su alarma, porque la cuenta demo no tiene el celular confirmado. Va en la prueba con teléfono antes de la tienda.
- **Qué NO tocar:** no apagar R8 ni quitar `gradle-memoria`.
