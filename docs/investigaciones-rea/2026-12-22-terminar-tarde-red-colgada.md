# «Terminar» llegó 41 minutos tarde en Novi · C-RED-NO-SE-CUELGA (22 dic 2026)

Todos los países · Driver (y Divoox y Merchant) en Android. Encargo de Gerencia tras la carrera de prueba de Richard.

## El caso (producción, solo lecturas)

Viaje f03b1824-28f9-4e65-b042-8bd7fff8c66e · Carro · efectivo · Driver 0.1.160 de la tienda · Android.

| Hora UTC (22 dic)              | Qué pasó                                                                         | Fuente                        |
| ------------------------------ | -------------------------------------------------------------------------------- | ----------------------------- |
| 03:11:56                       | Aceptado, al instante                                                            | eventos_operacion             |
| 03:13:18 → 03:14:33            | «Llegué» tocado en la casa; llegó 75 s tarde por la fila sin señal               | pasos_sin_senal (demora 75 s) |
| 03:14:34 · 03:15:43 · 03:15:57 | Las únicas tres ubicaciones del viaje                                            | ubicaciones_recientes         |
| 03:15:45                       | Iniciado, al instante, en la casa                                                | eventos_operacion             |
| 03:24:13                       | «Terminar» tocado en Walmart (lectura del GPS a 79 m del destino, precisión 4 m) | pasos_sin_senal               |
| 04:05:07                       | El servidor recibe «terminar» (demora 2.453 s)                                   | eventos_operacion             |
| 04:48:03                       | La ficha del conductor vuelve a estar al día, en la casa                         | repartidores.ubicacion_en     |

Lectura [OBS]: todo lo que hizo en la casa salió; nada de lo que hizo fuera de la casa salió hasta volver a ella. La recogida era la casa de Richard (con su wifi).

## Comparación antes y después del 20 dic [OBS]

Pasos guardados sin señal que llegaron tarde (pasos_sin_senal): 15 dic 609 s; 18 dic hasta 676 s; 19 dic hasta 1.203 s; 22 dic 2.453 s. Los viajes terminados que llegaron más de un minuto tarde o sin ubicación desde el 17 dic fueron seis, con Driver 0.1.96, 0.1.100, 0.1.103, 0.1.115, 0.1.128 y 0.1.160. Solo uno es de la 0.1.160 (el de Richard). **No es una falla nueva del mapa**: es una debilidad vieja que en Novi se vio entera porque el viaje empezó con wifi.

Viajes sin traza (distancia_m_real vacía) había ya antes: 5 de 12 el 12 dic, 3 de 6 el 13 dic. La duración real (duracion_s_real) no la escribe ninguna parte del servidor: queda vacía en todos los viajes (anotado como pendiente aparte).

## Causa

1. [DOC] React Native 0.86 (`OkHttpClientProvider.kt`, en node_modules) arma el cliente de red de Android con conectar, leer y escribir en cero, es decir, sin límite, y sin latido (`pingInterval`).
2. [REA] El paquete de la tienda (base.apk de Driver 0.1.160, sha256 7c4ce426ce5969810e4a340431dfa95ac4648e5d63022876091d83319180f45b, sacado del emulador; evidencia en `evidencia-rea-red-colgada-2026-12-22.json`) no trae ninguna fábrica de cliente propia: sus únicas clases nativas propias son las del rastreo (`…driver.rastreo`). Corre con el cliente sin límites.
3. [DOC] OkHttp guarda la conexión HTTP/2 en su reserva y la sigue usando mientras no falle. Sin latido ni tiempo de lectura, una conexión que quedó amarrada a un wifi que se perdió no falla: cada petición nueva se pone encima y espera. Cortar la petición desde JavaScript (los 30 s de la app) suelta la petición, no la conexión.
4. [DOC] Con la app detrás, React Native en Android detiene sus relojes de JavaScript (`JavaTimerManager.onHostPause`): el intento de cada 7 s de la fila de pasos no corre y los 30 s de la app tampoco.
5. [INF] Al volver Richard a su casa, el wifi volvió, la conexión vieja respondió o falló, y todo salió de golpe a las 04:05. No sabemos todavía si el celular tenía datos móviles; si no los tenía, el resultado es el mismo y el arreglo igual hace falta para todos los demás.

[NV] No se pudo repetir el wifi muerto en el emulador: el que está encendido es una imagen de la tienda sin permisos de administrador (sin `iptables`). La prueba de verdad es la carrera en Novi con el APK nuevo.

## Arreglo (rama fase-red-no-se-cuelga-22dic y la del mapa)

- `plugins/red-no-se-cuelga-android.js` (Divoox, Driver y Merchant): el cliente de red con latido cada 10 s, conectar 15 s, leer 40 s y escribir 60 s, y al cambiar la red del teléfono (wifi ↔ datos) suelta las conexiones viejas. Es lo que recomienda OkHttp y lo que usan las apps grandes de Android.
- La fila de pasos guardados sale también desde la tarea de ubicación de fondo (cada 15 s como mucho; un paso con foto espera a la app delante) y al volver la app al frente, en el momento.
- Candado: `apps/repartidor/src/redNoSeCuelga.test.ts` (rojo comprobado antes del plugin).

## Prueba de aceptación en Novi

Iniciar un viaje con el wifi de la casa, salir manejando con datos móviles: la ficha del conductor se mueve en el panel durante el viaje y «terminar» llega en segundos. Con la app detrás después de deslizar «terminar», el paso igual llega en menos de un minuto.
