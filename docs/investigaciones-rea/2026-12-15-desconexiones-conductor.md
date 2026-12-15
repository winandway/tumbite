# Ficha REA · Driver «se desconecta solo» (15 dic 2026)

Orden de Richard (15 dic 2026): investigar con REA de verdad por qué Divoox Driver se desconecta solo y traer cómo lo resuelven los grandes. Sesión de solo lectura: no se toca código de rastreo ni de desconexión (candados C-SENAL-NO-DESCONECTA, C-APP-NO-APAGA-EL-RASTREO, C-AVISO-ANTES-DE-DESCONECTAR, C-SERVICIO-SE-REARMA). País: todos (hoy afecta a Venezuela, que es donde hay conductores). Plataforma: Driver Android.

Etiquetas: [REA] evidencia de REA con su huella · [OBS] observación directa (producción, nuestro instalador, página pública) · [DOC] documentación publicada · [INF] inferencia · [NV] no verificable.

## 1. Lo que dicen los datos de producción (solo SELECT, 15 dic 2026, ~22:30 UTC)

Fuente: tabla `historial_conexion` (eventos `aviso_senal` y `desconectado` con motivo), `dispositivos` (versión de la app por conductor), `zonas`. [OBS]

**No existe el dato de marca ni de modelo del teléfono.** `dispositivos` guarda solo plataforma y versión; `rastro_cuenta` tiene `red` y `ciudad_red` vacíos para estos conductores. Es la primera brecha: hoy no se puede decir si el problema es de Xiaomi, Samsung o Tecno. [OBS]

### 1.1 Por día (últimas 72 horas, UTC)

| Día              | Avisos «sin señal» | Desconexiones sin señal (conductores) | Se desconectaron ellos mismos |
| ---------------- | ------------------ | ------------------------------------- | ----------------------------- |
| 12 dic (parcial) | 18                 | 12 (12)                               | 15                            |
| 13 dic           | 217                | 64 (44)                               | 207                           |
| 14 dic           | 280                | 64 (51)                               | 253                           |
| 15 dic           | 350                | 79 (68)                               | 416                           |

Los avisos «tu teléfono dejó de enviar tu ubicación» crecen cada día (217 → 280 → 350, a 130 conductores el 15 dic). Las desconexiones de dos horas son solo la punta: cada aviso es un conductor que dejó de recibir viajes durante al menos diez minutos sin saberlo. [OBS]

### 1.2 Por versión (desconexiones sin señal frente a conductores con esa versión)

Últimas 24 horas:

| Versión | Conductores desconectados sin señal | Conductores vistos con esa versión | Proporción |
| ------- | ----------------------------------- | ---------------------------------- | ---------- |
| 0.1.103 | 35                                  | 219                                | 16 %       |
| 0.1.96  | 24                                  | 65                                 | 37 %       |
| 0.1.100 | 14                                  | 14                                 | casi todos |
| 0.1.101 | 2                                   | 3                                  | —          |

Últimas 72 horas: 0.1.96 = 151 desconexiones (91 conductores); 0.1.103 = 45 (37); 0.1.100 = 17 (16); 0.1.101 = 4 (2). Todas en Android. [OBS]

**Lectura:** la 0.1.103 (C-SERVICIO-SE-REARMA) bajó el problema a menos de la mitad, pero uno de cada seis conductores con la versión nueva sigue cayendo. La versión nueva arregla «al volver a abrir la app»; no arregla «mientras la app está cerrada». [INF]

### 1.3 Por ciudad (72 horas)

Valencia 76 (46 conductores) · El Vigía 61 (38) · Ciudad Guayana 58 (34) · Tucaní 10 (6) · Nueva Bolivia, Maracay 3 · Mariara, Guacara, Caracas 2 · San Carlos del Zulia, Agua Blanca 1. Es el mismo reparto que el de conductores activos: no es una ciudad ni una operadora. [OBS] [INF]

### 1.4 Hora del día y tiempo desde la última ubicación

