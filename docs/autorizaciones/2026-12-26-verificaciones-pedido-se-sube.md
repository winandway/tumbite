# Autorización para tocar Verificaciones: lo que se pide de nuevo se puede subir (C-PEDIDO-SE-SUBE)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Richard
Cita: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento… hacer un reset donde le quede faltando un documento y que lo suba… vamos a desatascarlos a todas las personas que tengan ese problema» (26 dic 2026, según lo pasó Control de Gerencia a esta sesión)
Commit: (los de la rama fase-pedido-de-nuevo-se-sube-26dic que traen este papel)

## Qué se cambia

Todos los países. La respuesta de «qué te falta» que lee la app del conductor suma lo que se le pidió de nuevo, con su vehículo y su motivo. La lista de papeles del vehículo enseña siempre esa fila por corregir. El aviso de algo del vehículo o del seguro deja de abrir el asistente de la cédula. La lectura automática no frena una foto que se pidió. El reloj, una sola vez por pedido, quita la pausa por plazo vencido de lo del vehículo y el seguro, renueva el plazo, lo anota en la auditoría y manda un aviso por persona.

## Por qué

Medición de Control en producción, 26 dic: de lo pedido del vehículo llegó 4 de 25; del seguro, 14 de 41; de la licencia, 19 de 19. Hay 33 personas con algo pedido y 11 en pausa. Esas personas no tenían cómo llegar al botón de subir.

## Riesgo y consecuencias

Quien vuelve a trabajar por el destrabe tenía el vehículo aprobado; lo pedido sigue pendiente y con plazo. No se aprueba ningún documento. No se toca la cédula, la cara, la licencia ni lo marcado «bloquear hasta que lo mande». Si la tarjeta fallara, el conductor vería el inicio de antes. Son seis personas en pausa por vehículo o seguro y, como mucho, 33 avisos.

## Cómo se vuelve atrás

Revertir los commits de la rama y publicar. Las pausas levantadas no vuelven solas: cada una está en la auditoría y, si no mandan lo pedido, el plazo nuevo las vuelve a poner.

## Respuesta del dueño

Contesta: revisor-calidad, dueño de «verificaciones» (26 dic 2026). Módulo en amarillo.
Qué gana: a quien se le pide de nuevo una foto o un papel de su vehículo o el seguro lo ve en el inicio y tiene camino para subirlo con la app ya instalada. Quien quedó en pausa por plazo vencido de eso, sin tener dónde subirlo, vuelve a trabajar y recibe plazo completo, con registro en la auditoría.
Qué puede romper: el inicio de todo conductor con un pedido abierto. En Driver 0.1.197 y 0.1.200, aun sin pausa, dirá «Todavía no puedes conectarte». El destrabe corre una sola vez sobre personas reales: un aviso mal escrito o a quien no tiene tarjeta (Gerente de Zona, sin vehículo) no se puede recoger. La lectura automática ya no frena una foto pedida, así que el equipo tiene que mirarlas.
¿Puede esperar a la 1.0?: No. Hay personas en pausa o sin camino para mandar lo que se les pide. Se hace ahora, pero no se publica hasta cerrar los puntos 1 y 2 de la revisión.

## Qué se corrigió después de esa respuesta (lo escribe el autor, no el dueño)

La revisión devolvió el commit `8039417adb4`. Los puntos 1 y 2, que frenaban, y del 3 al 7 se corrigieron en el commit siguiente de esta rama, cada uno con su prueba.

## Firma de Gerencia

Aprobado-por: Gerencia
Cambio: 91b174f4dad
Fecha: 26 dic 2026

Control leyó el cambio completo del servidor y midió en producción a quiénes alcanza el destrabe: ocho pedidos de seis personas, todas con vehículo e identidad aprobados, y ninguno marcado «bloquear hasta que lo mande». No se aprueba ningún documento ni se toca la cédula, la cara o la licencia. Vale con la nube completa en verde sobre la punta que suba. Lo que cambie el código después de ese commit vuelve a pedir firma.
