# Ficha: mapa de manejo (giro a giro) como Google Maps, Uber Driver y Dasher

Fecha: 2026-12-22 · Puesto: investigador · Rama: fase-mapa-como-google-22dic
Aplica a: todos los países · apps: Driver (Android con react-native-maps 1.27 / Google Maps SDK; iPhone con mapa de Apple). Sin Navigation SDK.

## 0. Límites de esta investigación

- **REA no se pudo usar con evidencia propia.** No había un navegador con puerto CDP local (127.0.0.1:9222 sin respuesta) y las herramientas de captura web de REA exigen uno. No hay paquete `evidencia-rea-mapa-manejo-2026-12-22.json`. Ningún hallazgo lleva etiqueta [REA]. Se puede repetir abriendo Chrome con depuración remota y capturando las páginas de ayuda.
- Solo documentación pública leída como visitante. No se descompiló ni se usó ninguna cuenta de terceros.
- Uber y DoorDash NO publican valores numéricos de cámara. Esos números quedan como [INF] o [NV]. Lo que sí hay es documentación de Google (y el código de react-native-maps).
- Páginas de ayuda de Uber consultadas devolvieron 404 en esta pasada: no se cita nada de Uber como [DOC].

## 1. Cámara que sigue al vehículo

- Google Navigation SDK: `followMyLocation(CameraPerspective.TILTED)` muestra el coche "mirando hacia arriba de la pantalla" con vista inclinada. Existen también `TOP_DOWN_HEADING_UP` y `TOP_DOWN_NORTH_UP`. No publica el ángulo ni el zoom. [DOC] https://developers.google.com/maps/documentation/navigation/android-sdk/camera
- Maps SDK Android: la inclinación (tilt) se mide desde el nadir, 0 = mirando recto hacia abajo; mayores valores inclinan hacia el horizonte. El rumbo (bearing) se mide desde el norte verdadero. [DOC] https://developers.google.com/maps/documentation/android-sdk/views
- Padding: los movimientos programáticos respetan el padding; 100 px de padding izquierdo desplazan el centro 50 px. Con `padding` superior grande el centro baja: así se coloca la flecha abajo. [DOC] misma página.
- Flecha del conductor: en la navegación de Google la flecha queda en el tercio inferior (más o menos 1/3 desde abajo), con el camino por delante. [OBS] uso público de Google Maps. Valor para nosotros: ~35 % desde el borde inferior (centro de la flecha a ~65 % de la altura). [INF]
- Inclinación típica de navegación 3D: 45 a 60 grados. El ejemplo oficial de modo fijo usa `tilt(30)` y `zoom(17)`, y lo declara solo ejemplo. [DOC] camera (arriba). El valor 55 grados es [INF] por observación de Google Maps.
- Duración de la animación entre lecturas: no publicada. Las lecturas GPS llegan cada ~1 s; la animación debe durar un poco menos de eso para no acumular. 900 a 1000 ms con interpolación lineal. [INF]
- Uber Driver y Dasher: ambos abren navegación en pantalla con Google Maps o Waze o su propia vista; DoorDash dice que su navegación integrada trae "Recenter", modo noche, mapa y giro a giro, y deja escoger Google Maps o Waze. [DOC] https://help.doordash.com/dashers/s/article/Dasher-Navigation No dan cifras. [NV]

## 2. Zoom automático

- El Navigation SDK ajusta zoom solo (se acerca al giro, se aleja en recta/velocidad); no hay valores públicos. [NV]
- Inferencia razonable (Google Maps, observación pública): recta lenta (<30 km/h) zoom ~17,5 a 18; ciudad rápida ~16,5; carretera (>80 km/h) ~15,5 a 16; giro a <150 m o llegada a <100 m ~18 a 18,5. [INF]
- Cambio de zoom suave: se interpola junto con la cámara, nunca en saltos. Subir zoom rápido (acercar al giro), bajar lento (~2 s) para no marear. [INF]
- Maps SDK Android: el zoom permitido depende del objetivo, tipo de mapa y pantalla; se consulta con `getMinimumZoomLevel()`. [DOC] https://developers.google.com/maps/documentation/android-sdk/views