- La última ubicación (hora local de Venezuela) se reparte por todo el día de trabajo, con más casos entre las 10:00 y las 23:00. No son conductores que se durmieron conectados. [OBS]
- Por regla, la desconexión llega a los 120 minutos sin ubicación. En 141 de 219 casos el aviso salió entre 100 y 115 minutos antes de la desconexión: el teléfono se calló de golpe y no volvió a mandar nada. En 78 casos el aviso salió antes y hubo alguna ubicación suelta en medio (señal a ratos, o el conductor abrió la app un instante). [OBS]
- 90 de 137 desconectados (entre 24 y 72 horas atrás) volvieron a tener actividad en las 24 horas siguientes: son conductores que siguen trabajando, no gente que se fue. [OBS]

### 1.5 Cinco conductores concretos (identificador corto, horas UTC)

1. **1c735eb4 · Valencia · 0.1.103.** 05:43 se reconecta → 06:23 aviso (última ubicación ≈ 06:13) → 08:12 desconectado sin señal. Lo repite por la tarde: 15:03 reconecta → 15:58 aviso → 17:48 desconectado. Cada vez, a menos de una hora de conectarse, el teléfono se calla del todo. [OBS]
2. **25af07a0 · El Vigía · 0.1.103.** 12:24 aviso → 13:24 otro aviso (llegó una ubicación suelta) → 14:24 desconectado. 16:20 reconecta → 17:58 aviso → 19:48 desconectado. [OBS]
3. **3d53e8cd · Ciudad Guayana · 0.1.103.** 14 dic: 15:16 reconecta → 15:46 aviso → 17:20 desconectado. 15 dic: tres avisos seguidos (11:34, 12:54, 14:39), reconecta 14:50, aviso 15:39, desconectado 16:52. A las 19:32 manda cinco ubicaciones en 40 segundos (app abierta, con buena precisión): la señal existe, lo que falta es el envío con la app detrás. [OBS]
4. **7625c66d · Valencia · 0.1.100 → 0.1.103.** El 14 dic recibe un aviso cada hora desde las 14:17 hasta las 23:37 (diez seguidos) y lo desconectan a la 01:02; el 15 dic, igual: seis avisos de hora en hora y desconexión a las 19:25. Un aviso nuevo solo sale si llegó una ubicación después del anterior: su teléfono manda **una ubicación suelta más o menos cada hora** y nada en medio. Es la huella exacta del límite de Android para apps sin servicio en primer plano («unas pocas veces por hora»). [OBS] [INF] [DOC, ver 3.1]
5. **c9643a2e · El Vigía · 0.1.103.** 12:09, 13:10, 14:10 avisos horarios → 15:17 desconectado. Reconecta 16:29 y 17:30, y cada vez a los pocos minutos vuelve el aviso; 21:23 desconectado. [OBS]

Patrón común: el conductor se conecta con la app delante (el servicio arranca), pasa a otra app o apaga la pantalla, y entre diez minutos y una hora después el teléfono deja de mandar ubicación. Solo vuelve a mandar cuando el conductor abre Driver. [INF, sostenido por los cinco casos]

## 2. REA sobre nuestro Driver 0.1.103

**Artefacto:** el paquete de tienda de la 0.1.103 que aprobó Google (`driver-103.aab`, SHA-256 `bef87e700c6af5510ee8755798a0b5761b5597de9f91ef67a95af5f93e441680`), convertido en instalador universal con bundletool (`universal.apk`, SHA-256 `847aaad01c850206db6a465f1a5bf855e08f5c835134c63ba86875b30fa4f72f`).

