# Camila contesta en el idioma del último mensaje y sabe imprimir etiquetas de Flex (C-CAMILA-CHINO, C-CAMILA-IDIOMA-DEL-MENSAJE, C-CAMILA-FLEX)

Módulo: camila
Tipo: normal
Autor: sesión del manual de Somos China (Claude)
Ordenó: Gerencia
Cita: «La regla es que Camila contesta en el idioma del ÚLTIMO mensaje del cliente, no en el del hilo ni en el de la empresa… Que conteste de verdad la pregunta de las etiquetas, con lo que dicen las guías de Flex, y agrega una prueba de eso.»
Commit: 7ba74f9cfa

## Qué se cambia

En `apps/servidor/src/camila/cerebro.ts`, después de que el modelo contesta, se mira en qué idioma salió la respuesta (`idiomaDeLaRespuesta`). Si no es el del último mensaje de la persona, se pasa a ese idioma con `pasarAlIdioma` (español, inglés o chino). Antes, en chino solo se pasaban los textos fijos, y en español o inglés nunca se comprobaba. El modelo recibe además que el idioma del último mensaje manda aunque lo de antes esté en otro idioma, y que, por correo, si pasa una pregunta al equipo con un caso, igual conteste las demás. En `flex.ts`, lo que sabe de Flex suma los pasos reales para imprimir etiquetas en el panel de empresas: «Paquetes» («Packages»), marcar los paquetes, «Imprimir etiquetas» («Print labels»), la hoja de 4×6, «Descargar PDF» y «Ver etiqueta». Pruebas nuevas en `chinoFlex.test.ts`: una por idioma, el hilo que empieza en español y sigue en chino, lo que ya sale bien sin otra llamada, y la de las etiquetas. Candados al día.

## Por qué

En la prueba en producción del 22 dic, con Camila ya en vivo, un correo en chino de nuestra cuenta de prueba, dentro de un hilo que antes iba en español, recibió la respuesta en español: solo la firma y el pie salieron en chino. Tampoco contestó cómo se imprimen las etiquetas. A José, de Somos China, le pasaría lo mismo: escribe en español y su equipo en chino, y su hilo de bienvenida va en español.

## Riesgo y consecuencias

No toca dinero, tarifas, la base ni las cuentas. Solo cambia algo cuando la respuesta del modelo sale en un idioma distinto del último mensaje: entonces se gasta una llamada barata más al modelo, dentro del mismo tope diario. Si la traducción falla o no sale en el idioma pedido, la respuesta sale como antes. Lo que ya sale bien no gasta nada más. Las 393 pruebas de Camila pasan. A todo texto traducido se le quita la firma y lo que la traducción pudo agregar («asistente virtual», «soy Camila»); lo que nombra al equipo de soporte se queda y la verdad de «no soy una persona» sale entera. Un nombre con tilde («José», «Mérida») no cambia el idioma detectado de la respuesta.

## Cómo se vuelve atrás

Revertir los dos commits por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Camila contesta en el idioma del último mensaje (español, inglés o chino) aunque el hilo vaya en otro, y explica cómo imprimir las etiquetas de Flex con los botones reales del panel.
Qué puede romper: si la detección del idioma se equivoca, gasta una llamada de más al modelo o deja la respuesta sin pasar al idioma correcto; si cambian los botones de etiquetas, hay que actualizar lo que sabe de Flex.
¿Puede esperar a la 1.0?: no — José escribe en español, su equipo en chino, y su hilo de bienvenida va en español.

## Firma

Aprobado por Gerencia (sesión local_aab4a3ed), 22 dic 2026, sobre 7ba74f9cfa: «Gerencia revisó el diff: contesta en el idioma del último mensaje, sabe imprimir etiquetas y a lo traducido se le quita la firma y todo «asistente virtual» o «soy Camila» antes de salir, sin borrar lo que nombra al equipo».
