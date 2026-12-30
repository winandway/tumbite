# Driver Android · Auditoría de ubicación del 28 de diciembre de 2026

**Envío detenido. A+B apagado temporalmente.** La 233 permanece publicada. La 234 queda apartada en la Mac. La salida prevista es una sola actualización después de corregir y repetir las pruebas. La revisión se centra en ubicación de Driver, Android, servidor, panel y seguimiento de viajes. La verificación automática general del proyecto terminó a las 23:06:55 de Venezuela. Las pruebas adicionales de ubicación revelaron fallos que impiden el envío. Esto no significa que se haya inspeccionado manualmente cada línea de todos los productos de Divoox.

## Resultado local del 28 de diciembre a las 23:55 de Venezuela

**Siete fallos de integración corregidos y dos viajes simulados completados.** Cambios en `4ba4fdb1f5a` de `fase-driver-version-b-28dic`, desde `c9d11738251`. Siguen apartados los archivos de tienda anteriores. Esta sesión no cambió la configuración remota, los permisos, el servidor ni la publicación.

### Qué se corrigió

- **Primer punto.** Si la primera posición se enviaba mientras Driver quedaba detrás de otra aplicación, el relevo se perdía. Ahora se vuelve a comprobar la elección al regresar, con la misma cuenta y sin viaje ni puntos pendientes.
- **Tres falsas recuperaciones.** Un salto, una ubicación simulada o una lectura que el servidor limitó por frecuencia ya no renuevan la señal. Hace falta confirmación de que el servidor guardó la posición.
- **Acción «Arreglar».** Con A+B vivo pide GPS a ese servicio. Con confirmación a los 2,2 s o 16 s, la pantalla podía recomendar reiniciar demasiado pronto. La espera ahora acaba al recibir confirmación o al alcanzar el límite del motor.
- **Dos fallos de cola.** La app podía mandar dos veces el mismo lote al coincidir dos vaciados, o descartar sus puntos al recibir un 200 ilegible. Se comparte un envío por proceso y se verifica la cantidad recibida.

Además se reprodujeron y corrigieron respuestas tardías durante el cambio de viaje y el cierre de sesión. La cola conserva el viaje de cada punto y separa los grupos al recuperar la comunicación. Los puntos antiguos sin identificador se mantienen sin asignar. Un rechazo de un viaje anterior ya no borra el siguiente. El bloqueo de red de Android impidió los dos intentos posteriores al cierre de sesión en un servidor local de la Mac. Al retirar la protección en una copia temporal, esa prueba falló.

### Comprobaciones locales

Los mismos 13 casos de auditoría pasaron de 6 aprobados y 7 fallidos a 13 aprobados. La batería conjunta pasó 3.667 pruebas en 445 archivos (1.499 de Driver y 2.168 del paquete compartido). Pasaron también tipos y estilo, 155 casos de reglas Kotlin y 79 de envío. Gradle compiló el módulo de Android con el puente de Expo. Se verificó que los 22 archivos guardados coincidían con los probados. Los casos de auditoría y las pruebas de los hallazgos nuevos están incorporados al código.

El emulador 5676 ejecutó Android API 36 con una aplicación de prueba sin permiso de Internet. Se cotejaron 25 archivos del servicio de Driver con los del ensayo. El GPS del emulador, el servicio y SQLite se ejecutaron en Android. Se simularon la ruta, la cuenta, la selección, los viajes y las respuestas del servidor. El puente de Expo y el transporte real se comprobaron aparte. El simulador confirma los puntos sin aplicar los filtros, la autenticación o los límites del servidor de Divoox.