**Evidencia:** `evidencia-rea-2026-12-15-desconexiones-driver-0.1.103.json` (SHA-256 del archivo tal como lo exportó REA: `66889913c588f9e26956da1043889d4265e65a064c51114d6335dc3dd97e3946`; tal como queda en el repositorio, después del formateo automático: `d96b009f8ce11b9fe5f3432dee6613a01092dcdfd7b68d7eddc3e58d085c87a4`), con la inspección del paquete [REA `ev_17e4348d…`, inventario completo de 1830 archivos, sin contradicciones de integridad] y su resumen [REA `ev_b265b308…`]. El manifiesto decodificado con aapt2 del SDK de Android queda en `evidencia-2026-12-15-driver-0.1.103-manifiesto.txt` (SHA-256 `65e32762281c363eb7f96fa48d25ce2e164a78418cc208c3b3359113ac3292bd`; la llave de Google Maps del manifiesto se reemplazó por [LLAVE-OCULTA]).

**Límites de esta pasada:** el decompilador de Android de REA (JADX) y apktool no están instalados en esta Mac, así que `inspect_android_package`, `inspect_android_class` y `trace_android_references` respondieron «capacidad no disponible». No había emulador ni teléfono por adb (`adb devices` vacío), así que no hubo logcat ni lista de servicios en vivo. Lo de las clases se leyó del código fuente de la misma librería que va dentro del instalador (expo-location 57.0.22, licencia MIT) y se confirmó con búsqueda de cadenas en los `classes*.dex` y en el paquete de JavaScript del instalador. Para la próxima pasada: instalar `jadx-headless-mcp` 0.7.1 y apktool y apuntar `REA_JADX_MCP_JAR` y `REA_APKTOOL_COMMAND`, y abrir un emulador con la 0.1.103 (guion en la sección 6). [NV para lo que exige tiempo de ejecución]

### 2.1 Lo que tiene el instalador

