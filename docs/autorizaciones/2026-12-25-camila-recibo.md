# Camila y soporte · «Recibo» la nota no es «recibo» de recibir, y el botón del correo del recibo

Módulo: camila
Tipo: normal
Autor: sesión Recibo de viaje, rama fase-recibo-viaje-25dic
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila» (Richard lo escribió él mismo en el chat de Gerencia el 26 dic 2026, hacia las 03:56 UTC; la orden de construir fue «arranca con el primer paso del recibo»)
Commit:

## Qué se cambia

Dos cosas. Primero, en `apps/servidor/src/camila/buscadorDocs.ts`, la función que saca la raíz de cada palabra separa «recibo» la nota («mi recibo del viaje», «el recibo», «recibos») de «recibo» del verbo recibir («no recibo carreras», «ya no recibo viajes»). «Recibo» la nota cuenta como palabra del oficio (como «saldo» o «cupón»), para que una pregunta corta sobre el recibo encuentre guía. `tono.test.ts` suma nueve preguntas que lo comprueban. Segundo, en `apps/servidor/src/correo.ts` (dependencia del módulo), el botón de un enlace `/receipt/…` dice «Ver mi recibo» en español, inglés y chino; son tres líneas y no cambian ningún otro enlace.

## Por qué

Al publicar las dos guías nuevas del recibo de viaje, la pregunta del examen de Camila «¿cómo me conecto para recibir carreras?» (conductor) empezó a contestarse con la guía del recibo, porque «recibo» y «recibir» comparten tronco y «recibo» es una palabra rara con mucho peso. Le pasaría a cualquier conductor que escriba «no recibo viajes», que es de las quejas más comunes. Se arregla de raíz en el buscador en vez de torcer el texto de la guía. La verificación del tren del 25 de diciembre salió en rojo por esa pregunta.

## Riesgo y consecuencias

El buscador elige la guía que Camila le manda a todos, en todos los países: una regla mal puesta haría que una pregunta sobre el recibo no encuentre su guía, o que otra palabra cambie de respuesta. La regla solo actúa sobre las palabras «recibo» y «recibos»; las demás siguen igual. Las treinta preguntas del examen y las 602 pruebas de Camila pasan. No toca el modelo de IA, el correo entrante, los tickets ni dinero.

## Cómo se vuelve atrás

Revertir el commit de esta rama por el tren. Si solo molestara la regla de «recibo», basta quitar el bloque marcado C-RECIBO-VIAJE de `buscadorDocs.ts`; las guías del recibo seguirían publicadas, pero volvería el cruce con «recibir carreras».

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Las preguntas sobre recibir carreras o viajes dejan de contestarse con la guía del recibo, las del recibo llegan a su guía y el botón del correo dice «Ver mi recibo».
Qué puede romper: El buscador puede leer mal una frase rara («recibo efectivo» se toma como la nota); «¿dónde está mi recibo?» ya encuentra guías, pero la del recibo de viaje sale tercera, detrás de «Mis pedidos»: no es una regresión, conviene afinarlo.
¿Puede esperar a la 1.0?: Sí: este arreglo solo hace falta por las guías nuevas del recibo; si el recibo espera, espera con él, y si el recibo entra, tiene que entrar junto. Entra solo con la frase de Richard.
