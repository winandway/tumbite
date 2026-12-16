## C-COMPILA-CON-LO-ULTIMO — las apps se compilan con la imagen más nueva (18 nov 2026, todos los países)

- **Qué pasó:** Apple mandó el aviso ITMS-90725 para el cliente 49 y el Driver 41: estaban compilados con el SDK de iOS 26.5. Los perfiles de `eas.json` no fijaban imagen, y Expo elegía sola la de este SDK de Expo (Xcode 26.6).
- **Regla de Richard:** todo se compila con lo último.
- **Qué se hizo:** en `apps/cliente/eas.json`, `apps/repartidor/eas.json` y `apps/restaurante/eas.json`, CADA perfil fija `ios.image: macos-tahoe-26.6-xcode-27.2` (la más nueva de Expo al 18 nov, Xcode 27.2, SDK de iOS 27) y `android.image: ubuntu-26.04-jdk-17-ndk-r27b-sdk-57` (la que Expo marca `latest`; la `sdk-58` es para el SDK 58 de Expo y no se usa hasta subir de SDK).
- **De qué depende:** Xcode 27 exige el ciclo de escenas de UIKit; lo pone `plugins/escenas-ios`, que las tres apps cargan. Sin él, la app se cierra al abrir en iOS 27.
- **Cómo se comprueba:** `packages/compartido/src/candadoCompilaConLoUltimo.test.ts` (visto en rojo sin las imágenes). En el registro de cada compilación de Expo, sección «Spin up build environment», debe decir Xcode 27.
- **Qué no tocar:** no quitar `image` de ningún perfil ni volver a `auto`. Cuando Expo publique una imagen más nueva, o al subir de SDK de Expo, se actualizan las dos líneas en los tres archivos (lista oficial: la página de infraestructura de compilación de Expo).
