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

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