## 3. Botón "Volver a centrar" / "Re-center"

- Navigation SDK: el botón aparece cuando la cámara deja de seguir (modo fijo o vista general de la ruta); al tocarlo vuelve al modo de seguimiento. [DOC] https://developers.google.com/maps/documentation/navigation/android-sdk/camera
- Mientras se ve el botón, el velocímetro y el icono de límite de velocidad se ocultan temporalmente. `setRecenterButtonEnabled`. [DOC] https://developers.google.com/maps/documentation/navigation/android-sdk/reference/com/google/android/libraries/navigation/NavigationView
- Dasher: la navegación trae "Recenter". Sin detalle de cuándo aparece. [DOC] Dasher-Navigation (arriba).
- Que aparezca apenas el conductor toca o arrastra el mapa, abajo a la izquierda/derecha sobre el panel, es lo observable en Google Maps. [OBS]
- Que se recentre solo tras unos segundos: Google Maps lo hace en navegación (~10 s sin tocar). [INF] No hay cifra publicada. [NV]

## 4. Calles

- Maps SDK: jerarquía `road.highway`, `road.arterial`, `road.local`; cada una con `geometry.fill` y `geometry.stroke`; `weight` en píxeles; `visibility: simplified` convierte las vías en líneas finas sin contorno. [DOC] https://developers.google.com/maps/documentation/android-sdk/style-reference
- Conclusión: para que las avenidas no queden como rayas finas, NO usar `simplified` ni quitar `geometry.stroke`; dar color de relleno distinto por nivel (autopista más cálida/oscura, avenida blanca, calle gris claro) y contorno más oscuro. El `weight` no es el ancho final: el ancho lo da el zoom del mapa; sirve para engrosar un poco. [INF]
- Edificios 3D: `setBuildingsEnabled(true)` (activo por defecto) y se ven en zoom alto con inclinación. La página específica devolvió 404; el zoom mínimo exacto no está confirmado. [NV] Observación pública: aparecen desde ~zoom 16 a 17. [OBS/INF]
- Límite de tilt de Maps SDK Android: la página de vistas no da máximo ni lo liga al zoom. [DOC] views (arriba). Comportamiento conocido: el tilt máximo baja cuando el zoom es bajo (alrededor de 30 grados en zoom cerca de 10 y hasta unos 67 en zoom 16 o más). [INF] No verificado en esta pasada. [NV] Con nuestros zooms (>=15) no limita 55 grados.

## 5. Ruta

- Valor de referencia de Google Maps (observación visual): línea azul ancha con contorno azul oscuro; el tramo ya recorrido se apaga en gris o desaparece. [OBS]
- Lo recorrido: recortar la polilínea al punto más cercano del conductor (proyectar sobre el segmento); no dibujar lo que ya pasó, o dibujarlo gris translúcido. [INF]
- Orden de capas: contorno (casing) primero, relleno encima, ambos por encima de las calles. Con `react-native-maps` el orden se controla con `zIndex` en Android y por orden de aparición en iOS. [INF]
- Ancho: no hay cifra pública del Navigation SDK. Se usa 7 dp de relleno sobre 11 dp de contorno (visible al zoom 17, no tapa las calles vecinas). [INF]

## 6. Modo noche automático

- Navigation SDK: `setForceNightMode(int)` con las constantes de `ForceNightMode`; el modo noche es global y avisa a los oyentes registrados. Los valores AUTO / FORCE_NIGHT / FORCE_DAY existen; la página de la vista no define cada uno. [DOC] NavigationView (arriba). AUTO = decide la propia librería por hora/ubicación. [INF]
- Dasher: la navegación incluye modo noche. [DOC] Dasher-Navigation. Uber Driver: no se confirmó en documentación pública. [NV]
- Para nosotros: calcular salida y puesta del sol con la latitud/longitud del conductor y la fecha (fórmula NOAA), cambiar el estilo JSON oscuro de Google a noche con 15 a 20 minutos de margen y sin parpadeo (histéresis). En iPhone, `userInterfaceStyle` del mapa. [INF]