- **Viaje corto, 20 de 20 controles.** Corte de 35,46 s, seis lecturas con la pantalla apagada. Recuperó los tres puntos guardados en orden y sin duplicados a los 21,06 s de volver la comunicación. La solicitud manual produjo GPS en 718 ms y confirmación en 764 ms. Al desconectar no hubo lecturas ni envíos durante los 24,12 s observados.
- **Viaje largo, 25 de 25 controles.** Terminó a las 23:54:31. Corte simulado de 192,72 s, movimiento con pantalla apagada. A los minutos 1, 2 y 3 había 6, 12 y 18 posiciones en disco. Al restablecer la comunicación había 19. A los 16,73 s llegaron esas 19 en orden y una sola vez, junto a dos nuevas. El sensor notificó un único corte atribuido a internet **al recuperar la comunicación**. Hubo unos 220,4 s entre dos confirmaciones, un intervalo que incluye el tiempo de reintento. No se emitió una alerta en vivo al minuto tres. Las dos colas quedaron vacías. Tras desconectar y simular otros dos movimientos, no hubo nuevas lecturas ni envíos durante 24,50 s.
- **Control de la prueba.** Al alterar copias de los registros con una causa errónea, un informe ausente, otro viaje, un punto perdido o una entrega después de desconectar, la comprobación rechazó los cinco casos. Se volvieron a calcular ambos resultados con los registros archivados.

Las evidencias locales están en `apks-pruebas/auditoria-28dic-234/pruebas/correccion/`, excluidas de Git. En `viaje/` se conservan las capturas y los archivos del laboratorio. Para reproducir los resultados en esa carpeta, ejecutar `python3 comprobar.py ensayo02.log` y `python3 comprobar03.py ensayo03.log`. Las copias de guiones antiguos de la auditoría se archivaron como texto para distinguirlas de las pruebas activas del repositorio.

### Alcance y coordinación

- Aún falta la prueba con la aplicación Driver completa que se vaya a distribuir y con Tecno, Xiaomi e Infinix físicos. La prueba con el reloj de la pantalla fue automática. No se midió una reducción de cortes en teléfonos reales.
- El nuevo control de la cola evita envíos simultáneos en el mismo proceso. Si el servidor procesa un lote y se pierde la respuesta, puede volver a sumar la distancia al reintentar. Este cambio local de Driver no corrige ese caso del servidor. Tampoco se ha validado el período anterior a la primera posición aceptada.
- Se revisó por separado el plan de «Llegué» en `afeee17ae27` y los archivos de Driver en `6677a389819`. No se superponen los archivos modificados en Driver. No se fusionaron las ramas. Antes de integrarlas, comprobar 232 y 233, GPS reciente y antiguo, pantalla apagada, pérdida de red y llegada de puntos pendientes. El historial recuperado no debe validar una espera actual ni provocar un cobro o cierre por silencio. Probar inicio y cierre simultáneos en entorno aislado.
- Para repetir la comparación, utilizar una copia aislada de `c9d11738251` como referencia. No instalar la 234 apartada para validar estas correcciones ni cambiar el selector de producción.

## Historial previo a la corrección local

### Qué quedó activo

Horas de Venezuela. Google Play recibió la 233 a las 22:01 y mostró el lanzamiento a las 21:10 de la computadora, equivalentes a las 22:10 de Venezuela. Al actualizar la consola se comprobó que la 233 estaba disponible para el segmento de producción de 178 países o regiones. No había otra versión en revisión ni cambios pendientes de envío. La disponibilidad individual depende del dispositivo. No se comprobó qué motor ejecutó Google.

El selector se activó **después del lanzamiento**, a las 22:16:08, con todas las zonas y sin distinción para revisores. Quedó en el registro de auditoría. A las 22:33:32, con autorización de Richard, se cambió únicamente el modo a `apagado` y se preservaron las zonas. También quedó registrado. Las lecturas de las 22:33:50 y las 22:41:30 confirmaron el apagado. Al abrir o reconectar sin viaje y con la cola vacía, Driver puede volver al motor anterior. Se comprobó en pruebas que el cambio no interrumpe el viaje ni descarta la cola. No hay confirmación individual de la transición en todos los teléfonos. No reactivar durante la auditoría.

## Comprobación con las ventanas de Android abiertas

La primera prueba de la 233 utilizó el emulador Android sin mostrar su ventana en la Mac. El teléfono virtual estaba encendido. Entre las 22:22:05 y las 22:24:25 de Venezuela la pantalla simulada estuvo apagada. Se confirmaron respuestas del servidor a las 22:23:04 y a las 22:23:54. Después de encenderla se vio el aviso de falta de seguimiento. Se conservan las capturas y el resumen de tiempos en la carpeta local de pruebas de la 233.

