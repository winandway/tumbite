# Camila · Segunda revisión de Gerencia General

Módulo: camila
Tipo: normal
Autor: sesión de desarrollo de segunda revisión
Ordenó: Richard
Cita: «Cuando ella no pueda resolver un caso, que te lo pase a ti, revises el código y los datos reales y respondas por correo como Gerencia General de Divoox. Haz las pruebas y push.»
Commit: 3a2a3669ac377c5e1ddf619fdc2d3858e2aeaeec

## Qué se cambia

En correo.ts se ofrece intentoUnico solo a segundaRevision.ts para que un correo sin confirmación no se repita por otro transporte. Se reserva una respuesta por pregunta y el remitente de soporte mantiene la dirección del hilo.

## Por qué

El 23 de diciembre había cinco casos abiertos. Antes de publicar, tres pruebas reprodujeron dos intentos ante la pérdida de confirmación o al unirse las fichas de una persona.

## Riesgo y consecuencias

La persona podría recibir dos respuestas o quedarse esperando. El caso sigue abierto ante un fallo de entrega y la revisión deja constancia para conciliación. Ningún otro envío cambia su política de reintento. No se mueven fondos.

## Cómo se vuelve atrás

Pausar la automatización de Gerencia de inmediato. Revertir juntos los cambios 3a2a3669ac y 22d714ae4ed, conservar la tabla sin borrar datos y verificar el tren antes de publicar. El tiempo depende de la verificación completa.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Una pregunta queda reservada aunque dos casos de la misma persona la compartan. El envío de Gerencia se intenta una sola vez. Verifiqué las 14 pruebas locales con correo simulado.
Qué puede romper: Si se pierde la confirmación, la persona podría quedar esperando. La entrega incierta queda registrada para conciliación y el caso sigue abierto. Los demás correos conservan su política actual.
¿Puede esperar a la 1.0?: No. Hay casos de soporte abiertos y se reprodujeron envíos duplicados al intentar atenderlos con la nueva revisión. Se necesita esta protección antes de activar la segunda respuesta.
