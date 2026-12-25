# Ficha · La ubicación que no se pierde (24 dic 2026)

Pedido de Richard: qué hace que los grandes mantengan fija la ubicación del conductor, quién la mantiene, si hace falta otra empresa, qué código es nuestro y qué nos falta. **Todos los países · Driver Android.** Esta ficha **suma** a `2026-12-15-desconexiones-conductor.md`; no repite lo ya medido allí.

Etiquetas: [REA] con huella · [OBS] observación directa (código, instalador, página pública) · [DOC] documentación publicada · [INF] inferencia · [NV] no verificado.

Dato de partida (encargo, 24 dic, Venezuela) [OBS, no reverificado aquí]: 19 de 64 conductores conectados con ubicación de más de 3 minutos; Infinix, Tecno, Xiaomi, Honor; un Infinix X6528 con la 0.1.192 llevaba 15 minutos.

## 0. Lo urgente: el «despertar» del servidor apaga el rastreo

**Nuestro propio aviso silencioso (C-DESPERTAR-SIN-SENAL) deja al conductor sin servicio de ubicación.** Probado en el código y en el instalador; falta reproducirlo en ejecución [NV] y medir cuántos casos de producción son este [NV].

```mermaid
sequenceDiagram
  participant S as Servidor
  participant D as Driver (detrás)
  participant A as Android
  S->>D: aviso silencioso (5, 20, 35… min sin ubicación) [OBS]
  D->>A: hasStartedLocationUpdates = sí [OBS]
  D->>A: stopLocationUpdates: borra tarea, servicio y textos guardados [OBS]
  D->>A: startLocationUpdates con la app detrás [OBS]
  A-->>D: ForegroundServiceStartNotAllowedException [REA][OBS]
  D->>D: catch: solo console.warn [OBS]
  Note over D: Sin tarea ni servicio. El pulso de 15 min y el arranque creen que está desconectado [OBS]
```

Cadena, paso por paso:

1. `apps/repartidor/src/ubicacionFondo.ts`, `rearmarDesdeFondo`: **primero detiene** (`stopLocationUpdatesAsync`) y después arranca.
2. `expo-location`, `LocationModule.startLocationUpdatesAsync` (línea 326): si la app no está delante y hay `foregroundService`, lanza la excepción. Nuestro parche tocó `LocationTaskConsumer` y `LocationTaskService`, **no** `LocationModule`. [OBS]
3. La excepción está en el instalador 0.1.192: `Lb/w.java` la lanza, `Lb/C2215e.java` lleva el texto «Foreground service cannot be started when the application is in the background». [REA `ev_f6f4f270…` para el instalador; jadx en `evidencia-2026-12-24-ubicacion-driver-0.1.192-codigo.txt`]
4. Al detener, el parche borra `divoox.rastreo` y la tarea sale de las preferencias: `RastreoRevivir.enLinea` devuelve falso. [OBS]
5. Lo único útil que hace hoy es mandar la última posición conocida (si tiene menos de 60 s). El servidor ve un punto y después nada. [INF]

Las pruebas del 15 dic (F0 a F5) **no enviaron nunca este aviso**, y `despertarSinSenal.test.ts` solo comprueba el texto del código. [OBS]

**Se dispara precisamente cuando hay un corte de señal de 5 minutos** (común en Venezuela): el servicio puede estar sano, vuelve la señal, llega el aviso y lo apaga. [INF]

**Arreglo hoy, solo servidor, sin tienda:** dejar de mandar el aviso silencioso a las versiones sin el arreglo (todas las actuales). El recordatorio visible de los 10 minutos se queda.

## 1. Referencias y límites

- Nuestro Driver 0.1.192 (paquete de producción), REA.
- Código abierto: Traccar Client SDK (Apache 2.0), `react-native-background-actions` (MIT), Fleetbase Navigator (AGPL, solo se miraron sus dependencias); Traccar Client y OwnTracks ya analizados el 15 dic con REA.
- Documentación: Android, Firebase, dontkillmyapp, Transistor Software.
- Grandes (Uber, DiDi, inDrive, Dasher, Amazon Flex): **no se descompiló ni analizó ningún paquete suyo**. No publican cómo lo hacen por dentro: no se encontró blog de ingeniería de Uber, DoorDash, Grab, Gojek, Lyft ni Bolt sobre esto (búsqueda web del 24 dic) [NV]. Lo único público de Uber consultado hoy: su ficha de datos declara ubicación aproximada y precisa [OBS]. Lo que la tabla atribuye a «los grandes» es lo que la plataforma exige y el código abierto del rubro hace [INF].

