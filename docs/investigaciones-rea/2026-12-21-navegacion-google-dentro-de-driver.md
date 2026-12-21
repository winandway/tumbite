# Ficha: navegación giro a giro de Google DENTRO de Divoox Driver

Fecha: 21 dic 2026. Puesto: investigador. App: Driver (Expo ~57.0.27, React Native 0.86.3, react-native-maps 1.27.2). Aplica a: todos los países.
Etiquetas: [DOC] documentación oficial, [OBS] observación pública, [INF] inferencia, [NV] no verificable. No se usó REA: no hay artefacto propio que analizar; es investigación de mercado y documentación. No se tocó código ni cuentas.

## 1. Referencia

Richard manejó con la app y el mapa «no dirige»: dibuja línea y punto, pero no hay letrero de próxima vuelta, voz ni vehículo mirando al frente. Hoy «Navegar» abre Google Maps afuera. Pide el mapa de Google dentro de la app.

## 2. Evidencia y límites

### 2.1 Google Navigation SDK

- [DOC] Es el SDK de Google Maps Platform que mete la navegación giro a giro de Google Maps en tu app: mapa, guía, voz, rerutas, UI personalizable. Soporta conducir, caminar, bici y dos ruedas.
- [DOC] Abierto a cualquier proyecto de Google Cloud con facturación: se activa el Navigation SDK en la llave. EXCEPCIÓN: «Mobility Services» (viajes con pasajeros y reparto) debe contactar a ventas de Google (README del paquete oficial). Divoox es transporte y reparto: [INF] entra en Mobility. [NV] No pude abrir la página de Mobility (404); no está confirmado si se puede activar sin contrato.
- [DOC] Una app con Navigation SDK NO puede incluir además el Maps SDK (página de resumen de Android). Esto choca de frente con react-native-maps en Android, que usa Maps SDK.
- Paquete oficial: `@googlemaps/react-native-navigation-sdk`, versión 0.19.2 (10 dic 2026). Es Beta hasta la 1.0: puede haber cambios que rompen (la 0.19.0 y la 0.18.0 los tuvieron).
- [DOC] Requisitos de la 0.19.x:
  - React Native 0.87 o superior, probado con 0.87.0; la nueva arquitectura (Fabric/TurboModules) es obligatoria. Para RN anterior hay que usar la 0.16.3 (vieja).
  - Android: minSdk 24; Navigation SDK de Android 8.1.0; Kotlin Gradle Plugin 2.3.21 (RN 0.87 trae 2.2.0, hay que sobrescribirlo); desugaring de librerías y Jetifier.
  - iOS: 17.0 o superior (SDK iOS 11.4.0).
  - Expo: sí, con config plugin (desde 0.19.1), solo con `expo prebuild`. Exige Expo SDK 58 o superior. No funciona en Expo Go. Para compilar usa desarrollo con prebuild; EAS Build se menciona solo como forma de hacer el build de desarrollo; compilación local con `expo run:android/ios`. El plugin falla si las carpetas `ios` y `android` están commiteadas en vez de generadas.
- [OBS] Expo SDK 58 salió el 15 oct 2026 con React Native 0.88; el SDK 59 ya está en beta (RN 0.89). Nosotros estamos en 57 / RN 0.86.3: NO cumplimos el mínimo. Hay que subir a Expo 58 antes.
- Convivencia con react-native-maps: [DOC] el README del paquete no nombra a react-native-maps pero advierte que otras librerías con dependencias de Google Maps pueden dar errores de versión y recomienda no usar varias; ofrece su propio `MapView` (mapa simple sin navegación). [DOC] Google dice que Nav SDK y Maps SDK no conviven. [INF] En Android, hay que reemplazar react-native-maps por el mapa del paquete en todo Driver, o no mezclar ambos en la misma app. En iPhone usamos Apple Maps: [INF] el conflicto es menor porque react-native-maps no trae GoogleMaps salvo con proveedor Google. No encontré issues abiertos que nombren react-native-maps (revisé la lista pública; la búsqueda fue limitada, [NV] el repositorio tiene cientos de entradas). Issue #491 (mapa que no carga en el ejemplo, Android/iOS) cerrado como inactivo en jun 2026 sin causa clara.

### 2.2 Precio