## 7. Dato técnico: strokeWidth en react-native-maps Android

**La premisa del encargo era incorrecta: en la versión actual `strokeWidth` se da en PUNTOS (dp) y el código multiplica por la densidad.**

- `MapPolylineManager.java`: `setStrokeWidth(MapPolyline view, float widthInPoints)` hace `float widthInScreenPx = metrics.density * widthInPoints; // done for parity with iOS` y luego `view.setWidth(widthInScreenPx)`. [DOC] https://github.com/react-native-maps/react-native-maps/blob/master/android/src/main/java/com/rnmaps/maps/MapPolylineManager.java
- `MapPolyline.java`: `setWidth(float)` guarda el valor tal cual y se lo pasa a `polyline.setWidth` (el SDK de Google sí trabaja en píxeles); no convierte nada. La conversión vive en el manager. [DOC] https://github.com/react-native-maps/react-native-maps/blob/master/android/src/main/java/com/rnmaps/maps/MapPolyline.java
- Efecto: 8 de `strokeWidth` = 8 dp en Android y 8 pt en iPhone, igual en los dos. Lo leído es la rama principal (master); hay que comprobar el archivo de la versión 1.27 instalada en `node_modules` antes de construir. [NV] hasta comprobar.
- Prueba de aceptación: en un teléfono de densidad 2,6 y otro de 1,5 la ruta debe medir lo mismo en dp.

## 8. Comparación con lo nuestro

No se leyó el código del mapa de Driver en esta pasada (el puesto solo escribe fichas). El desarrollador debe comparar: inclinación actual, uso de `padding`, `animateCamera` por lectura, estilo de mapa y ruta recortada. Tarea `[para: desarrollador]` abajo.

## 9. Estándar → valor que usaremos

| Estándar                      | Valor que usaremos                                                                        | Etiqueta    |
| ----------------------------- | ----------------------------------------------------------------------------------------- | ----------- |
| Inclinación (tilt)            | 55 grados en seguimiento; 0 en vista general                                              | [INF]       |
| Rumbo                         | Gira con el vehículo (heading up)                                                         | [DOC]       |
| Zoom recta lenta (<30 km/h)   | 17,5                                                                                      | [INF]       |
| Zoom rápido (>60 km/h)        | 16 (carretera >80: 15,5)                                                                  | [INF]       |
| Zoom antes del giro o llegada | 18 a menos de 150 m; 18,5 a menos de 60 m                                                 | [INF]       |
| Animación entre lecturas      | 900 ms lineal; zoom bajando en ~2 s                                                       | [INF]       |
| Posición de la flecha         | ~35 % desde el borde inferior (padding superior ~35 % de la altura)                       | [INF]       |
| Volver a centrar              | Aparece al tocar o mover el mapa; botón abajo; vuelve solo a los 10 s; el tap lo recentra | [DOC]/[INF] |
| Calles                        | Sin `simplified`, relleno y contorno por nivel; edificios 3D activos                      | [DOC]/[INF] |
| Ruta                          | 7 dp de relleno + 11 dp de contorno oscuro encima de las calles; lo recorrido recortado   | [INF]       |
| `strokeWidth`                 | En dp (puntos); no multiplicar a mano                                                     | [DOC]       |
| Noche automática              | Por sol local (lat/lon + fecha), margen 15 min, estilo oscuro                             | [INF]       |

## 10. Pruebas de aceptación

1. Con el conductor moviéndose, la flecha queda en el tercio inferior y el mapa gira con el rumbo sin saltos.
2. El zoom sube antes de un giro y baja en carretera; nunca cambia de golpe.
3. Tocar el mapa muestra "Volver a centrar"; sin tocar, vuelve solo a los 10 s.
4. Ruta del mismo ancho en dp en dos densidades de pantalla; lo ya recorrido desaparece.
5. De día y de noche, el estilo cambia solo por hora local del lugar.
6. Cada cambio de mapa se prueba manejando en Novi con video antes de lanzar (regla de Richard del 21 dic).

