## C-CAMILA-RESOLUCION · Resolver antes de escalar

El primer piloto asignaba todos los urgentes a administradores aunque pudieran contestarse por reglas. La marca de derivación bloqueaba el segundo análisis. El seguimiento enviaba al equipo hasta la inactividad sin señales de avería tras dos avisos. Ver [operación](../CAMILA-2.md).

El cambio «fix(soporte): resuelve consultas antes de escalar y vigila inactividad sin insistir» sustituye la asignación del reloj por revisión por último mensaje. Conservar la condición de concurrencia, el lote transaccional, la comprobación posterior del envío y de las fotos, el canal existente y los filtros de reclamo. Las pruebas de fotos e inactividad fallaron antes del cambio. Ejecutar las suites de resolucion.test.ts y trabadasAuto.test.ts. Deben impedir cierres con datos insuficientes, duplicados y terceros avisos. Si hay anomalías, pausar el piloto y reconciliar las entregas fallidas antes de reintentar. La pausa no retira un correo entregado.

### Aprendizaje con evidencia de inicio

El historial se recorría sin reconocer el alta ni confirmaciones después de una cortesía. En ad2ef3476e se enlaza la guía de inicio con la primera licencia posterior en 48 horas y se admite una cortesía neutra. En 14be1fc8f8 se distingue ese avance en ambos idiomas. Antes de estos cambios fallaban las pruebas de inteligencia y del panel. Ejecutar inteligencia.test.ts e InteligenciaCamila.test.tsx. Tres cuentas aportan una guía, una cuarta recibe la respuesta y un reporte la retira. Conservar negativas, separación por canal, filtros sensibles y distinción entre avance y cierre. Nunca usar envíos aprendidos para autoalimentar el umbral.

En cc7e7983e0 se corrigió la pérdida de confirmaciones en pasado. La reproducción aislada con el corte de producción contabilizaba un uso y cero confirmaciones ante «Ya me funcionó». La prueba de conversación de inteligencia.test.ts exige uno de cada uno. Conservar el filtro de signos y el reconocimiento de frase completa porque también protege el cierre de tickets.

### C-CAMILA-CONTEO-AVANCES · 22 dic 2026

El contador de primeras licencias se detenía en tres por usar la muestra de aprendizaje. La corrección «fix(camila): cuenta primeras licencias por cuenta y guía sin limitar el total a tres» separa la muestra del conteo. Un conjunto en memoria por guía distingue cuentas incluso si coinciden en la misma cubeta. Al completar un corte reanudado se vuelven a leer las recomendaciones candidatas de ambos canales hasta los límites del corte para deduplicar entre páginas. No se guardan identificadores adicionales. El total se actualiza al finalizar un nuevo ciclo.

En inteligencia.test.ts dos casos dieron tres en vez de cinco antes del cambio. Exigir cinco, tres evidencias para el umbral y una sola confirmación explícita. La prueba incluye reintentos entre páginas y canales, falta de consentimiento, cargas previas, futuras y posteriores a 48 horas. Mantener los filtros de aprendizaje, los reportes y las confirmaciones independientes del conteo.

**Cortes largos.** La primera corrección (3c0b1fd357) recorría todas las páginas en una ejecución. El recuento se reanuda en vueltas posteriores de 350 recomendaciones como máximo entre chat y tickets. Primero se seleccionan las claves y solo para esa página se consultan documentos y mensajes vecinos. El orden agrupa por cuenta y se solapa la última fila para continuar sin almacenar la identidad. Solo se guarda la posición, el total y si la cuenta del borde ya se contó. El caso de 351 recomendaciones exigió en rojo mantener el corte anterior hasta finalizar ambas páginas. El límite de 350 es de filas analizadas, no de lecturas internas para filtrar y ordenar. El corte se regenera en la próxima pasada si cambia el historial.

### Criterio de aclaración · dee6e0d1d0

Una frase genérica terminaba en el modelo o sin atención, y el papel del usuario podía convertir «registrado en otra cuenta» en una recomendación comercial. El clasificador protege el acceso antes de ofrecer servicios. El chat distingue dos solicitudes de contexto y el reloj marca la pregunta como aclaración, separada de la orientación. Conservar la exclusión de pedidos y adjuntos, la comprobación del último mensaje y la entrega. Las pruebas en camila.test.ts, ticketsCamila.test.ts y resolucion.test.ts fallaron antes del cambio y deben demostrar que no se duplica el mensaje, una pregunta no autoriza el cierre y una respuesta posterior específica sí puede recibir instrucciones. Ver [operación](../CAMILA-2.md).

### Registro con otras palabras · c4c98f87687 · validación local

La guía de inicio se perdía ante «¿cómo me registro como conductor en Divoox?» aunque hubiera evidencia suficiente. El reconocimiento exigía fórmulas como «quiero trabajar como conductor». Se añadieron frases completas de inscripción y la pregunta pública de inicio de reparto. Las variantes participan en la clasificación del historial y en la recuperación. Conservar los filtros de riesgo, rol, vigencia, reportes y evidencia, sin coincidencias parciales.

Prueba en inteligencia.test.ts «aprende el inicio». En rojo, la nueva frase devolvía undefined. En verde, evidencia simulada → nueva cuenta de conductor → pregunta por la app → una marca aprendida de drivers/get-started → confirmación separada. Verificar que bloqueo, bono, cuenta ya registrada y pasajero no obtengan esa guía. La prueba local no aumenta los usos de producción. Para evaluar el cambio en vivo comparar usos, confirmaciones y fallos de un corte completo posterior al despliegue. No equiparar avisos, preguntas, silencios o cierres administrativos con soluciones.

## Aprendizaje de Driver en más de un tema · 24 dic 2026

El motor solo relacionaba la primera licencia con una recomendación. Los tickets respondidos por reglas omitían la consulta incluso ante una respuesta genérica, y el chat bloqueaba cualquier guía si la anterior era aprendida. Una respuesta corta podía dejar un fallo sin tema. El panel llamaba a todo avance «primera carga de licencia».

El cambio «fix(camila): aprende de avances de Driver y reutiliza guías en chat y tickets» agrega dos señales agrupadas por cuenta de Driver en las 48 horas posteriores a una instrucción específica. Solo se responde con Docs ante preguntas compatibles y rol correcto. No tocar el veto de temas sensibles, el de rechazo, la prioridad humana, la ventana de 48 horas ni el mínimo de tres cuentas. Mantener separados avances, confirmaciones y fallos. La autorización del 24 de diciembre para aprendizaje contiene el SHA.

Rojo comprobado en inteligencia.test.ts con cero guías frente a dos, una respuesta genérica tras cambiar de guía y cero casos ante «Sigue igual». InteligenciaCamila.test.tsx falló al nombrar como licencia el registro de un celular. Verificar además ticketsCamila.test.ts y la sección Aprendizaje tras una pasada completa. Para frenar la recuperación, usar Pausa sin borrar historial.

La revisión independiente detectó que un «No me funciona» podía ser el tercer voto. Usar la misma lista de fallos en la agregación técnica, la evaluación de respuestas y la derivación del chat. Con dos avances y una negativa deben quedar dos, sin activar. Para mensajes de rol sin petición o conexión ambigua, pedir el dato faltante en lugar de asumir una falla o enviar instrucciones de invitación.

La verificación de 81fb012e3e3 detectó 85 972 lecturas en F2 con tope 80 450. SQLite comenzaba por todos los conductores. Conservar el retorno sin historial y el CROSS JOIN desde mensajes en avancesDriver. Verificar con lecturasPorPeticion.test.ts e inteligencia.test.ts en UTC.
