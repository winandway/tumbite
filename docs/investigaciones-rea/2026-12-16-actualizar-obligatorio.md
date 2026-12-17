# Ficha: actualización obligatoria de Divoox Driver (16 dic 2026)

Orden de Richard, por Gerencia: «Amazon, Instacart, DoorDash no te dejan trabajar hasta que actualices… cuando la abro y hay una nueva actualización me obliga a actualizarla… investiga con REA cómo lo hacemos».

Aplica a todos los países. Toca el servidor, Driver en Android y el paquete compartido de las apps.

Candado: **C-ACTUALIZAR-OBLIGATORIO**.

## Método y límites

- Solo se usaron fuentes públicas: centros de ayuda oficiales, documentación de Android y de Google Play, y repositorios y registros de npm. Foros solo como apoyo.
- No se descompiló ni se instaló ninguna app de terceros.
- Las cuatro empresas no publican cómo funciona su bloqueo. Lo que no tiene fuente queda como [NV], y el diseño fino es decisión nuestra, escrita aquí.

Etiquetas:

- [DOC]: documentación publicada.
- [OBS]: observación pública de terceros.
- [INF]: inferencia nuestra.
- [NV]: no verificable.

## Lo que hacen las grandes

|                                       | Amazon Flex        | DoorDash Dasher                                                        | Instacart Shopper | Uber Driver                                                               |
| ------------------------------------- | ------------------ | ---------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------- |
| ¿Bloquea al abrir o al conectarse?    | [NV]               | [NV]                                                                   | [NV]              | [NV]. Un caso de foro: «update app before signing in» [OBS]               |
| ¿Deja terminar lo que lleva en curso? | [NV]               | [NV]                                                                   | [NV]              | [NV]                                                                      |
| ¿Dónde se actualiza?                  | En la tienda [DOC] | En la tienda, y si hace falta reinstalar [DOC]                         | [NV]              | En la tienda, con actualización automática [DOC]. Exige Android 8.0 [DOC] |
| ¿Hay plazo de gracia?                 | [NV]               | Lanzamiento por etapas con «ten la última versión» (agosto 2025) [DOC] | [NV]              | [NV]                                                                      |

Fuentes:

- Amazon Flex: https://flex.amazon.com/faq
- DoorDash Dasher: https://help.doordash.com/en-us/dashers/article/troubleshooting-the-dasher-app y https://dasher.doordash.com/en-us/blog/new-doordash-dasher-app
- Instacart Shopper: https://company.instacart.com/shopper-community/streamlining-and-updating-the-shopper-app
- Uber Driver: https://help.uber.com/h/6d3907f0-907f-4709-904a-6aff344df550 y el foro https://forums.windowscentral.com/threads/uber-app-not-working.447125

## Google Play: actualizar dentro de la app [DOC]

Fuentes: https://developer.android.com/guide/playcore/in-app-updates, https://developer.android.com/guide/playcore/in-app-updates/kotlin-java y https://developer.android.com/guide/playcore/in-app-updates/test

- **El flujo «inmediato»** muestra una pantalla completa de Google Play. Play descarga, instala y reinicia la app.
  - Si la persona sale, la actualización sigue en segundo plano.
  - Al volver hay que reanudarla. Google llama a ese estado `DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS`.
  - La biblioteca nativa es `com.google.android.play:app-update:2.1.0`, desde Android 5.0.
- **Requisitos:**
  - La app tiene que venir de Google Play, con la misma firma.
  - La cuenta del teléfono tiene que haberla bajado de Play.
  - La versión nueva tiene que tener un número de versión mayor.
- **Instalador directo:** con un instalador bajado fuera de Play no se ofrece nada [INF]. Ahí queda el botón de abrir la tienda.
- **Prioridad:** se fija entre 0 y 5 con la API de publicación de Play, solo al publicar (`inAppUpdatePriority`). No la usamos: quien decide es la mínima de Configuración. Así funciona igual en iPhone y con el instalador directo.
- **Cómo se prueba:** con «Compartir apps internamente» de Play y una compilación de release firmada. Una compilación de depuración no sirve [OBS].

