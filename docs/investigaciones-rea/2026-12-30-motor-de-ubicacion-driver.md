# Motor de ubicación de Driver (Android) · 30 dic 2026

Todos los países · Driver Android. Etiquetas: [DOC] documentación, [OBS] observado, [INF] inferencia, [NV] no verificable.

## Pregunta

Por qué la ubicación deja de llegar con Driver conectado, cómo lo resuelven los grandes y qué conviene: arreglar lo nuestro, usar código abierto o comprar un módulo.

## Hallazgos

- [OBS] En nuestros registros, casi todos los cortes ocurren con el servicio en primer plano vivo, en todas las marcas. No es un fallo de una marca ni de un teléfono.
- [OBS] En el motor de siempre (expo-location con expo-task-manager) cada lectura pasa por un trabajo de JobScheduler y luego por JavaScript. Hay reportes abiertos de lo mismo en Expo: https://github.com/expo/expo/issues/54450 y https://github.com/expo/expo/issues/50060
- [DOC] Android 16 aplica cuotas de ejecución también a los trabajos que corren junto a un servicio en primer plano: https://developer.android.com/about/versions/16/behavior-changes-all
- [INF] Causa probable: Android niega o atrasa ese trabajo y la librería ignora el rechazo. No está demostrada corte por corte.
- [DOC] Un servicio en primer plano no se puede arrancar siempre desde atrás: https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
- [DOC] Hay fabricantes que cierran apps por su cuenta (Xiaomi, Tecno, Huawei): https://dontkillmyapp.com
- [OBS] Las fichas públicas de Uber Driver, inDrive y Ridery también tienen opiniones de conductores que se quejan de desconexiones. [NV] Cómo funcionan por dentro: no se analizan apps de terceros.

## Opciones

| Opción                | A favor                                                       | En contra                                                              |
| --------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Motor propio (Kotlin) | Lectura, cola en disco y envío sin JobScheduler ni JavaScript | Lo mantenemos nosotros                                                 |
| Traccar Client SDK    | Código abierto, licencia Apache 2.0                           | Habría que adaptar sesión, viaje y relevo                              |
| Transistorsoft        | Muy probado; se puede probar gratis en depuración             | De pago por app; no evita los cierres del fabricante, como nadie puede |

## Decisión

Motor propio, para todos y sin interruptores (C-MOTOR-UNICO). Si al medir con todos los conductores no baja la desconexión, se prueba Transistorsoft en depuración antes de decidir la compra.

## Pruebas de aceptación (emulador Android 16, sitio de pruebas)

| Prueba                                       | Motor nuevo                                | Motor de siempre |
| -------------------------------------------- | ------------------------------------------ | ---------------- |
| 28 s sin internet en viaje: tiempo en volver | unos 3 s                                   | 85 a 113 s       |
| Teléfono reiniciado sin abrir Driver         | menos de 30 s                              | no medido        |
| App rota a la fuerza en viaje                | unos 4 s                                   | no medido        |
| Reposo profundo                              | envía cada ~90 s                           | no medido        |
| De la versión vieja a la nueva, conectado    | toma el mando al abrir Driver, en unos 2 s | —                |

## Límites

Sin medir en teléfonos reales de cada marca al escribirlo. Quien actualiza y no abre Driver sigue con el motor de siempre hasta abrirla.