- [DOC] SKU «Navigation Request» (Enterprise). Se cobra por DESTINO pedido en una ruta (número de waypoints × precio), no por viaje ni por sesión. Empezar la guía, rerutear por tráfico o por desvío no cuesta extra. Se cobran las respuestas OK, NO_ROUTE_FOUND y ROUTE_CANCELED; no se cobran errores de red, ubicación o waypoint.
- [DOC] Tabla vigente (lista de precios de Google, leída hoy): primeros 1.000 eventos al mes gratis; luego por cada 1.000: 0–100.000 = 25 USD; 100.001–500.000 = 20; 500.001–1.000.000 = 15; 1.000.001–5.000.000 = 8; más de 5.000.000 = 2.
- [DOC] Google bajó el precio «a la mitad o más» el 1 may 2025 y dejó el tope gratis en 1.000 destinos al mes. Coherente con la tabla.
- Planes de suscripción: [DOC] la página de precios muestra Navigation Request solo dentro del plan Enterprise, sin precio propio; los planes Essentials/Pro/Enterprise traen 10.000/5.000/1.000 llamadas gratis por SKU, pero no está dicho que apliquen a este SKU. [NV] No pude confirmarlo.
- Supuesto de la cuenta: cada viaje = 2 destinos (recogida y destino) = 2 eventos. Si Divoox pide una sola ruta con dos waypoints, es lo mismo (se cobra por waypoint).

| Viajes al mes | Eventos | Cuenta                           | Costo aprox. |
| ------------- | ------- | -------------------------------- | ------------ |
| 1.000         | 2.000   | (2.000 − 1.000 gratis) × 0,025   | 25 USD       |
| 10.000        | 20.000  | 19.000 × 0,025                   | 475 USD      |
| 100.000       | 200.000 | 99.000 × 0,025 + 100.000 × 0,020 | 4.475 USD    |

- Sin confirmar: si el contrato de Mobility cambia estas cifras (la página de facturación dice que depende del acuerdo con Google), si el tope gratis se aplica por proyecto o por cuenta, y si la tabla de «0–100.000» ya descuenta los 1.000 gratis (la cuenta de arriba lo supone).
- Rerutas dentro del mismo viaje no cuestan; mover la recogida o cambiar el destino a mitad de viaje sí genera destino nuevo [INF].

### 2.3 Requisitos legales y de producto

- [DOC] Hay que mostrar la ventana de términos de Google antes de iniciar (`showTermsAndConditionsDialog()` antes de `init()`); si no se acepta, `init()` devuelve `TERMS_NOT_ACCEPTED`. Se configura título, nombre de empresa y colores.
- [DOC] Atribución y texto de licencias de Google obligatorios en la app. Restringir la llave a Navigation SDK + Maps SDK de Android e iOS.
- [DOC] Android necesita Google Play Services; iOS pide texto de uso de movimiento, y modos de fondo de ubicación y audio.
- [DOC] Facturación del Espacio Económico Europeo con términos propios (desde 8 jul 2025): no nos toca ahora.
- Uso con pasajeros y reparto: [DOC] no hay prohibición escrita en las páginas leídas; sí el paso por ventas de Mobility (arriba). [NV] No leí los términos completos de Google Maps Platform; los debe revisar el abogado de Richard antes de contratar.
- Cobertura (tabla del Navigation SDK de Android, hoy): tráfico y guía giro a giro con buena calidad en Venezuela, Estados Unidos, Colombia y Perú; límites de velocidad solo en Estados Unidos. [DOC] La tabla general de cobertura de Maps Platform dice lo mismo (tráfico y direcciones de conducción en los cuatro). [INF] «Buena calidad» no garantiza calles nuevas o mal mapeadas en El Vigía o Ica; se prueba en campo. La tabla de iPhone se cita pero no la leí aparte.

### 2.4 Cómo lo hacen los grandes (solo fuentes públicas)

