# Camila · aprendizaje de Driver

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila
Ordenó: Richard
Cita: «Revisa qué está fallando, corrígelo, haz push y comprueba con casos reales que sí está aprendiendo y usando lo aprendido.»
Commit: 54977dd52df4d10a635f5949f20d0991ac858887

## Qué se cambia

El motor reconoce dos avances técnicos en 48 horas. El chat permite cambiar de guía, deriva el fallo explícito y conserva su atribución. Los tickets de ayuda genéricos consultan el conocimiento antes de contestar. El panel separa cada evidencia.

## Por qué

Una sola guía elegible y ningún uso en el corte anterior. En rojo se comprobaron avances omitidos, una guía distinta bloqueada y falta de atención ante un fallo.

## Riesgo y consecuencias

Una oferta generada no prueba recepción ni resolución. Solo se recomiendan pasos públicos para preguntas concretas tras tres cuentas distintas. Se mantienen las decisiones humanas, el rol, la pausa y las exclusiones. Sin cambios en envíos proactivos, dinero o consentimiento.

## Cómo se vuelve atrás

Pausar la recuperación en Aprendizaje y conservar el historial. Corregir o revertir en un tren con pruebas completas. Revisar los contadores después del siguiente ciclo.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Camila reutiliza guías de Driver en chat y tickets. Los cinco rechazos probados en español e inglés excluyen el tercer avance y abren un caso después de una guía.
Qué puede romper: Un rechazo expresado de otra forma podría pasar inadvertido. Vigilar los casos derivados y mantener separados los avances técnicos y las soluciones confirmadas.
¿Puede esperar a la 1.0?: No. El recuento anterior podía habilitar recomendaciones incluso cuando el conductor indicó que seguía con el problema.

APROBADO para el tren de verificación. Revisé 04858e0cb1c98365bf385242d9868b543e19e5d1 y su corrección ec153f108ef5ce92b6651713a650fde8863fe207. Pasaron 24 pruebas locales del motor y el panel. Quedan fuera de este dictamen la verificación general y la medición en producción.

Revisión adicional APROBADA para el tren. El cambio 54977dd52df4d10a635f5949f20d0991ac858887 omite el recuento de avances de Driver sin historial de chat y consulta primero los mensajes conservando los vínculos por cuenta. Pasaron las 37 pruebas locales de lecturas por petición e inteligencia con TZ=UTC y CI=true, sin modificar los límites.