| Pieza                                                    | Driver 0.1.103                                                                                                                                                                                                                                                                                                       | Evidencia                                                                                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Versión, Android mínimo y objetivo                       | 0.1.103 (código 103), mínimo Android 7 (24), objetivo Android 16 (36)                                                                                                                                                                                                                                                | manifiesto [OBS]                                                                                                                |
| Servicio de ubicación en primer plano                    | Sí: `expo.modules.location.services.LocationTaskService`, `foregroundServiceType=location` (0x8), no exportado                                                                                                                                                                                                       | manifiesto [OBS]                                                                                                                |
| `FOREGROUND_SERVICE` y `FOREGROUND_SERVICE_LOCATION`     | Sí                                                                                                                                                                                                                                                                                                                   | manifiesto [OBS]                                                                                                                |
| `ACCESS_BACKGROUND_LOCATION` («permitir todo el tiempo») | **No.** Está bloqueado a propósito en `app.json` (`blockedPermissions`) desde el 27 oct 2026 para no pasar la declaración de Google Play                                                                                                                                                                             | manifiesto y `apps/repartidor/app.json` [OBS]                                                                                   |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`                   | **No.** Solo se abre la lista general de «optimización de batería» (`IGNORE_BATTERY_OPTIMIZATION_SETTINGS`) y el conductor tiene que buscar Driver a mano                                                                                                                                                            | manifiesto y paquete de JavaScript [OBS]                                                                                        |
| Notificación fija                                        | Sí, la crea el servicio («Divoox Driver» con color rojo, importancia baja)                                                                                                                                                                                                                                           | código de la librería [OBS]                                                                                                     |
| Reinicio tras ser matado                                 | El servicio devuelve `START_REDELIVER_INTENT` y `stopWithTask` no se fija (`killServiceOnDestroy` falso), pero al revivir **no vuelve a ponerse en primer plano**: `maybeStartForegroundService` sale con «Foreground location task cannot be started while the app is in the background!» si la app no está delante | `LocationTaskService.kt` y `LocationTaskConsumer.kt` de expo-location 57.0.22; la cadena está en el `.dex` del instalador [OBS] |
| Rearme en nuestra app                                    | `debeRearmarServicio` solo rearma con la app delante (`appDelante`); nada lo rearma con la app detrás                                                                                                                                                                                                                | `packages/compartido/src/rastreoConductor.ts`, `apps/repartidor/src/ubicacionFondo.ts` [OBS]                                    |
| Arranque al encender el teléfono                         | No para la ubicación. Los receptores de `BOOT_COMPLETED` del instalador son de las notificaciones de Expo y de WorkManager, no del rastreo                                                                                                                                                                           | manifiesto [OBS]                                                                                                                |
| Latido independiente (WorkManager, AlarmManager, FCM)    | No. WorkManager viene dentro por otras librerías pero Driver no programa ningún trabajo para revisar o revivir el rastreo                                                                                                                                                                                            | manifiesto y código [OBS]                                                                                                       |
| Sin datos: cola local y reenvío                          | Sí: cola en el teléfono (`divoox.cola-gps`), reintento cada vez más espaciado (15 s hasta 2 min; 30 s con trabajo) y envío en lote a `/datos/repartidor/ubicaciones`                                                                                                                                                 | `ubicacionFondo.ts` [OBS]                                                                                                       |
| Dato de marca y modelo hacia el servidor                 | No se manda                                                                                                                                                                                                                                                                                                          | código y base [OBS]                                                                                                             |

### 2.2 Qué pasa, paso a paso [INF, cada paso con su fuente]

1. El conductor toca «Conectarme» con la app delante: el servicio arranca en primer plano y, con el permiso «mientras se usa la app», sigue recibiendo ubicación con la pantalla apagada. Hasta aquí funciona. [OBS código]
2. El ahorro de batería del fabricante (o Android por memoria) mata el proceso de Driver. En Xiaomi, Tecno, Infinix y Samsung pasa a los pocos minutos si la app no está en «sin restricciones». [DOC dontkillmyapp, ver 3.2]
3. Android revive el servicio (`START_REDELIVER_INTENT`) pero la librería no lo vuelve a poner en primer plano porque la app no está delante. Desde Android 12 tampoco podría: una app en segundo plano no puede iniciar un servicio en primer plano salvo excepciones (una de ellas, que el usuario haya quitado la optimización de batería). Y desde Android 14, un servicio de tipo ubicación iniciado desde segundo plano no recibe ubicación con solo el permiso «mientras se usa la app». [OBS código] [DOC Android, ver 3.1]
4. Sin servicio en primer plano y sin «permitir todo el tiempo», Android entrega la ubicación como mucho unas pocas veces por hora, o nada. Es la huella del conductor 7625c66d. [DOC Android] [OBS producción]
5. El servidor ve la ubicación vieja: a los 5 minutos deja de mandarle ofertas, a los 10 le avisa, a las 2 horas lo desconecta. El conductor cree que está conectado porque la pantalla de Driver dice «conectado». [OBS `conectadosReales.ts`]

## 3. Cómo lo resuelven los grandes y el código abierto

Las citas son cortas y textuales del extracto público; las URL completas van al final (sección 7). Ninguna app de terceros se descompiló ni se abrió con REA: los grandes se estudian solo por su documentación y sus páginas públicas (límite legal del proyecto).

### 3.1 Las reglas de Android [DOC]

- **Android 8:** sin servicio en primer plano, las apps en segundo plano reciben ubicación «only a few times each hour», sin importar su versión objetivo. Es exactamente lo que vemos en el conductor 7625c66d.
- **Android 11:** un servicio iniciado desde segundo plano no accede a la ubicación salvo que el usuario haya dado `ACCESS_BACKGROUND_LOCATION`.
- **Android 12:** una app en segundo plano «can't start foreground services». Excepciones que nos sirven: «The user turns off battery optimizations for your app», un mensaje de Firebase de alta prioridad, y los avisos de encendido o actualización (`BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`).
- **Android 14:** no se puede crear un servicio de tipo ubicación desde segundo plano «unless you've been granted the ACCESS_BACKGROUND_LOCATION» (con solo «mientras se usa la app», Android lanza un error de seguridad). Con ese permiso, el servicio de ubicación «can access location information all the time».
- **Batería:** la mayoría de las apps abren la lista general (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`); el cuadro directo (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) solo para usos aceptados, porque Play prohíbe pedir la exención directa «unless the core function of the app is adversely affected». La tabla de usos aceptados no nombra apps de conductores [NV si Play lo aceptaría].
- **Google Play y `ACCESS_BACKGROUND_LOCATION`:** se pide solo si es «required for the core functionality», con formulario de declaración y un video de unos 30 segundos. La página pone el seguimiento de un pedido «for users (not drivers)» como uso en primer plano; el caso del conductor no aparece ni permitido ni prohibido [NV]. [INF] DoorDash y DiDi dicen en sus avisos de privacidad públicos que recogen la ubicación del conductor con la app en primer o segundo plano [OBS], lo que indica que sus apps de conductor sí tienen la ubicación de fondo aprobada.