## 11. Comparación con Driver y decisión (desarrollador, 22 dic 2026)

Evidencia propia:

- [REA] Paquete de la tienda de Driver 0.1.160 (base.apk, sha256 7c4ce426ce5969810e4a340431dfa95ac4648e5d63022876091d83319180f45b, sacado del emulador; evidencia en `evidencia-rea-red-colgada-2026-12-22.json`): el código del mapa nuevo SÍ va dentro (testID `viaje-mapa-puntero`, `viaje-mapa-punto-`, registro `divoox-mapa`). Lo que Richard vio es esa versión.
- [DOC] `strokeWidth` confirmado en la 1.27.2 instalada (`fabric/PolylineManager.java`): `metrics.density * value`. Va en puntos; la línea de 10 puntos con borde de 16 ya es gruesa. No se toca.
- [OBS] Cuadros de los videos de Richard (21 dic, 22:16 a 22:23 en Novi): el mapa gira con el carro y la flecha va abajo, pero va PLANO (las calles del fondo tienen el mismo ancho que las de cerca) y LEJOS (un barrio entero en la pantalla; zoom de unos 15,5 a 16), y CLARO de noche. Por eso cada avenida se ve como una raya fina y la línea negra la tapa.
- [DOC] La 0.1.160 pedía inclinación 55 y zoom 17 en cada lectura, pero la corrección solo miraba el giro de la cámara (`camaraDesviada`): si el mapa de Google dejaba la cámara plana o en otro zoom, nada la volvía a poner.
- [DOC] El tema del mapa estaba fijo en claro (C-MAPA-SIEMPRE-CLARO): la hora no lo oscurecía.

| Estándar                  | Driver 0.1.160                                   | Ahora (rama fase-mapa-como-google-22dic)                                                                                                  |
| ------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Inclinación 55° al seguir | pedida, sin comprobar                            | pedida y comprobada: si queda a menos de 40°, se vuelve a poner (`camaraFueraDeLugar`)                                                    |
| Zoom automático           | fijo 17; 17,6 a menos de 250 m                   | 17,5 despacio; 17 a 35 km/h; 16 a 60; 15,5 a 85; 18 a 150 m del giro o del punto; 18,5 a 60 m (`zoomDeManejo`)                            |
| Cambio de zoom suave      | no aplica                                        | medio escalón mínimo, tres cuartos como mucho por lectura (`suavizarZoom`)                                                                |
| Animación                 | 1 s por lectura                                  | igual (ya era continua)                                                                                                                   |
| Flecha abajo del centro   | 70 % de la altura libre                          | igual                                                                                                                                     |
| Volver a centrar          | botón y vuelta sola a los 6 s                    | igual (Richard lo pidió así el 21 dic)                                                                                                    |
| Vías con su ancho         | día: mapa de Google; noche: todas grises iguales | noche de manejo: calle, avenida y autopista con su tono y borde oscuro (`VIAS_DE_NOCHE_AL_MANEJAR`); de cerca y en 3D se ve el ancho real |
| Ruta gruesa con borde     | 10 + borde 16                                    | igual                                                                                                                                     |
| Noche automática          | no                                               | sí, en los mapas de manejo, por el sol del lugar y revisada cada minuto (`temaMapaManejo`); los demás mapas siguen claros                 |

Candado: C-MAPA-COMO-GOOGLE (`apps/repartidor/src/viajes/mapaComoGoogle.test.ts`). La prueba de verdad es la carrera en Novi con video (regla del 21 dic).

## Pendiente `[para: desarrollador]`

Comparar el mapa actual de Driver con la tabla, confirmar `strokeWidth` en la versión 1.27 instalada y aplicar los valores; ajustar tilt, zoom y tiempo de recentrado con la prueba en vivo.
