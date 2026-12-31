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

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:

(Vacía a propósito: la escribe revisor-calidad, dueño del módulo, o su suplente. El autor no la llena ni firma.)