A las 22:55 se volvió a abrir ese mismo Android 36, número 5674, con ventana. Se comprobó la versión 0.1.233, la pantalla de inicio de Driver y que la app seguía desconectada de pedidos. Los permisos de ubicación precisa y en segundo plano estaban concedidos. No se activó el servicio adicional de precisión de Google ni se volvió a conectar al conductor.

Entre las 22:58 y las 22:59 se probó la 0.1.234 en otro Android 36 independiente, número 5676. Se usó un APK universal generado desde el AAB apartado y firmado para prueba local. Android confirmó que estaba en modo avión, sin red activa. Abrió desde cero en 2,896 segundos según Android. Se eligió español, se apagó la pantalla y se encendió de nuevo. El mismo proceso volvió a la pantalla de entrada sin servicios de Driver activos. No se usaron cuentas ni se probó el motor de la 234 durante un viaje. No se ha probado la distribución de Google Play para esta candidata. A las 23:07 se confirmó que ambos emuladores tenían Driver en primer plano, sin servicios activos de la app. Las capturas de la 234 y las huellas del paquete quedaron en `apks-pruebas/auditoria-28dic-234/pruebas/driver234/`.

## Qué se reprodujo

- **Paquete de la 233 en el emulador 5674.** En dos conexiones normales arrancó Expo. Al volver a abrir sin una lectura reciente se eligió A+B a las 22:21:40. Hubo cuatro respuestas satisfactorias, dos con la pantalla apagada durante una prueba de 140 segundos. Se verificó el avance de la hora de posición en Divoox. Apareció el aviso de que Driver no podía seguir la ubicación. Al desconectar a las 22:25:52 se detuvo el servicio. La siguiente conexión volvió a Expo. No se hicieron viajes ni cobros.
- **Candidato local.** El cambio `d76ba01d7e7` corrige el relevo tras una primera lectura simultánea con la app abierta. El cambio `93cefa7beff` hace que el aviso consulte el servicio y el último envío del motor activo. Ambos cuentan con regresiones reproducidas antes del cambio. El archivo compilado desde `0eb785ae90e` se validó localmente con la misma firma de subida, 41 permisos idénticos a la 233 y selección por el servidor. Se probó su arranque en el segundo emulador. No se instaló en un teléfono físico ni se envió a Google.
- **Privacidad y continuidad.** Con transporte simulado se reprodujeron dos respuestas tardías en el código de la 233 y la candidata. Tras cerrar sesión y limpiar la cola pudo empezar una petición de envío de puntos previos. No fue una nueva lectura de GPS ni se demostró recepción por un servidor real. Si el viaje empezó durante una petición de cuando el conductor estaba libre, su respuesta de desconexión pudo apagar el seguimiento del viaje. Revisar `Envio.kt` 214–265 y 337–347 y `ServicioRastreo.kt` 139–169. Revalidar sesión, conductor, modo y viaje al salir y al aplicar la respuesta.
- **Recorrido duplicado.** Sobre el código de servidor `be4004cf73f` en una base temporal en memoria, repetir un lote aumentó el recorrido de 222 a 444 metros en un viaje activo y de 6.942 a 13.884 en uno terminado. El emisor nativo reenvía si se pierde la respuesta. En Expo dos vaciados simultáneos enviaron el mismo lote dos veces. El ajuste debe proteger ambos caminos y evitar que el servidor sume dos veces. No se probó un cobro duplicado. Revisar `rutas/operacion.ts` 2430–2437 y 2552–2593.
- **Pérdida de contexto.** Un viaje terminado con puntos pendientes produjo una notificación de viaje perdido y un lote sin identificador de viaje en la simulación nativa. Una respuesta vacía produjo el mismo resultado. Se debe distinguir cierre, reasignación y respuesta inválida. En Expo una respuesta 200 ilegible dejó la cola vacía. Revisar `Envio.kt` 226–244 y `ubicacionFondo.ts` 546–585.
- **Lecturas y avisos.** En el código de la candidata, si el primer envío termina detrás de otra app, volver al frente no retoma el cambio en la prueba. El botón «Arreglar» no fuerza un punto cuando A+B ya está vivo. Expo actualizó su reloj ante respuestas que expresamente descartaban el punto por salto, simulación o límite de frecuencia. El acuse de posición debe depender del guardado.
- **Estadísticas.** El sensor omitió 240 segundos hasta el primer punto aceptado y sí detectó 185 segundos entre dos guardados. El servidor pudo guardar cuatro posiciones mientras el resumen de sesión decía cero. A los ocho minutos desde la última posición, el panel indicaba «sin señal» y el despacho todavía creó una oferta. Los contadores y el rótulo por sí solos no prueban pérdida de pedidos. Separar primera señal, intervalos entre señales, actividad de la sesión y ofertas efectivas.

