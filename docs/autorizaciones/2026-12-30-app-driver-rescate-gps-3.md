# Autorización: app-driver · posición de rescate del GPS y contacto sin disfrazar

Módulo: app-driver
Tipo: emergencia
Autor: desarrollador, rama fase-driver-246-ubicacion
Ordenó: Richard (30 dic 2026), por la sesión que lleva la emergencia de ubicación
Cita: «Quiero que declares en estado de emergencia este problema y centrémonos en esto, solo en esto, a solucionarlo a profundidad»
Commit: c8483ef1ff21faa49d4b018cf4915e1179a40a91

## Qué se cambia

El motor nativo de ubicación de Driver Android, todos los países (candado C-RESCATE-GPS). Si Google no da una posición fresca se le pide una al GPS del teléfono; la suscripción sana ya no se quita en cada fallo; el teléfono dice que vive cuando su posición es vieja, sin rejuvenecerla; y reacciona cuando la red recupera la salida. En el servidor solo se amplía lo que acepta la bitácora de cortes, sin tablas ni columnas.

Un segundo commit de la misma rama corrige lo que devolvió Calidad: puntos distintos que se perdían, contacto con la ubicación apagada y edad medida con una hora que se puede mover.

## Por qué

Quedan cortes con el servicio vivo y con red cuya fuente de Google repite una posición vieja, y otros en wifi con la pantalla apagada donde ningún envío sale. Las cifras las tiene Gerencia (el repositorio es público).

## Riesgo y consecuencias

Es el motor por el que se ubica a todos los conductores con Android. Más gasto de batería solo en teléfonos sin posición: hasta quince segundos de GPS por pedido, espaciado si no sirve. Si la suscripción de Google se rompe sin decirlo, ahora se cambia a los dos minutos y no enseguida; mientras tanto el rescate cubre. El teléfono con la posición vieja sigue contando como vivo hasta seis horas; la versión anterior callaba si no llegaba ninguna lectura y la nueva sigue hablando. En el emulador Android con el GPS mudo ya se vio que el teléfono sigue hablando cada unos dos minutos y que con la ubicación apagada calla. Faltan más pruebas, que lleva otra sesión, y no se ha probado en un teléfono real.

## Cómo se vuelve atrás

Revertir el commit y subir una versión nueva de Driver. Lo del servidor puede quedarse: acepta lo viejo y lo nuevo.

## Respuesta del dueño

Contesta: jefe-operaciones

Contesto a pedido de la sesión que lleva la emergencia. La lista de módulos pone de dueño a tiendas-lanzamientos y de suplente a auditor-tiendas: esta respuesta no vale como la firma de ninguno de los dos.

Qué gana: el conductor con el GPS trabado o mudo deja de perder los viajes y de quedar desconectado; si Google repite una posición vieja se intenta una nueva con el GPS del teléfono, y lo pendiente sale cuando la red recupera la salida.

Qué puede romper: es el motor de ubicación de todos los conductores con Android. Lo principal es que, si no llega ninguna lectura, la 0.1.245 callaba y la nueva sigue hablando hasta seis horas. Ese conductor puede recibir ofertas desde un lugar donde ya no está (siempre después de los de posición fresca) y no recibe el aviso de que dejó de enviar ubicación, aunque el GPS esté dañado o lo apague un ahorro de batería con la pantalla apagada. La frase «igual que con la versión anterior», de arriba, no cubre ese caso. También gasta más batería sin posición, y una suscripción rota en silencio tarda hasta dos minutos en cambiarse.

¿Puede esperar a la 1.0?: no. Los conductores pierden la ubicación ahora y Richard declaró la emergencia. No me opongo, con tres condiciones: la verificación de la nube en verde antes de compilar para la tienda; las pruebas que faltan en el emulador sin fallo; y después de publicar, medir contra la 0.1.245 los cortes por hora conectada y las ofertas que vencen a conductores ubicados por contacto.
