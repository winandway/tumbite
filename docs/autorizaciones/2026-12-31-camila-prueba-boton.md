# Camila · su prueba deja de confundir «botón» con «bot» en las fichas de las tiendas

Módulo: camila
Tipo: normal
Autor: desarrollador (rama fase-burbuja-driver)
Ordenó: Gerencia (sesión coordinadora, 31 de diciembre de 2026, tras la lectura previa del auditor de tiendas)
Cita: «D (ficha de Driver, texto final). ES: «• Mientras estás conectado, un botón flotante de Divoox puede quedarse encima de otras apps para volver a Driver con un toque y avisarte de una oferta nueva […]»
Commit: 866cd8a2dce

## Qué se cambia

Solo una expresión de `apps/servidor/src/camila/camila.test.ts`, la que lee las fichas de las tiendas. «bot» como palabra sigue prohibido; ya no cuenta como «bot» el comienzo de «botón». Camila no cambia: no se toca su código, sus respuestas ni sus instrucciones.

## Por qué

La orden nombra el texto de la ficha, no esta prueba: tocarla es consecuencia. El texto lleva la palabra «botón», y para esa expresión la «ó» no era una letra, así que leía «bot» y la prueba quedaba en rojo por algo que la ficha no dice.

## Riesgo y consecuencias

Es la medida de un candado (C-CAMILA-SIN-AVISO), por eso se dice aquí: si quedara mal, una ficha podría llamar «bot» a Camila sin que nadie lo viera. La misma medida vive en `fichasSinAsistenteVirtual.test.ts`, que comprueba que «te responde un bot.» se sigue frenando y que «un botón flotante» pasa.

## Cómo se vuelve atrás

Revertir el commit por el tren, junto con la línea de la ficha que lo pide.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La ficha de Driver puede decir «botón flotante» sin que la prueba lea «bot». El candado deja de quedar en rojo por algo que la ficha no dice.
Qué puede romper: Es la medida de C-CAMILA-SIN-AVISO. Lo comprobé: «bot» suelto, con punto, coma, paréntesis o apóstrofo, «chatbot» y «chat bot» siguen frenados. Lo único que deja de coincidir es «bot» seguido de una letra con tilde o de una eñe, como «botón» y «botín». «bots» ya pasaba antes y sigue igual. Camila, su código, sus respuestas y sus instrucciones no cambian.
¿Puede esperar a la 1.0?: No. La línea de la ficha que cuenta el botón flotante es condición para enviar la Driver con la burbuja, que según la sesión coordinadora Richard ordenó hoy publicar con prioridad total. Con la medida anterior esa línea deja la verificación en rojo.

## Firma

Revisado-por: revisor-calidad, dueño del módulo camila (31 de diciembre de 2026), sobre 866cd8a2dce, revisado dentro de 36c279d40b9.

Firmo solo el cambio de esa expresión en camila.test.ts. No se afloja ninguna otra alternativa de la lista prohibida. Richard no escribió la frase de romper el congelamiento: el cambio pasa porque el dueño contesta que no puede esperar. El módulo figura en verde en la lista de congelados; no miré su salud en producción, porque no cambia código que se ejecute.