## Evidencias y alcance

Pruebas adicionales en copias aisladas del código, con reloj, red y usuarios simulados. Seis de trece casos de integración de la candidata pasaron y siete fallaron. En la 233 pasaron cinco y fallaron ocho. Son casos escogidos para revelar condiciones límite. No son porcentajes de conductores afectados. Los tres controles específicos del apagado pasaron en ambas versiones. La batería existente de Driver pasó 1.448 pruebas y el módulo Kotlin pasó 221. Los resultados de la auditoría adicional prevalecen para la decisión de salida.

La carpeta local ignorada por Git `apks-pruebas/auditoria-28dic-234/pruebas/` conserva los casos y los resultados de Android, servidor y panel. El archivo de prueba se apartó como `driver-234-NO-ENVIAR.aab` con SHA-256 `477d51149e6b3e328309bec7a10b594f8aaf4486a0d9b63d22bfa1d73032b97e`. Se restauró el AAB anterior y se comprobó su huella. No se cambió la tienda durante la auditoría.

## Dictamen independiente

**Calidad devolvió la candidata.** Las pruebas específicas de respuestas tardías y reenvío bastan para detenerla. La comprobación general comenzó sobre `93cefa7beff`. Hasta `0eb785ae90e` solo cambió la documentación. Las pruebas que reprodujeron los fallos están en la carpeta de evidencias local, fuera del conjunto habitual. Incorporarlas al proyecto al corregir cada defecto.

El 28 de diciembre a las 23:06:55 de Venezuela, `npm run verify` terminó con código 0. Pasaron tipos, estilo, 16.922 pruebas de la batería habitual, las compilaciones locales y la revisión habitual de dependencias con una excepción vigente. Se omitieron tres pruebas. La cobertura de líneas de las áreas medidas fue del 87,76 %. No es una medición de cobertura de Driver. La compilación de servicios de tiempo real se ejecutó en simulación. No se hizo ningún despliegue. El resultado del escaneo de secretos de los cambios fue limpio.

La revisión complementaria de dependencias de Driver y sus módulos marcó 19 paquetes, uno de gravedad crítica, nueve de gravedad alta y nueve de gravedad moderada. Al comparar las rutas exactas con el mapa del paquete Android generado en la Mac, apareció `decode-uri-component@0.2.2`. El paquete marcado como crítico, `cross-spawn`, no apareció en ese mapa. La copia de `zod` incluida era la 4.6.7, distinta de la que generó la alerta dentro de Expo. Comprobar también la compatibilidad declarada de `react-native-worklets@0.13.0`. Estos hallazgos requieren revisión separada. No establecen la causa de los cortes de ubicación. Ninguna dependencia se modificó durante la auditoría.

## Pendientes después del ensayo local

1. Impedir el recuento repetido en el servidor si se pierde la respuesta de un lote ya procesado. Comprobar el recorrido de un viaje activo y uno terminado con los mismos puntos dos veces. Revisar las dependencias indicadas en el dictamen anterior.
2. Verificar la espera hasta la primera posición y los contadores de la sesión. Repetir la comprobación del aviso y «Arreglar» con la interfaz de Driver y condiciones reales de señal.
3. Repetir la verificación completa y el ciclo de prueba en el emulador con el archivo exacto que vaya a distribuirse. Medir también Tecno, Xiaomi e Infinix físicos antes de afirmar que los cortes mejoraron. No se puede inferir esa mejora de una prueba en la Mac.
4. Una vez resueltos los fallos, comprobar cuenta, permisos y la misma configuración para revisión y usuarios. Obtener el dictamen sobre el paquete exacto antes del único envío. Reservar un número de compilación no equivale a publicar.
