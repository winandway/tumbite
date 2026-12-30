# Driver en wifi con la pantalla apagada: el GPS lee y ningún envío sale

Fecha: 30 de diciembre de 2026. Todos los países · Driver Android. Acompaña a C-RESCATE-GPS.

## Lo que se vio

[MEDIDO] Cortes largos con el servicio en primer plano, muchas lecturas buenas del GPS y todos los envíos
fallando por conexión, en wifi y con la pantalla apagada. La mayoría de esos teléfonos no tenía la exención de
batería, pero hay casos con exención. Es una correlación, no una causa. Las cifras las tiene Gerencia.

## Lo que dice Android

- [DOC] En reposo profundo (Doze) se suspende la red de las apps y se ignoran los candados de energía.
  <https://developer.android.com/training/monitoring-device-state/doze-standby>
- [DOC] La tabla de límites de energía pone «sin restricción» de red a una app con servicio en primer plano.
  En los grupos «raro» y «restringido» la red queda cerrada.
  <https://developer.android.com/topic/performance/power/power-details>
- [DOC] AOSP 13 y 14, `NetworkPolicyManager.isProcStateAllowedWhileIdleOrPowerSaveMode`: en reposo o ahorro
  pasa la red del proceso con estado de servicio en primer plano o mejor.
- [DOC] `getActiveNetwork()` devuelve nulo también cuando la red está **bloqueada para la app**. Nuestro «no
  hay red» podía ser wifi conectado y cerrado para Driver.
  <https://developer.android.com/reference/android/net/ConnectivityManager>
- [DOC] `onBlockedStatusChanged` (Android 10) avisa del bloqueo y del desbloqueo. `NET_CAPABILITY_VALIDATED`
  dice si la red llega de verdad a internet.
- [DOC] `reportNetworkConnectivity(red, false)` hace que Android vuelva a probar la red. En AOSP 14 pide solo
  los permisos que Driver ya tiene y no hace nada si la red está bloqueada para la app.
- [DOC] `WifiManager.WifiLock`: `FULL` no tiene efecto desde Android 10; `HIGH_PERF` quedó obsoleto en
  Android 14 y pasa a `LOW_LATENCY`, que solo actúa con la app al frente y la pantalla encendida.
  <https://developer.android.com/reference/android/net/wifi/WifiManager>
- [DOC] `requestNetwork` para levantar los datos junto al wifi pide `CHANGE_NETWORK_STATE`, que Driver no tiene.

## Lo que se construyó

Solo lo que la documentación respalda, sin permisos ni gasto continuo: escuchar cuándo la misma red recupera
la salida o deja de estar bloqueada; avisar a Android tras tres envíos seguidos sin respuesta; y apuntar en
cada corte cuál de los dos casos era. Las conexiones viejas ya se soltaban tras **cada** fallo
(`TransporteOkHttp.renovarRed`), no solo al volver la red: unos sockets viejos no explican estos cortes.

## Hipótesis abiertas y la prueba que las decide

| Hipótesis [INF]                                                                                | Qué la confirmaría                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1. Android o el fabricante le bloquea la red a Driver aunque su servicio esté en primer plano | Cortes con `durante.bloqueada` alto. En un teléfono de esa marca: `dumpsys deviceidle force-idle`, y mirar en `dumpsys netpolicy` y `dumpsys activity processes` si el proceso conserva el estado de servicio en primer plano |
| H2. El wifi se queda conectado y sin salida (portal, router caído, señal mala)                 | Cortes con `durante.sinSalida` alto y `redBloqueada` falso. Prueba: quitarle internet al router sin apagar el wifi                                                                                                            |
| H3. El fabricante duerme la antena de wifi sin decirlo a Android                               | `sinRed` alto con `sinSalida` y `bloqueada` en cero. Mismo teléfono con y sin candado de wifi; solo entonces se piensa en `WifiLock`, sabiendo que en Android 14 casi no actúa                                                |
| H4. Un wifi muerto retiene la conexión teniendo datos                                          | H2 confirmada y, después del aviso a Android, la red sigue siendo wifi. Solo entonces vale pedir `CHANGE_NETWORK_STATE` y pasarlo por el auditor de tiendas                                                                   |

La exención directa de batería no se pide: el paquete de la tienda va con `DIVOOX_CUADRO_BATERIA=0`.

## Prueba en emulador, pendiente

Contra el sitio de pruebas. Bloqueo solo de Driver: `cmd connectivity set-chain3-enabled true` y
`cmd connectivity set-package-networking-enabled false <paquete>`. Reposo: `dumpsys battery unplug`,
`dumpsys deviceidle force-idle` y, al terminar, `dumpsys deviceidle unforce` y `dumpsys battery reset`.
