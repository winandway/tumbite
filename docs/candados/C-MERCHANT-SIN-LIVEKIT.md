## C-MERCHANT-SIN-LIVEKIT · Merchant no enlaza ni sube la pieza de llamadas que no usa (22 dic 2026, auditor de tiendas, por orden de Gerencia) — todos los países · Merchant Android y iPhone, guiones de compilar y subir

- **Qué se rompió:** al preparar Merchant para la tienda, el auditor dio NO APTO. Merchant enlazaba LiveKit, la pieza de llamadas por la app, en Android y en iPhone, sin usarla. El AAB habría traído un servicio en primer plano de proyección de pantalla y permisos de audio, Bluetooth, primer plano y mantener despierto. Google pide solo los permisos necesarios y que cada servicio en primer plano esté declarado. Apple lo trata como función dormida (regla 2.5.19).
- **Causa real:** desde el 16 dic, el paquete compartido del celular (packages/movil) declara `livekit-client` y `@livekit/react-native` como dependencias peer, por la llamada de Divoox y Driver. Al estar instaladas en la raíz, el autolinking de Merchant las encontraba y las enlazaba, aunque ningún archivo de Merchant las importa.
- **Qué se hizo:**
  - `apps/restaurante/react-native.config.js` apaga `@livekit/react-native` y `@livekit/react-native-webrtc` en Android y en iPhone.
  - `faltasDelPaquete` (guardia-nube) marca `livekit` si el manifiesto de Merchant trae «livekit» o «mediaProjection».
  - Con esa marca, `compilar.mjs` aparta el archivo (`.CON-LIVEKIT`), y la subida a Google Play (`sin-franja.mjs`) se niega con un mensaje claro.
  - Divoox y Driver no cambian: siguen llevando sus llamadas.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `scripts/tiendas/merchantSinLivekit.test.mjs`. Sin la configuración y sin la marca, fallaron dos de sus cuatro pruebas.
  - A mano, dentro de apps/restaurante: `npx expo-modules-autolinking react-native-config --platform android --json` (y lo mismo con `ios`) no tiene que listar nada de LiveKit. Antes listaba los dos paquetes.
- **Qué NO tocar:**
  - No quitar LiveKit de packages/movil ni de Divoox y Driver. Ellos sí llaman.
  - Si Merchant algún día llama por la app, se quita esta exclusión en el mismo cambio que la pantalla de llamada, con sus permisos declarados y el APTO del auditor.
