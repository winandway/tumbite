# Camila y el seguimiento técnico de Driver

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila
Ordenó: Richard
Cita: «Te autorizo a implementar las cinco fases en piloto automático, hacer push y comprobar que todo funcione sin utilizar mi número personal ni generar spam.»
Commit: 4cec1ba8b392534409b314a30789a43b4313f6a6

## Qué se cambia

Solo el chat oficial, con permiso técnico ligado al teléfono vigente, horarios, reserva compartida e historial por persona. Usa el aprendizaje validado en Docs para nuevas formulaciones y suspende alertas reportadas. Ver C-TRABADAS-AUTO.

## Por qué

El botón abría el WhatsApp del operador. La inactividad y las ofertas vencidas no demuestran por sí solas un bloqueo. Se reprodujeron en pruebas aisladas un envío al número anterior y una fila que impedía atender al candidato 41.

## Riesgo y consecuencias

Un aviso indebido puede molestar al conductor y exponer datos. La falta de evidencia frena los envíos. Los casos que requieren una decisión siguen visibles y la inactividad se observa. No se envían campañas ni se mueven fondos.

## Cómo se vuelve atrás

Apagar avisos automáticos en Cuentas trabadas de inmediato y conservar reservas e historial. Corregir o revertir el cambio en un tren verificado manteniendo desactivado el envío y sin recuperar el enlace personal. La publicación depende de verify.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Se evita abrir el número personal del operador. El permiso queda ligado al teléfono verificado, se respetan las exclusiones por servicio y zona y la fila rota para alcanzar candidatos posteriores.
Qué puede romper: Una ficha antigua o un cambio de teléfono podría dirigir un aviso a otra persona. Vigilar reservas, bajas y entregas. Comprobar que las plantillas aprobadas en Meta correspondan a los textos actuales antes de contar con ellas.
¿Puede esperar a la 1.0?: No. El contacto personal y los avisos basados solo en inactividad ya afectan al seguimiento vigente.

APROBADO para el tren de verificación. Revisé 5e3f5bca6b3d6d0f6f487f316e752e13b0b9760f. Pasaron 79 pruebas independientes de seguimiento, WhatsApp entrante e inteligencia con servicios simulados. La integración requiere la verificación general en verde.

Revisión adicional APROBADA para el tren. El cambio 4cec1ba8b392534409b314a30789a43b4313f6a6 agrega las traducciones del identificador inválido y de la espera de respuesta del conductor. Pasaron las cuatro pruebas de mensajes en inglés.