### 3.2 Los fabricantes (dontkillmyapp.com) [OBS]

Puntaje de agresividad (cinco es lo peor): Xiaomi, Samsung y Huawei 5; Oppo 4; Tecno, Vivo y Realme 3. Lo que piden a la persona:

- **Xiaomi:** bloquear la app en recientes (candado), «Inicio automático» activado, ahorro de batería de la app en «Sin restricciones». Para desarrolladores hay una librería para detectar el inicio automático en MIUI.
- **Samsung:** batería de la app en «Sin optimizar», sacarla de «apps en suspensión» y «suspensión profunda», bloquearla en recientes en One UI 6 o más. «No known solution on dev end».
- **Tecno (Transsion, igual Infinix):** apagar la gestión de ahorro en Battery Lab, permitir el inicio automático en Phone Master, bloquear en recientes. Sin solución del lado del desarrollador.
- **Oppo y Realme:** bloquear en recientes, permitir inicio, quitar optimización y mostrar la notificación fija; «All four of those need to be done».
- **Vivo:** inicio automático, batería «sin restricción», «Lockdown» en recientes.
- Conclusión de esa página: no hay API oficial; lo que funciona es **guiar al conductor por marca, con pasos exactos, y comprobar después**.

### 3.3 Las apps de conductores [OBS]

- **Uber Driver** (ayuda pública): pide ubicación encendida y «mejorar la precisión de ubicación» de Google. No publica pasos de batería [NV sobre lo que la app pide adentro].
- **Lyft Driver** (ayuda pública): ubicación en «alta precisión», datos en segundo plano sin restringir, y mantener el teléfono cargando para no perder el rastreo.
- **DoorDash Dasher y DiDi:** sin guía pública de batería; sus avisos de privacidad dicen que la ubicación del conductor se toma también en segundo plano.
- **Apps de flotas** (Onfleet, Driversnote): piden explícitamente ubicación «siempre» y quitar el ahorro de batería.

### 3.4 Código abierto: Traccar Client Android (Apache 2.0) [OBS, código público]

El cliente de rastreo abierto más usado del rubro hace todo lo que nos falta:

- Servicio en primer plano de tipo ubicación con `START_STICKY` y un `WakeLock` parcial mientras rastrea.
- Pide `ACCESS_BACKGROUND_LOCATION`, `RECEIVE_BOOT_COMPLETED` y `WAKE_LOCK`.
- Receptor `AutostartReceiver` con `BOOT_COMPLETED` y `MY_PACKAGE_REPLACED`: si el rastreo estaba encendido, lo vuelve a levantar solo al encender el teléfono o al actualizarse la app.
- Alarma repetida (`setInexactRepeating`, cada 15 segundos de pedido) que vuelve a levantar el servicio si murió.
- Ayudante de batería: mira si la app está exenta y, si no, abre la lista de ajustes de batería y luego las pantallas de inicio automático de cada marca (librería AutoStarter). Lo pide una vez, con un diálogo antes.
- Base local con las posiciones: escribe, envía la más vieja, borra al confirmar, reintenta cada 30 segundos.

### 3.5 react-native-background-geolocation (Transistor) [OBS]

El puente de React Native es MIT, pero **el motor nativo es privativo** y exige licencia de pago para compilar en producción; por eso no se estudió por dentro. Su documentación pública muestra las mismas palancas como opciones: `stopOnTerminate` (seguir tras cerrar la app), `startOnBoot` (volver al encender), `enableHeadless` (correr sin pantalla en Android), `heartbeatInterval` (latido mínimo de 60 segundos) y `foregroundService`. Sirve como lista de lo que el mercado considera imprescindible.

