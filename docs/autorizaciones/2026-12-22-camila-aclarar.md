# Camila · Aclaraciones en soporte

Módulo: camila
Tipo: normal
Autor: Desarrollo de soporte Divoox
Ordenó: Richard
Cita: «Si alguien reporta que tiene un problema pero no dice cuál problema es, entonces ahí nos toca qué preguntar, qué tipo de problema tiene.»
Commit: dee6e0d1d00b77084cc9e05d9da2b341ac5d9b66

## Qué se cambia

Se aclaran consultas breves, se orienta sobre navegación pública y se evita tomar un registro duplicado por interés comercial. En tickets solo se aclara automáticamente el soporte sin asignación, pedido, operación o adjunto. Una aclaración no habilita cierre.

## Por qué

Los mensajes incompletos podían recibir instrucciones irrelevantes o quedar sin respuesta. Las pruebas de modelo usan ahora una pregunta específica de mapa para preservar sus comprobaciones y se prueba aparte la consulta vaga.

## Riesgo y consecuencias

Un hilo antiguo puede recibir un correo de aclaración. Se controla el último mensaje y no se reenvía la pregunta. Un mensaje sensible conserva su ruta. Las consultas no añaden diagnóstico de perfil.

## Cómo se vuelve atrás

Pausar el motor de pendientes en Aprendizaje y corregir las reglas de chat a través de la verificación habitual. La pausa de pendientes no detiene el chat.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Ante un mensaje incompleto Camila pide el dato que falta y puede orientar si la persona precisa el problema. Distingue un registro duplicado de una consulta comercial.
Qué puede romper: Una clasificación equivocada podría enviar una pregunta innecesaria o retrasar la atención humana. Vigilar los tickets sin respuesta y los fallos de entrega.
¿Puede esperar a la 1.0?: No. Hay consultas actuales que reciben indicaciones ajenas al problema o quedan pendientes sin la pregunta necesaria para atenderlas.

APROBADO para el tren de verificación. Revisé dee6e0d1d00b77084cc9e05d9da2b341ac5d9b66 y pasaron 217 pruebas independientes de chat, tono, fallos y tickets. Comprobé que la aclaración del ticket no se repite y que confirmar una pregunta no lo cierra. La integración requiere la verificación general en verde.
