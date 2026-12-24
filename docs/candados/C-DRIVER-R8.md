## C-DRIVER-R8 · Driver se compila optimizado para cumplir con Google Play (24 dic 2026, Richard) — todos los países · Driver Android

- **Qué se veía:** Play Console marca Driver 0.1.188 con «La optimización del código DEX está por debajo de nuestro umbral», ofuscación 1 %, con fecha febrero de 2027. Google pide 25 % en optimización, ofuscación y reducción.
- **Causa real:** el optimizador de Android (R8) solo estaba encendido en la app del cliente (C-NO-RESPONDE-ANR). La misma receta da 88 % de ofuscación en Divoox 0.1.106 (Play Console, explorador de paquetes, 24 dic 2026).
- **Qué se hizo:** `expo-build-properties` con `enableMinifyInReleaseBuilds` en `apps/repartidor/app.json` y `plugins/gradle-memoria` (4 GB; con 2 GB R8 se cae).
- **Qué se protege y por qué:**
  - `com.facebook.**`: sin la regla, la app sale sin el SDK de Meta y `guardia-nube.mjs` la aparta.
  - `TaskService` y `LocationTaskService`: `plugins/rastreo-fondo-android.js` las levanta por su nombre (`Class.forName`). Si R8 las renombra o les quita el constructor, el rastreo en segundo plano no revive y no sale ningún error a la vista.
  - `RNHeadlessAppLoader`: Expo lo levanta por el nombre escrito en el manifiesto (`org.unimodules.core.AppLoader#react-native-headless`) para arrancar la app sin pantalla cuando llega una ubicación y el sistema la había cerrado. Sin la regla, R8 lo quita: en el registro sale «Cannot initialize app loader» y a la vista no pasa nada. Hallado en el emulador el 24 dic 2026 con la primera compilación optimizada.
  - Las tareas de `expo-task-manager` y de `expo-location` ya traen sus propias reglas dentro del paquete: no hace falta repetirlas.
- **Recursos sin podar, a propósito** (`enableShrinkResourcesInReleaseBuilds: false`): los sonidos de oferta, dinero y pánico se piden por nombre desde JavaScript. Google mide el código, no los recursos. No encenderlo sin probar los cuatro sonidos.
- **Cómo comprobar:** `npx vitest run packages/compartido/src/driverOptimizado.test.ts` (en rojo antes).
- **Antes de subir a la tienda, en un teléfono Android con el paquete firmado:** entrar; conectarse; mapa y zoom; ubicación con la pantalla apagada 20 minutos y tras reiniciar el teléfono; oferta sobre el bloqueo con su sonido; cámara (código, evidencia y cara); llamada dentro de la app; billetera y recarga; aviso de actualizar. Después, en Play Console, la ofuscación tiene que pasar de 25 %.
- **Qué NO tocar:** no apagar R8 ni quitar esas reglas; un `Class.forName` nuevo en el plugin lleva su regla (la prueba lo exige).
