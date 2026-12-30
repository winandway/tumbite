# Autorización: app-driver · posición de rescate del GPS y contacto sin disfrazar

Módulo: app-driver
Tipo: emergencia
Autor: desarrollador, rama fase-driver-246-ubicacion
Ordenó: Richard (30 dic 2026), por la sesión que lleva la emergencia de ubicación
Cita: «Quiero que declares en estado de emergencia este problema y centrémonos en esto, solo en esto, a solucionarlo a profundidad»
Commit: 8e4d58d28dba5223a178496275fabd0ddf513a9a

## Qué se cambia

El motor nativo de ubicación de Driver Android, todos los países (candado C-RESCATE-GPS). Si Google no da una posición fresca se le pide una al GPS del teléfono; la suscripción sana ya no se quita en cada fallo; el teléfono dice que vive cuando su posición es vieja, sin rejuvenecerla; y reacciona cuando la red recupera la salida. En el servidor solo se amplía lo que acepta la bitácora de cortes, sin tablas ni columnas.

Un segundo commit de la misma rama corrige lo que devolvió Calidad: puntos distintos que se perdían, contacto con la ubicación apagada y edad medida con una hora que se puede mover.

## Por qué

Quedan cortes con el servicio vivo y con red cuya fuente de Google repite una posición vieja, y otros en wifi con la pantalla apagada donde ningún envío sale. Las cifras las tiene Gerencia (el repositorio es público).

## Riesgo y consecuencias

Es el motor por el que se ubica a todos los conductores con Android. Más gasto de batería solo en teléfonos sin posición: hasta quince segundos de GPS por pedido, espaciado si no sirve. Si la suscripción de Google se rompe sin decirlo, ahora se cambia a los dos minutos y no enseguida; mientras tanto el rescate cubre. Quien pase más de una hora sin una posición nueva deja de recibir viajes y se desconecta a las dos horas: hoy, con la versión anterior, aguanta seis. No se ha probado en ningún teléfono ni emulador: va antes de compilar para la tienda.

## Cómo se vuelve atrás

Revertir el commit y subir una versión nueva de Driver. Lo del servidor puede quedarse: acepta lo viejo y lo nuevo.

## Respuesta del dueño

Pendiente. No la firma el autor.
