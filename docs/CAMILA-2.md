# Camila 2.0 · Operación y comprobación

## Qué aprende

El equipo abre Camila · Soporte → Aprendizaje. La primera pasada lee en paralelo lógico el historial local de mensajes y tickets de la base atendida por el reloj. Cada vuelta toma como máximo 350 filas de cada fuente y escribe un avance condicionado a que otra vuelta no lo haya cambiado. Al terminar espera una hora antes de volver a evaluar el historial, incluidas correcciones y bajas. Las conversaciones con negativa explícita se excluyen del análisis automático cuando el perfil puede vincularse. No se envían a un modelo externo para construir el índice.

    Pregunta → respuesta del equipo → siguiente mensaje del usuario
                         ↓                          ↓
                guía pública posible          ¿confirmó o falló?
                         ↓                          ↓
                borrador para revisar        evidencia por cuenta
                                                     ↓
                                   piloto → uso → nuevo resultado

Solo se comparan mensajes consecutivos en el mismo canal e hilo dentro de 48 horas. Las propuestas de Docs contienen preguntas y pasos públicos en español e inglés. Su aparición indica coincidencia con una guía, no resolución. Se preparan hasta seis por pasada, sin modificar decisiones previas. La lista semanal anterior se conserva. Antes de aprobar una respuesta manual, eliminar datos personales y cualquier instrucción específica de una cuenta.

La evidencia automática requiere tres cuentas distintas con confirmación expresa de una intervención humana que apunte a la misma solución permitida. Los identificadores se reducen a tres casillas numéricas por asociación. Una colisión puede retrasar la habilitación. El texto del usuario y del agente no se copian al índice. Se reconocen nueve familias de consultas de bajo riesgo y acciones concretas o enlaces oficiales. Un reporte, fallo o conflicto bloquea la recomendación durante la reevaluación. Un agradecimiento, cierre, silencio o respuesta de Camila no aporta votos. Es recuperación de soluciones desde Docs, sin reentrenar el modelo ni crear hechos nuevos.

## Modos y control

El primer análisis completo pasa a Piloto salvo cambio manual. La selección estable utiliza aproximadamente el 10 % de los identificadores elegibles para las respuestas aprendidas. Los controles de seguimiento de tickets, ausencias y confirmación por solicitud se habilitan en piloto para toda la base. La ampliación de respuestas al modo Activo es manual, requiere pasar por piloto y el permiso de configuración de soporte con alcance total. Observación continúa midiendo y preparando propuestas. Pausa detiene el proceso nuevo sin apagar el soporte anterior. A las 48 horas sin completar una pasada, las recomendaciones caducan y la salud de Camila marca atraso.

En piloto y activo se pide confirmar el resultado dentro de la misma respuesta del equipo cuando se reconoce una guía breve para una cuenta vinculada y sin otra pregunta. No se inicia una conversación adicional. Las negativas registradas en la verificación también excluyen el historial asociado.

## Atención

- En cada conversación el personal con alcance total ve los tickets abiertos vinculados a la cuenta, documentos pendientes y el seguimiento del conductor. Un enlace vigente no garantiza que el correo se haya entregado.
- En el chat de la web o app con sesión, «Reenvíame el correo de confirmación» solicita un enlace solo a esa cuenta. Espera mínima de diez minutos y hasta cuatro confirmaciones en 24 horas por este recorrido, contando las ya emitidas. Nadie obtiene el estado de verificado sin presentar el enlace. No hay cambios en el motor de identidad, contraseñas, cobros o saldos.
- El seguimiento distingue revisión, problemas técnicos, ausencia declarada, demanda, primera conexión e inactividad. Se omite el recordatorio si el último mensaje útil indica ausencia en los últimos siete días. Un viaje trabado conserva prioridad. La clasificación orienta al equipo y no demuestra la causa técnica.
- Cada cinco minutos de reloj elegible se priorizan hasta 20 tickets abiertos que esperan al equipo desde hace cuatro horas. Se distribuyen hasta 20 urgentes o derivados con una hora de antigüedad entre responsables globales configurados, activos y sin suspensión. Si faltan responsables, quedan visibles sin asignar. Nunca se sobreescribe una asignación existente.
- Para validar el resultado compare usos con confirmaciones, fallos y volumen sin respuesta. Los contadores se reconstruyen, no se suman entre pasadas. Las menciones repetidas son una alerta de investigación. Ni un envío ni una asignación prueban resolución.

## Validación

La prueba de servidor de inteligencia simula varios canales, aprendizaje en texto libre, retirada, rechazo de consultas de dinero, permisos, paginación, asignación y reenvío sin cambiar la verificación. El panel debe mostrar la última pasada completa y el avance de la siguiente. Para demostrar aprendizaje real hay que observar una guía apta, su uso en una conversación posterior y una confirmación posterior independiente. No aumentar el piloto basándose solo en el número de mensajes.