## 4. Comparación punto por punto

| #   | Lo que hacen ellos                                                                              | Driver 0.1.103                                                                     | Falta                                                                                                     | Impacto                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Ubicación «permitir todo el tiempo» (Traccar, flotas; DoorDash y DiDi la declaran)              | Bloqueada a propósito                                                              | Pedirla y pasar la declaración de Play                                                                    | **Máximo:** sin ella, en Android 14 o más ningún arreglo puede revivir el rastreo sin que el conductor abra la app |
| 2   | Servicio que se levanta solo tras morir (`START_STICKY` + volver a primer plano)                | Revive sin primer plano: queda mudo                                                | Servicio propio o parche a expo-location que llame `startForeground` al revivir                           | Máximo (necesita el punto 1 en Android 14 o más)                                                                   |
| 3   | Sacar la app del ahorro de batería y guiar por marca (inicio automático, bloquear en recientes) | Solo la lista general de batería, sin pasos por marca y sin comprobar el resultado | Hoja por marca con pasos exactos y capturas; comprobación al conectarse; cuadro directo si Play lo acepta | Alto: evita que el fabricante mate el proceso                                                                      |
| 4   | Latido independiente que revisa y revive (alarma, WorkManager)                                  | No hay                                                                             | Trabajo periódico que revisa «conectado y sin lectura» y rearma                                           | Alto                                                                                                               |
| 5   | Volver al encender o actualizar (`BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`)                       | No para la ubicación                                                               | Receptor que levanta el rastreo si el conductor seguía conectado                                          | Medio (actualizaciones de la app lo apagan hoy)                                                                    |
| 6   | Despertar desde el servidor con mensaje de alta prioridad                                       | El aviso es una notificación normal que solo sirve si la tocan                     | Mensaje de datos de alta prioridad que la app usa para rearmar sola (excepción de Android 12)             | Medio, depende del punto 1 en Android 14                                                                           |
| 7   | Cola local y reenvío                                                                            | Sí (C-UN-VIAJE-UN-CONDUCTOR)                                                       | Nada                                                                                                      | —                                                                                                                  |
| 8   | Medir por marca y modelo                                                                        | No se guarda                                                                       | Mandar fabricante, modelo, versión de Android, estado de batería y permisos                               | Alto para saber si el arreglo funcionó                                                                             |
| 9   | Decirle la verdad al conductor                                                                  | La pantalla dice «conectado» aunque el teléfono no esté enviando                   | Franja en Driver «tu teléfono no está enviando tu ubicación» en cuanto lo sabe                            | Medio                                                                                                              |

## 5. Cambios propuestos, en orden de impacto

**Aplica a:** todos los países (hoy Venezuela) · Driver Android y servidor. Cada cambio con su prueba en rojo antes. Nada de esto toca el reloj de desconexión del servidor (C-SENAL-NO-DESCONECTA queda igual).

### En la app Driver (Android)