### Librerías evaluadas

| Librería                                   | Por qué no la usamos                                         |
| ------------------------------------------ | ------------------------------------------------------------ |
| sp-react-native-in-app-updates 2.0.0 (MIT) | Obliga a cambiar `react-native-device-info` y a tocar Babel. |
| expo-in-app-updates 0.14 (MIT)             | Pide Expo SDK 58 o más nuevo; Driver va en SDK 57.           |
| react-native-version-check                 | Solo compara versiones: no actualiza.                        |

**Decisión:** un módulo nativo propio y pequeño, `packages/actualizar-play`, con la misma forma que `meta-eventos`. Usa solo `app-update:2.1.0`. Compiló bien con Gradle el 16 dic.

## Comparación con lo nuestro (C-AVISO-ACTUALIZAR, 6 dic)

| Brecha                                                | Antes                                                                                                | Ahora                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La pantalla obligatoria cortaba el viaje en curso     | La pantalla que no se cierra salía siempre, también a mitad de un viaje.                             | Con un viaje, un pedido o una ruta en curso, o mientras la app no lo sabe, sale una tarjeta arriba: «Actualiza Divoox Driver al terminar». La pantalla que no se cierra llega cuando termina. Driver pregunta cada 30 segundos a `GET /datos/conductor/trabajo-en-curso`. |
| El servidor no frenaba con la mínima de Configuración | Solo frenaba con la variable `APP_VERSION_MINIMA`, que corta TODA la API, también el viaje en curso. | Con la mínima de Configuración, «conectarse» responde 426 con «Actualízala desde Google Play» (en los dos idiomas). Desconectarse sigue funcionando.                                                                                                                      |
| Seguía recibiendo ofertas                             | El despacho no miraba la versión.                                                                    | El despacho de viajes, de pedidos y del conductor de confianza salta a quien tiene en todos sus teléfonos activos una Driver más vieja que la mínima. Si no se conoce su versión, no se le frena.                                                                         |
| No se actualizaba dentro de la app                    | «Actualizar» abría la ficha de Play.                                                                 | En Android, al bloquear se abre el flujo inmediato de Play, y otra vez al volver a la app. Si Play no lo ofrece, «Actualizar» abre la tienda como antes. En iPhone, sin cambios: Driver no está en el App Store.                                                          |

Lo que no cambia:

- Sin mínima puesta, todo sigue igual.
- Las rutas del viaje en curso (pasos, ubicación, cobro) no se tocan.
- La zona de desconexiones bajo candado (C-SENAL-NO-DESCONECTA) no se tocó.

## Pruebas (primero en rojo)

- `apps/servidor/src/actualizarObligatorio.test.ts`:
  - Con una versión vieja, «conectarse» responde 426 y el mensaje sale en los dos idiomas. Desconectarse da 200. Con la versión al día, 200.
  - Sin mínima, la versión vieja se conecta.
  - El despacho le pasa el viaje a quien está al día.
  - Con un viaje en curso, `trabajo-en-curso` responde que sí y los pasos del viaje siguen funcionando.
  - Con la pieza rota, tres de las cuatro pruebas quedan en rojo.
- `packages/compartido/src/avisoVersion.test.ts`, función `modoObligatorio`:
  - Con trabajo en curso, o sin saberlo todavía: tarjeta de «al terminar». Sin trabajo: bloqueo.
  - Los textos existen en español y en inglés.

## Cómo se enciende

1. Sale en la próxima compilación de Driver, con el APTO del auditor de tiendas y respetando C-PLAY-NO-CANCELAR.
2. Cuando Play apruebe esa versión, Gerencia pone en Configuración → Versiones de las apps la última versión y la «Mínima que sigue sirviendo» de Driver.
3. Ese mismo día se manda el aviso a conductores `novedad-2026-12-16-actualizar-dentro`, que va como borrador.