## 2. Evidencia

### 2.1 REA sobre nuestro instalador

- AAB `apks-pruebas/repartidor-production.aab`, SHA-256 `b823a4cc998f0bdc4ca82042329c8226130b528ffc00b7c24be8317d22cccda6`; APK universal hecho con bundletool, SHA-256 `548e3ba6eec1e42852ae8198988b459d72f3c72d081867ea4d179beabe27eff9`.
- `decode_android_resources` [REA `ev_f6f4f270ce2b62438bb365bbba34b0ffb327d0b89f9aa497e1960e558bdd3ecb`], cobertura completa. Paquete: `evidencia-rea-2026-12-24-ubicacion-driver-0.1.192.json` (llave de Maps reemplazada por [LLAVE-OCULTA]; SHA-256 tal como lo exportó REA `4c6bf0c5d74249353b9b687b3843a86a4b7caff813317d258a45e9db54fd04bc`).
- Las clases se leyeron con jadx 1.5.7 (las herramientas Java de REA piden `REA_JADX_MCP_JAR`, sin configurar).

| Qué                                            | 0.1.192                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Versión / objetivo                             | 0.1.192, mínimo Android 7, objetivo 36                                                                  |
| Servicio en primer plano                       | `LocationTaskService`, tipo `location`                                                                  |
| Permisos                                       | fondo, precisa, `FOREGROUND_SERVICE_LOCATION`, arranque, `WAKE_LOCK`, pantalla completa, notificaciones |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`         | No                                                                                                      |
| Alarmas exactas                                | No                                                                                                      |
| Copia de seguridad                             | `allowBackup=false` (arreglo de hoy presente)                                                           |
| Receptores de arranque                         | el nuestro, el de tareas de Expo y el de avisos                                                         |
| WorkManager                                    | pulso de 15 minutos                                                                                     |
| Quién da la ubicación                          | Fused Location Provider de Google Play Services (`requestLocationUpdates` con `PendingIntent`)          |
| Pedido                                         | precisión alta, cada 15 s, `maxUpdateDelay` igual al intervalo                                          |
| Cómo llega a nuestro código                    | receptor → **un trabajo de JobScheduler «expedited» por lote** → JavaScript → `fetch`                   |
| Candado de CPU propio (wake lock del servicio) | No                                                                                                      |
| Envío sin JavaScript                           | No                                                                                                      |

### 2.2 Reglas de Android y de Google [DOC]

1. **Android 12+: desde atrás no se puede arrancar un servicio en primer plano**, salvo excepciones: aviso de Firebase de alta prioridad, `BOOT_COMPLETED` / `MY_PACKAGE_REPLACED`, geocerca o reconocimiento de actividad, el usuario tocó una notificación, o **batería sin optimizar**. `ACCESS_BACKGROUND_LOCATION` **no** está en esa lista (solo levanta la restricción de «mientras se usa»), y WorkManager tampoco. **Consecuencia:** nuestro pulso de 15 minutos no puede levantar el servicio en un teléfono sin la exención de batería.
2. **El aviso de alta prioridad se degrada si no muestra nada.** Firebase mira siete días por instalación y baja a normal los que no terminan en algo visible; degradado, ya no permite arrancar el servicio. Nuestro despertar es exactamente eso.
3. **Android 16: los trabajos de JobScheduler gastan cupo aunque haya servicio en primer plano.** Antes de Android 16 no había límite con el servicio arriba. Cupo «expedited» en la mejor cubeta: 30 minutos en 24 horas. Nuestra tubería usa un trabajo cada 15 s y cada uno dura lo que dure el envío (tope 20 s). Con red lenta se puede agotar; `expo-task-manager` ignora la respuesta de `schedule()`. [INF] No explica el Infinix X6528 si no tiene Android 16 [NV].
4. Con `ACCESS_BACKGROUND_LOCATION` la app no cae en la cubeta «restringida». Con servicio en primer plano hay red aun en reposo.
5. Pedir la exención de batería con el cuadro directo: Play solo lo permite si la función central se rompe; las apps de conductores no figuran en la tabla de usos aceptados [NV si Play lo aprobaría]. Abrir la lista de ajustes siempre se puede.

### 2.3 Fabricantes [DOC, dontkillmyapp]

| Marca                    | Lo que la persona debe hacer                                                      | Solución del programador                                                              | Cómo abrir su pantalla                              |
| ------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Tecno / Infinix (HiOS)   | apagar gestión de ahorro, inicio automático en Phone Master, candado en recientes | «No known solution»                                                                   | intent no oficial (ya lo tenemos)                   |
| Xiaomi / Redmi (HyperOS) | inicio automático, «sin restricciones», candado                                   | librería `XomaDev/MIUI-autostart` para **saber** si está activado (licencia [NV])     | intent no oficial (ya lo tenemos)                   |
| Honor / Huawei           | «gestionar manualmente» con todo encendido                                        | truco antiguo de EMUI 4 con la etiqueta del wake lock; no aplica a teléfonos actuales | intent no oficial (ya lo tenemos; Honor nuevo [NV]) |

**No existe API oficial de ningún fabricante** para quedar protegido desde el código.

### 2.4 Código abierto

**Traccar Client SDK** (`traccar/traccar-client-sdk`, Apache 2.0, creado en mayo 2026, v1.1.5 del 17 dic; Kotlin, con paquete para React Native) [OBS, código leído]. Traccar Client 10 lo usa. Qué hace que nosotros no:

- Servicio propio `START_STICKY` que pasa a primer plano solo, sin JavaScript.
- Envía **desde Kotlin**, con cola en SQLite; nada pasa por JobScheduler.
- Latido con `AlarmManager.setAndAllowWhileIdle`; wake lock parcial opcional; receptor de arranque; detección de parada con reconocimiento de actividad y geocercas (que además son excepciones para arrancar el servicio); manda batería y si carga.
- Pide la lista de optimización de batería una vez.

**`react-native-background-actions`** (MIT) [OBS]: servicio genérico con `START_NOT_STICKY`; no revive. No sirve.

**Transistor `react-native-background-geolocation`** [DOC]: motor nativo privativo; para compilar en producción exige licencia. Inicial **399 USD una vez, una app (Android e iOS)**; soporte y versiones nuevas 199 USD al año, opcional; prueba de 30 días. Hace: el servicio nativo sigue tras cerrar la app y **sube sin JavaScript**, `stopOnTerminate: false`, `startOnBoot`, modo sin pantalla, detección de movimiento, latido, base SQLite con reenvío. **No promete vencer a los fabricantes**: su documentación manda a dontkillmyapp. Fleetbase Navigator lo usa.

**OwnTracks y Traccar antiguo:** ver la ficha del 15 dic (sección 3.4).

## 3. Comparación: lo tienen los grandes / lo tenemos / nos falta

Ordenada por impacto. «Grandes» = estándar del rubro (ver límite en la sección 1).

| #   | Capacidad                                                                             | Grandes / estándar        | Nosotros                                                                  | Falta                                                                            | Archivo                                                            | Tienda            |
| --- | ------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------- |
| 1   | Nada propio apaga el rastreo de un conductor en línea                                 | Sí [INF]                  | **No:** el despertar lo apaga [REA][OBS]                                  | Cortar el aviso; que `rearmarDesdeFondo` nunca detenga ni arranque desde JS      | `despertarSinSenal.ts`, `ubicacionFondo.ts`                        | servidor hoy; app |
| 2   | Batería sin restricción como condición para conectarse                                | Sí en apps de flota [DOC] | Hoja con «Ahora no»; no se guarda el estado                               | Franja fija mientras siga optimizada; guardar el estado en el servidor           | `PedirBateria.tsx`, `bateriaLogica.ts`, `esquema.ts`               | app               |
| 3   | Saber por qué murió                                                                   | Sí [INF]                  | Solo marca y modelo                                                       | Motivo de salida (Android 11+), cubeta, batería, ahorro, Android, último envío   | módulo nativo nuevo, `esquema.ts`, ruta de ubicación               | app               |
| 4   | Ubicación capturada y enviada en nativo                                               | Sí [OBS Traccar]          | JavaScript, un trabajo por lote                                           | Servicio Kotlin propio: captura, cola y envío                                    | `plugins/rastreo-fondo-android.js` (o módulo), `ubicacionFondo.ts` | app               |
| 5   | Latido que sí pueda revivir                                                           | Sí [OBS]                  | Pulso que Android 12+ bloquea sin exención [DOC]                          | Alarma `setAndAllowWhileIdle` que mande y avise; con exención, rearma            | plugin                                                             | app               |
| 6   | Aviso al conductor en el momento                                                      | Sí [INF]                  | A los 10 minutos, desde el servidor                                       | Aviso local nativo a los 2 minutos sin enviar, que al tocarlo rearma (excepción) | módulo nativo, `Inicio.tsx`                                        | app               |
| 7   | Vigía de red y candado de CPU mientras envía                                          | Sí [OBS Traccar]          | No                                                                        | `NetworkCallback` y wake lock solo durante el envío                              | módulo nativo                                                      | app               |
| 8   | Una sesión ilegible no apaga el rastreo                                               | [INF]                     | `leerTokenGuardado` devuelve nada ante cualquier error y se detiene [OBS] | Distinguir «sin sesión» de «no se pudo leer»                                     | `packages/movil/src/sesion.tsx`, `ubicacionFondo.ts`               | app               |
| 9   | Geocerca o actividad como excepción para revivir                                      | Sí [OBS Traccar]          | No                                                                        | Segunda etapa (pide un permiso más)                                              | módulo nativo                                                      | app               |
| ✔   | Servicio con notificación, permiso de fondo, arranque, cola sin señal, guía por marca | Sí                        | **Ya lo tenemos**                                                         | —                                                                                | —                                                                  | —                 |

## 4. Respuestas a Richard

- **¿Quién mantiene la ubicación?** El punto lo calcula y lo entrega **Google Play Services** (Fused). Que la app siga viva lo decide **Android**; el **fabricante** puede matarla por encima. **Nosotros** ponemos el servicio, la cola, el envío, el revivir y la guía al conductor.
- **¿Los grandes tienen un secreto o una empresa aparte?** No hay evidencia pública de una empresa aparte [NV]. No existe API para que un fabricante no mate la app: se combina servicio nativo, batería sin restricción, inicio automático, avisar al conductor y medir.
- **¿Hace falta una empresa o biblioteca?** No. Transistor ahorraría trabajo por 399 USD, pero tampoco vence a los fabricantes. Traccar SDK es gratis, pero es muy nuevo y habla otro protocolo.
- **¿Qué pasa dentro del código?** El chip mide, Google entrega al receptor, hoy Expo crea un trabajo, el trabajo despierta JavaScript y JavaScript envía. Cada eslabón puede frenarse. El estándar es que el mismo servicio nativo reciba y envíe.

## 5. Decisión recomendada (una sola)

**Servicio de ubicación propio, nativo en Kotlin, que captura, encola y envía sin JavaScript, copiando el diseño del SDK de Traccar (Apache 2.0, con su atribución) sobre nuestras rutas actuales.** Sin comprar licencias. No se cambia la arquitectura del servidor. `expo-location` queda para la pantalla abierta y para iOS.

**Ya, solo servidor:**

1. Apagar el aviso silencioso para las versiones actuales (dejar `despertar_sin_senal` condicionado a una versión mínima).
2. Medir: proporción de «sin ubicación» antes y después, por marca y versión.

**Esta semana, versión nueva de tienda** (`expo-updates` está apagado: nada de la app llega sin tienda):

3. `rearmarDesdeFondo`: si la tarea está registrada no se detiene; manda la posición y pide el primer plano por vía nativa.
4. Franja de batería y estado del teléfono al servidor; motivo de la última muerte.
5. Aviso local a los 2 minutos; sesión ilegible no apaga.

**Siguiente versión:** el servicio nativo (puntos 4, 5, 7 y 9 de la tabla), con interruptor para volver al camino de hoy. Cubre además el cupo de Android 16.

**Lo que ningún código resuelve:** quien pone la batería en «Restringida» o el fabricante que fuerza el cierre (F2b del 15 dic). Ahí solo queda avisar y guiar.

Cuidado con candados: C-DESPERTAR-SIN-SENAL cambia (hoy exige el aviso); C-RASTREO-NO-SE-APAGA y C-SENAL-NO-DESCONECTA se mantienen.

## 6. Pruebas de aceptación

1. **En rojo primero:** Driver conectado y detrás, se le entrega el aviso `rearmar_ubicacion`. Hoy: desaparece el servicio (`dumpsys activity services`). Arreglado: sigue en primer plano y llegan puntos 10 minutos.
2. Prueba de código: `rearmarDesdeFondo` falla si vuelve a llamar `stopLocationUpdatesAsync`.
3. Servidor: a una versión sin arreglo no se le manda el aviso silencioso.
4. `adb shell am crash`, reinicio y actualización encima: vuelve solo en menos de 2 minutos.
5. Android 16 con `am set-standby-bucket active` y 2 horas conectado: ningún hueco mayor de 1 minuto.
6. Sin red 10 minutos con pantalla apagada: al volver llegan todos los puntos en orden.
7. Teléfonos reales Infinix o Tecno y Xiaomi: 60 minutos con pantalla apagada, con y sin «sin restricciones», anotando el motivo de salida.
8. Producción, 72 horas: «más de 3 minutos sin ubicación» baja de 19 de 64 (30 %) a menos de 10 % [meta propia].

## 7. Tarea

`[para: desarrollador]` **URGENTE** — Apagar en el servidor el aviso silencioso de despertar (apaga el rastreo en los teléfonos actuales) y arreglar `rearmarDesdeFondo`; después, lo de la sección 5 en orden. Motivo: sección 0 de esta ficha.

## 8. Fuentes

- https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
- https://developer.android.com/about/versions/16/behavior-changes-all
- https://developer.android.com/topic/performance/power/power-details
- https://developer.android.com/topic/performance/appstandby
- https://developer.android.com/training/monitoring-device-state/doze-standby
- https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work
- https://firebase.google.com/docs/cloud-messaging/android-message-priority
- https://dontkillmyapp.com/tecno · https://dontkillmyapp.com/xiaomi · https://dontkillmyapp.com/huawei
- https://github.com/traccar/traccar-client-sdk · https://github.com/traccar/traccar-client
- https://github.com/Rapsssito/react-native-background-actions · https://github.com/fleetbase/navigator-app
- https://docs.transistorsoft.com/purchase/ · https://docs.transistorsoft.com/help/faq/ · https://shop.transistorsoft.com/products/background-geolocation-sdk
- https://play.google.com/store/apps/datasafety?id=com.ubercab.driver

## 9. Segunda auditoría del código (25 dic 2026, madrugada) — todos los países · Driver Android

Pedida por Richard. Solo lectura. [OBS] = visto directo en el código; [INF] = depende de Android o del fabricante; falta medir.

| #   | Gravedad | Hallazgo                                                                                                                                                                | Dónde                                                                    | Arreglo                                                                                           |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1   | Alta     | `leerTokenGuardado` devuelve nada ante cualquier error del llavero; la tarea lo toma como «sin sesión» y llama `detenerUbicacionFondo` [OBS]                            | `packages/movil/src/sesion.tsx`, `apps/repartidor/src/ubicacionFondo.ts` | Distinguir «no hay token» de «no pude leer»; solo detener con sesión terminada o cierre de sesión |
| 2   | Alta     | `iniciarUbicacionFondo` mira `AppState` antes de un `await`, y después hace `stop` y `start`; si la app pasa atrás en ese hueco, queda sin tarea [OBS; frecuencia INF]  | `ubicacionFondo.ts` (C-SERVICIO-SE-REARMA)                               | Volver a mirar `AppState` justo antes de `stop`, candado contra llamadas simultáneas, reintento   |
| 3   | Alta     | Reloj del sistema adelantado entre 90 s y 24 h: toda lectura llega como vieja; el servidor responde `ok` con `lecturaVieja` y la app no lo mira [OBS lógica; INF reloj] | `rastreoConductor.ts` (`marcarRecibida`), `rutas/operacion.ts`           | Medir la edad con reloj monotónico; no contar como enviado si vuelve `lecturaVieja`; avisar       |
| 4   | Media    | Cada lectura en fondo es un trabajo «expedited»; se ignora `schedule()`; el trabajo corta a 15 s y el envío tiene tope de 20 s [OBS; efecto INF]                        | `expo-task-manager`, `ubicacionFondo.ts` (`TOPE_ENVIO_MS`)               | Servicio nativo; mientras tanto, tope menor de 15 s                                               |
| 5   | Media    | El pulso de 15 min repone la notificación pero no vuelve a pedir ubicaciones; con GPS apagado al restaurar no reintenta [OBS]                                           | `plugins/rastreo-fondo-android.js`, `LocationTaskConsumer.kt`            | Que el pulso repita `requestLocationUpdates` y guarde el resultado                                |
| 6   | Baja     | Una lectura con hora futura fija `sLastTimestamp` y descarta las siguientes hasta reiniciar [OBS; INF que ocurra]                                                       | `LocationTaskConsumer.kt`                                                | Acotar en el parche                                                                               |
| 7   | Baja     | La cola solo suelta el lote con éxito, 409 o 422; un 400 la tranca [OBS]                                                                                                | `ubicacionFondo.ts` (`mandarLote`)                                       | Soltar también con 400 y 413                                                                      |
| 8   | Baja     | La librería desregistra todas las tareas si no carga la app sin pantalla [OBS; frecuencia NV]                                                                           | `expo-task-manager` `TaskService.java`                                   | Lo dirá la telemetría de cortes                                                                   |

Revisado y bien: quitar la app de recientes no detiene el servicio; R8 conserva las clases de tareas; el servidor no tiene otro freno que deje `ubicacion_en` vieja; un conductor detenido sigue mandando cada 15 s.

Medición del 25 dic, 04:57 UTC: 29 conectados, 12 sin ubicación de los últimos 3 minutos.
