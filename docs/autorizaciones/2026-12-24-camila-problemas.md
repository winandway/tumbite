# Camila descubre los problemas repetidos y aprende las soluciones del equipo

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión de problemas repetidos)
Ordenó: Richard
Cita: «Bueno, entonces vamos a dar ese siguiente salto. Que Camila descubra los problemas repetitivos y aprenda de todas las soluciones que ya dimos por WhatsApp, correos y tickets. Hazlo en piloto automático, haz push y comprueba que funcione.» Después de leer que el dueño dijo que podía esperar, a la pregunta «¿Autorizas romper el congelamiento de Camila para construirlo ahora?» contestó con el botón: «Autorizo romper» (24 dic 2026). Con el trabajo construido y probado, y avisado de que la compuerta exige la frase completa, escribió en el chat: «autorizo romper el congelamiento de camila» (24 dic 2026).
Commit: 0eb840c2959

## Qué se cambia

Todos los países, cada uno por separado. Candado C-CAMILA-PROBLEMAS. Ficha: `docs/investigaciones-rea/2026-12-24-camila-problemas-repetidos.md`.

- Dos tablas nuevas, `camila_problemas` y `camila_problema_casos`, y dos índices nuevos sobre tablas que ya existen (`camila_casos` por cierre y `tickets` por cuenta). No se altera ninguna columna de una tabla existente: la solución aprendida vive en la tabla nueva, no en `camila_conocimiento`.
- Un módulo nuevo, `apps/servidor/src/camila/problemas.ts`. Una tarea de fondo del reloj mira, de a seis por pasada, los casos de Camila y los tickets cerrados hace más de 72 horas. Cada uno se mira una sola vez. Anota a qué problema pertenece, de qué país y de qué tipo de usuario, y si el equipo lo dejó resuelto.
- Solo cuando una persona del equipo contestó y la persona confirmó que le funcionó, guarda la solución escrita en general. El código rechaza toda solución con un nombre, un número, un correo, una placa, un monto o un enlace, y todo lo que toque dinero, identidad, seguridad o legales.
- Cuando tres cuentas distintas tuvieron el mismo problema, la solución queda como propuesta en una pestaña nueva del panel, «Problemas repetidos». Camila no usa nada hasta que el equipo la aprueba. Aprobada, la contesta sola, solo a personas del mismo país y del mismo tipo, y pregunta si sirvió. Dos «sigue igual» la apagan sola.
- En vivo se agrega una sola consulta en `cerebro.ts`, después del motor de guías de Docs y antes del modelo, con su propia marca. El motor de Camila 2 (`inteligencia.ts`) no cambia.
- Rutas nuevas del superadmin bajo `/admin/camila/problemas` y su guía en la ayuda interna.
- Las trece correcciones que pidió el dueño están hechas. El dueño revisó el código, lo devolvió con doce hallazgos más y también quedaron corregidos, cada uno con su prueba vista en rojo (lista en el candado).

## Por qué

El motor de hoy reconoce diez temas fijos y solo responde con guías de Docs. Lo que el equipo ya contestó a mano por WhatsApp, correo y tickets no se reutiliza: el mismo problema se vuelve a escribir cada vez. Tampoco hay una lista que diga qué problemas se repiten, en qué país, a quién le pasan y si van en aumento, que es lo que señala un fallo del producto.

## Riesgo y consecuencias

- Una solución mal generalizada podría darle un paso equivocado a una persona. Por eso nada sale sin la aprobación de alguien del equipo, se pregunta si sirvió y dos fallos la apagan.
- El análisis usa el modelo de Camila. Solo puede gastar la mitad del tope diario; la otra mitad queda para las conversaciones en vivo. Sin IA o con el tope gastado, espera sin perder casos.
- Lo escrito en un formulario o en las apps solo sale al proveedor con el permiso expreso de esa cuenta. Quien dijo que no nunca entra al análisis.
- Escrituras: setenta y cuatro por pasada (doce por caso, contando índices; medido en su prueba) como mucho, contando las del gasto del modelo. Lecturas: por el índice de casos cerrados y por llave. El tope de lecturas de la prueba de migraciones sube siete filas por el índice nuevo de tickets.
- No toca dinero, saldos, cobros ni la verificación de identidad.

## Cómo se vuelve atrás

En la pestaña «Problemas repetidos», el interruptor «Aprendizaje de soluciones» apaga al instante el análisis y el uso en vivo, sin publicar nada. Cada solución aprobada tiene además su botón de apagar. Para quitar el código, revertir el cambio en un tren; las dos tablas nuevas pueden quedarse vacías sin afectar nada.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: El equipo vería qué problemas se repiten por país y tipo de usuario, y podría aprobar una sola vez la respuesta que hoy vuelve a escribir a mano. Es una mejora de producto; este papel no trae el dato de cuántos casos se repiten ni desde cuándo, así que la ganancia no está medida.
Qué puede romper: Camila en vivo para todos (una solución aprendida puede salir a otro país o tipo de usuario por el camino de respuestas aprobadas), la cuota de lecturas y el tope de IA del día, y la privacidad de quien escribió. El borrador además escribe columnas que camila_conocimiento no tiene, o sea que altera una tabla existente, al contrario de lo que dice «Qué se cambia»: el riesgo es alto, no medio.
¿Puede esperar a la 1.0?: Sí. Es una función nueva, no hay nada roto que afecte a usuarios o dinero ahora, y la orden citada no trae las palabras «autorizo romper el congelamiento de camila»; se anota en docs/DESPUES-DE-LA-1.0.md.