- Uber: [DOC] antes mandaba a Google Maps o Waze con un botón «Navegar»; en 2017 lanzó navegación propia dentro de la app para evitar cambiar de app (seguridad) y el conductor aún puede elegir su app. [OBS] 2014: conductores preferían Waze.
- Lyft: [OBS] 2016 Waze como predeterminado con botón «Volver a Lyft»; 2017 «Lyft Navigation» hecha con Google Maps dentro de la app; 2023 mapa propio de Lyft (Lyft dice que el 98 % que lo prueba se queda). [NV] Estado actual de los menús no confirmado.
- DoorDash Dasher: [DOC] ayuda oficial «In-app Navigation»: navegación propia (apoyada en Google Maps, según su ayuda) por defecto y, en Ajustes, elegir Google Maps, Waze o Apple Maps. [OBS] DoorDash también aparece como caso de Mapbox: no está claro qué motor usa hoy [NV].
- DiDi: [NV] sin fuente pública sobre su navegación de conductor; solo un comentario suelto en una tienda.
- inDrive: [NV] no hay página de ayuda sobre navegación; es cliente de Google Maps Platform (caso de Google), sin detalle de navegación.
- Yummy Rides (Venezuela): [DOC] caso de Woolpert: usa la gestión de flota de Google y ahora da al conductor la ruta optimizada dentro de la app (antes la línea se pintaba a mano). [NV] No dice si hay voz giro a giro propia ni si abre Waze/Google.
- Casos de Google (cifras que ellos mismos publican, no auditadas): Red Taxi (India) dejó la app externa y metió la ruta de la tarifa dentro; FREE NOW (Europa) navega sin salir de su app y reporta -4 % de duración media del viaje; Spoke (reparto) dice que ahorra una hora al día por conductor.
- Patrón: [INF] los grandes hacen navegación dentro de la app y dejan elegir Google, Waze o Apple como alternativa.

### 2.5 Alternativas

- Mapbox Navigation SDK [DOC, página de precios]: 100 usuarios activos mensuales gratis, luego 0,30 USD por usuario activo (hasta 20.000); o por viaje: primeros 1.000 gratis, 0,08 USD (1.001–50.000), 0,064 (50.001–100.000), 0,048 (100.001–200.000). Cuenta como viaje la guía activa y también la conducción libre. Dice que una app para uso en vehículo requiere licencia comercial: preguntar a ventas. Ejemplo: 10.000 viajes (20.000 si cada tramo cuenta) ≈ 720 a 1.520 USD; por usuario activo con 1.000 conductores ≈ 270 USD [INF]. [NV] No verifiqué soporte React Native/Expo 58 ni cobertura en Venezuela.
- HERE: [NV] no investigué precio ni paquete; queda como alternativa por revisar solo si Google no abre Mobility.
- Gratis, propio: [INF] ya tenemos la línea por calles y la lógica de la próxima vuelta (`navegacionLogica.ts`: recortar la ruta, rumbo, próxima vuelta). Faltan: seguir al conductor cada segundo con rumbo y cámara inclinada, letrero con maniobra y distancia, voz (expo-speech), rerutas al desviarse. Sin tráfico en vivo en la guía ni ajuste de calle como Google. Costo: 0 USD de licencia, usa nuestras rutas.

## 3. Comparación con lo nuestro

| Tema     | Hoy en Driver                                          | Con Nav SDK                                                    |
| -------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| Mapa     | react-native-maps (Google en Android, Apple en iPhone) | Mapa del paquete; no convive con Maps SDK                      |
| Guía     | Línea y punto, «Navegar» abre Google Maps afuera       | Letrero, voz, rerutas, tráfico, vehículo al frente             |
| Versión  | Expo 57, RN 0.86.3                                     | Exige Expo 58+, RN 0.87+, nueva arquitectura                   |
| Costo    | Rutas propias, sin licencia                            | ~25 / 475 / 4.475 USD al mes a 1.000 / 10.000 / 100.000 viajes |
| Contrato | Ninguno                                                | Probable contrato Mobility con ventas de Google                |

## 4. Decisión propuesta

1. AHORA (3–5 días, Android e iPhone juntos, 0 USD): mejorar lo nuestro: seguimiento por segundo con rumbo, cámara inclinada con el vehículo mirando al frente, letrero de próxima vuelta con distancia (con los pasos que ya pide el servidor si traen texto de maniobra [NV: verificar el campo]), voz y rerutas. El botón «Navegar» a Google Maps/Waze se queda como alternativa (ajuste de elección, como DoorDash).
2. EN PARALELO (sin gasto): subir Driver a Expo 58 (es la puerta de todo lo demás) y pedir a ventas de Google el estado de Mobility y el precio real; es decisión de dinero y contrato de Richard.
3. SOLO SI Google confirma y el precio cuadra: Navigation SDK en un build de prueba de Android primero.

