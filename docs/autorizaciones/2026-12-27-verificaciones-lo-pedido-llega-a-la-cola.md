# Autorización para tocar Verificaciones: lo que se pidió de nuevo y ya llegó, el equipo lo ve (C-PEDIDO-SE-SUBE)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Richard
Cita: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento… vamos a desatascarlos a todas las personas que tengan ese problema» (26 dic 2026, según lo pasó Control de Gerencia a esta sesión; Control pidió esta mitad el 27 dic)
Commit: (los de la rama fase-pedido-en-pausa-abre-27dic que traen este papel)

## Qué se cambia

Todos los países, servidor y panel. Toda foto pedida de nuevo que llega entra en «Documentos por revisar» (o en «Cuentas nuevas»), con «Aprobar» y «Pedir de nuevo», sin quitar lo aprobado. La identidad rechazada se envía sola cuando llegó todo lo que se le pidió.

## Por qué

Con lo de antes aprobado, la foto llegaba y nadie se enteraba. Con la identidad rechazada, la persona mandaba lo pedido y se quedaba sin enviar.

## Riesgo y consecuencias

La bandeja puede crecer el primer día con fotos que ya habían llegado. Nadie pierde una aprobación. El reloj envía a revisión hasta diez identidades por hora. No abre plazos ni pausas. Al aprobar una licencia o un seguro nuevos, el papel viejo queda «reemplazado».

## Cómo se vuelve atrás

Revertir el commit y publicar. Quedan los pedidos ya cerrados que anotó el reloj, que no pausan a nadie.

## Respuesta del dueño

(pendiente)
