# Autorización para tocar Verificaciones: una foto por repetir siempre tiene su pedido abierto (C-REPETIR-CON-PEDIDO)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Richard
Cita: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento… vamos a desatascarlos a todas las personas que tengan ese problema» (26 dic 2026, según lo pasó Control de Gerencia a esta sesión; Control pidió esta parte el 27 dic)
Commit: (los de la rama fase-foto-por-repetir-con-pedido-27dic que traen este papel)

## Qué se cambia

Todos los países, solo servidor. La subida de una foto cierra lo que ya estaba pedido, no lo que la revisión automática pida al mirarla. Lo pedido desde el expediente también deja su pedido abierto, menos cuando se pide solo el reverso. El reloj le abre el pedido a quien ya estaba «por repetir» sin uno.

## Por qué

Doce personas tienen el seguro por repetir y nadie se los recuerda: el recordatorio y la tarjeta salen del pedido abierto, y la misma subida lo cerraba.

## Riesgo y consecuencias

A esas personas les empieza a llegar el recordatorio de siempre, dos días después de publicar y cada tres días durante un mes. Todo va a nombre del robot: nadie queda en pausa, ni al vencer. No se aprueba ni se rechaza nada. El reloj abre hasta veinticinco pedidos por hora, uno por foto. Tener el pedido abierto no quita viajes: el reparto no lo lee, y hay una prueba que recibe y acepta uno.

## Cómo se vuelve atrás

Se revierte el commit. Los pedidos ya abiertos se cierran solos al llegar la foto o cuando el equipo la da por buena, y no pausan a nadie.

## Respuesta del dueño

Contesta: revisor-calidad, dueño de «verificaciones» (27 dic 2026). APROBADO sobre `75db5dae943`, después de devolverlo una vez.

Qué gana: quien tiene una foto por repetir sin pedido vuelve a tener su pedido, su tarjeta y su recordatorio, y la subida ya no cierra lo que la revisión automática acaba de pedir. Se destraba sin escribir a mano en la base.

Qué puede romper: a esas personas les aparece la tarjeta y después el recordatorio. No quita viajes ni pausa a nadie. Quedan sin recordatorio el reverso pedido solo y el frente cuando llega únicamente el reverso.

¿Puede esperar a la 1.0?: no. Hay doce personas, medidas por Control, a las que nadie les está recordando lo que falta.

Queda pendiente: la verificación completa en la nube y, tras publicar, comprobar en producción que se abrieron los doce pedidos.

Firma de Gerencia (Control, 27 dic 2026), sobre `428f2913821`: «leí el cambio de servidor de 1881ca81472 a 428f2913821 y lo FIRMO […] Me convence que se abra una sola vez por foto, a nombre del robot, sin pausar a nadie, con lote de 25 y su costo de escrituras declarado.» Va en un tren posterior a Camiones.

## Después de esa firma: unión con Camiones y lecturas del reloj

El tren devolvió la rama porque la vuelta del reloj leía de más. Gerencia puso las dos firmas en pausa y pidió bajar lo que se lee, sin subir ese tope y con el mismo resultado. Rama: fase-documentos-pedidos-sobre-camiones-27dic.

Contesta: revisor-calidad, dueño de «verificaciones» (27 dic 2026). APROBADO sobre `9bb5d8cd1c0`, después de devolver la consulta una vez. Cubre la entrega completa: documentos pedidos de nuevo, foto por repetir con su pedido, la unión con Camiones y las lecturas del reloj.

Qué gana: lo que se pide de nuevo se puede mandar y llega a la cola del equipo. Quien tenía una foto por repetir sin pedido vuelve a tener su tarjeta y su recordatorio. Se conservan los permisos de camión, y reponer pedidos lee mucho menos con el mismo resultado.

Qué puede romper: a quien se le reponga el pedido le aparece la tarjeta y luego el recordatorio, sin pausa y sin quitar viajes. La vuelta del reloj queda a 5 filas de su tope en el peor caso medido; la próxima lectura que se sume lo pone en rojo.

Queda pendiente: la verificación completa en la nube, la firma nueva de Gerencia y, tras publicar, comprobar en producción que se abrieron los doce pedidos.

Firma de Gerencia (Control, 27 dic 2026), sobre `a9f84a261e5`: «FIRMO […] Las firmas en pausa de 1881ca81472 y 428f2913821 quedan reemplazadas por esta. […] acepto el timbre en 66 y la bandeja en 1.100. […] El del reloj no se sube.» Condiciones: detrás de Camiones y con la nube completa en verde; si al unir hay conflicto en el código o cambia una consulta, vuelve al revisor y a Gerencia.