1. **Pedir «permitir todo el tiempo» (`ACCESS_BACKGROUND_LOCATION`).** Quitarla de `blockedPermissions` en `apps/repartidor/app.json` y poner `isAndroidBackgroundLocationEnabled: true` en el plugin de expo-location. Pedirla después de «mientras se usa», con una pantalla propia antes del cuadro del sistema (como ya se hace en iOS) que explique: «para seguir recibiendo viajes con la pantalla apagada». Paso de tienda: declaración de ubicación en segundo plano en Play Console con video de 30 segundos, con el APTO del auditor de tiendas y respetando C-PLAY-NO-CANCELAR. **Decisión de Richard:** solo si acepta el riesgo de revisión de Google; es lo único que no depende de nosotros.
2. **Servicio que se rearma solo.** Parche a expo-location (con `patch-package`) o módulo nativo propio: al revivir el servicio (`onStartCommand` con el intento reentregado) llamar `startForeground` en el acto y volver a pedir las actualizaciones; devolver `START_STICKY`. Con el punto 1, Android lo permite en segundo plano.
3. **Hoja de batería por marca, con comprobación.** Leer `Device.manufacturer` (expo-device) y mostrar los pasos exactos de su marca (Xiaomi, Samsung, Tecno e Infinix, Oppo, Realme, Vivo, Huawei, Motorola), con capturas, sin «Ahora no» mientras falte lo esencial, y abrir directo la pantalla de inicio automático de cada marca cuando exista. Al conectarse, comprobar `isBatteryOptimizationEnabledAsync`; si sigue optimizada, avisar en la pantalla. Evaluar con el auditor de tiendas si el caso de conductores permite el cuadro directo `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
4. **Latido de rescate.** Trabajo periódico (WorkManager, cada 15 minutos que es el mínimo, más una alarma inexacta) que, si el conductor sigue conectado y la tarea no da lectura hace más de tres minutos, rearma el servicio y manda la última ubicación.
5. **Volver al encender y al actualizar.** Receptor de `BOOT_COMPLETED` y `MY_PACKAGE_REPLACED` que, si el modo guardado no es «apagado» y hay sesión, levanta el rastreo.
6. **Franja honesta.** Si la tarea no da lectura hace más de dos minutos estando conectado, Driver muestra en grande «Tu teléfono no está enviando tu ubicación» con el botón que lo arregla.
7. **Mandar los datos del teléfono.** En cada registro de dispositivo y en cada `/conectar`: fabricante, modelo, versión de Android, si está bajo optimización de batería, si tiene ubicación de fondo y si las notificaciones están permitidas.

### En el servidor

8. **Columnas nuevas** (por la migración de COLUMNAS, nunca suelta): en `dispositivos` → `fabricante`, `modelo`, `android_version`, `bateria_optimizada`, `ubicacion_fondo`; y en `historial_conexion` → `fabricante` y `modelo`, llenadas por el disparador igual que hoy `plataforma` y `version`.
9. **Despertar de alta prioridad.** A los cinco minutos sin ubicación, además del aviso visible de los diez minutos, mandar un mensaje de datos de alta prioridad (`tipo: rearmar_ubicacion`) que la app usa para rearmar el servicio sin que el conductor toque nada. El aviso visible se queda.
10. **Canario por versión y marca.** Ruta de administrador y tarjeta en «Operación de ciudad» y en la ayuda interna: por versión de Driver y por fabricante, en las últimas 24 horas, conductores con aviso «sin señal», desconectados sin señal y proporción frente a los activos. Alarma a Gerencia si una versión o una marca pasa del 10 % de sus conductores activos, o si una versión nueva queda peor que la anterior.

### Candado en código (que nadie vuelva a apagar el rastreo)

11. **C-RASTREO-NO-SE-APAGA** (prueba nueva, en rojo primero), que falle si:
    - el manifiesto de Driver deja de tener `FOREGROUND_SERVICE_LOCATION`, el servicio de tipo ubicación, `RECEIVE_BOOT_COMPLETED` o (tras el punto 1) `ACCESS_BACKGROUND_LOCATION`, o alguien la vuelve a poner en `blockedPermissions`;
    - `startLocationUpdatesAsync` pierde `foregroundService`, `pausesUpdatesAutomatically: false` o el `timeInterval` de Android, o aparece `killServiceOnDestroy: true`;
    - el parche de expo-location (punto 2) deja de aplicarse (la prueba busca su marca dentro de `node_modules` tras instalar);
    - `debeRearmarServicio` vuelve a exigir la app delante para todos los casos;
    - en el servidor, `MINUTOS_GRACIA_SIN_SENAL` baja de 120 o el disparador deja de copiar fabricante y modelo.
      Se anota en `CANDADOS.md` junto a C-SENAL-NO-DESCONECTA y C-SERVICIO-SE-REARMA.

### Aviso a conductores

12. Entrada en `NOVEDADES_CONDUCTORES` (español e inglés), por la regla de avisos: «Divoox Driver ahora sigue enviando tu ubicación aunque cierres la app; acepta "Permitir todo el tiempo" y sigue los pasos de batería de tu teléfono».

## 6. Lo que queda por comprobar con REA en ejecución

- Instalar jadx-headless-mcp 0.7.1 y apktool, y repetir `inspect_android_package`, `inspect_android_class` sobre `expo.modules.location.services.LocationTaskService` y `trace_android_references` sobre `maybeStartForegroundService` en el mismo instalador.
- Emulador Android 14 con la 0.1.103: conectarse, mandar la app al fondo, `adb shell am kill com.windoce.tumbite.driver`, y leer con `read_adb_logcat` la línea «Foreground location task cannot be started while the app is in the background!» y con `list_adb_services` que el servicio queda sin primer plano. Repetir con `ACCESS_BACKGROUND_LOCATION` concedido en una compilación de prueba para ver que el parche del punto 2 lo revive. Es la prueba en rojo y en verde del arreglo.
- Pedir a dos conductores de Valencia o El Vigía con Xiaomi y Tecno una captura de los ajustes de batería de Driver (lo coordina el Gerente de Zona) mientras llega el dato de marca del punto 7.

## 7. Fuentes

- Android 8, límites de ubicación: https://developer.android.com/about/versions/oreo/background-location-limits
- Android 12 y 14, inicio de servicios en primer plano desde segundo plano: https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
- Android 14, tipos de servicio: https://developer.android.com/about/versions/14/changes/fgs-types-required
- Doze y exención de batería: https://developer.android.com/training/monitoring-device-state/doze-standby
- Google Play, ubicación en segundo plano: https://support.google.com/googleplay/android-developer/answer/9799150
- dontkillmyapp: https://dontkillmyapp.com/ · https://dontkillmyapp.com/xiaomi · https://dontkillmyapp.com/samsung · https://dontkillmyapp.com/tecno · https://dontkillmyapp.com/huawei · https://dontkillmyapp.com/oppo · https://dontkillmyapp.com/realme · https://dontkillmyapp.com/vivo
- Uber Driver: https://help.uber.com/driving-and-delivering/article/gps-did-not-load-properly?nodeId=9a8564d4-b656-4997-be2f-bf83714a47b4 · https://help.uber.com/en/driving-and-delivering/article/why-is-the-app-unable-to-determine-my-location?nodeId=c7f16f6e-e42a-424d-a51d-30ef4e29656c
- Lyft: https://help.lyft.com/hc/en-us/all/articles/115013080508-Phone-software-recommendations-and-settings · https://help.lyft.com/hc/en-us/all/articles/115013081228-How-to-prevent-poor-location-tracking
- DoorDash Dasher, privacidad: https://help.doordash.com/en-ca/dashers/article/privacy-policy-can-english-dx-10-19-2020
- DiDi conductor, privacidad: https://img0.didiglobal.com/static/dpubimg/dpub2_project_27201/index_27201.html
- Onfleet: https://support.onfleet.com/hc/en-us/articles/360035454452-Battery-OptimizationBackground-Restrictions · Driversnote: https://driversnote.helpscoutdocs.com/article/137-android-battery-saving-settings
- Traccar Client Android (Apache 2.0): https://github.com/traccar/traccar-client-android (archivos `TrackingService.kt`, `AutostartReceiver.kt`, `WakefulBroadcastReceiver.kt`, `BatteryOptimizationHelper.kt`, `DatabaseHelper.kt`, `TrackingController.kt`, `MainFragment.kt`)
- Transistor: https://github.com/transistorsoft/react-native-background-geolocation · https://github.com/transistorsoft/native-background-geolocation · https://transistorsoft.github.io/capacitor-background-geolocation/latest/interfaces/AppConfig.html
- Nuestra librería: expo-location 57.0.22, `android/src/main/java/expo/modules/location/services/LocationTaskService.kt` y `taskConsumers/LocationTaskConsumer.kt` (MIT).