## 5. Pruebas de aceptación

- En el emulador (por el dueño del emulador): conductor simulado recorre una ruta y el mapa gira con el rumbo; el letrero cambia de maniobra y distancia; al desviarse, se recalcula en menos de 5 s.
- Voz se escucha y se puede silenciar; no corta la música del conductor de forma brusca.
- Con la app en segundo plano, el seguimiento sigue (permisos de fondo ya declarados).
- «Navegar» externo sigue funcionando con Google Maps, Waze y Apple Maps.
- Si se prueba Nav SDK: ventana de términos aparece una vez; costo en la consola de Google coincide con 2 destinos por viaje (medir 20 viajes de prueba).
- Prueba en rojo para la lógica de próxima vuelta y rerutas en `navegacionLogica.test`.

## 6. Permisos y declaraciones nuevas

- Mejora propia: ninguna nueva. Ya están ubicación en primer plano y fondo y servicio en primer plano de ubicación (`app.json`).
- Nav SDK: [INF] Play Console: actualizar Seguridad de los datos (la ubicación va también a Google); Apple: texto de movimiento y modos de fondo de ubicación y audio; nota de privacidad con Google; atribución en la app. Todo pasa por el auditor de tiendas antes de enviar.

## Recomendación en una línea

Hacer primero la navegación propia (3–5 días, 0 USD al mes) y subir a Expo 58; el Navigation SDK de Google solo si ventas confirma Mobility, pues cuesta unos 475 USD al mes con 10.000 viajes y obliga a sustituir react-native-maps (unos 10–15 días en total entre Android e iPhone, con la subida de Expo).

## Fuentes

- Navigation SDK Android, resumen: https://developers.google.com/maps/documentation/navigation/android-sdk/overview
- Uso y facturación: https://developers.google.com/maps/documentation/navigation/android-sdk/usage-and-billing
- Lista de precios (Navigation Request): https://developers.google.com/maps/billing-and-pricing/pricing
- Planes de suscripción: https://mapsplatform.google.com/pricing/
- Anuncio de rebaja del 1 may 2025: https://mapsplatform.google.com/resources/blog/making-navigation-sdks-more-accessible-with-new-pricing/
- Cobertura del Navigation SDK (Android): https://developers.google.com/maps/documentation/navigation/android-sdk/coverage-nav-sdk
- Cobertura general: https://developers.google.com/maps/coverage
- Paquete React Native: https://github.com/googlemaps/react-native-navigation-sdk
- Guía Expo del paquete: https://raw.githubusercontent.com/googlemaps/react-native-navigation-sdk/main/EXPO.md
- Versiones: https://api.github.com/repos/googlemaps/react-native-navigation-sdk/releases
- Issue 491: https://github.com/googlemaps/react-native-navigation-sdk/issues/491
- Expo SDK 58: https://expo.dev/changelog/sdk-58
- Expo SDK 59 beta: https://expo.dev/changelog/sdk-59-beta
- Uber, nueva navegación (2017): https://www.uber.com/newsroom/a-new-navigation-experience-for-drivers/
- Lyft, Google Maps en la app (2017): https://techcrunch.com/?p=1554343
- Lyft, mapa propio (2023): https://www.lyft.com/rev/posts/lyfts-secret-plan-to-take-control-of-its-maps-and-its-future
- DoorDash, navegación en la app: https://help.doordash.com/en-us/dashers/article/in-app-navigation
- DoorDash, blog de navegación: https://dasher.doordash.com/en-ca/blog/best-navigation-app-delivery-drivers
- inDrive y Google Maps Platform: https://cloud.google.com/customers/indriver
- Yummy Rides (Woolpert): https://innovations.woolpert.com/?p=8670
- Red Taxi: https://mapsplatform.google.com/resources/blog/red-taxi-scaling-regional-ride-hailing-with-google-maps-platform/
- FREE NOW: https://cloud.google.com/customers/free-now
- Spoke: https://cloud.google.com/customers/spoke
- Mapbox, precios: https://www.mapbox.com/pricing
