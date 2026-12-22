# Camila contesta en chino aunque el hilo de antes fuera en español (C-CAMILA-CHINO)

Módulo: camila
Tipo: normal
Autor: sesión del manual de Somos China (Claude)
Ordenó: Gerencia
Cita: «Haz ahora la prueba en chino por correo con nuestra cuenta de prueba… tiene que contestar en chino, en el mismo hilo, sin precios y sin decir «asistente virtual».»
Commit: bc61fc2a53

## Qué se cambia

En `apps/servidor/src/camila/cerebro.ts`: si la persona escribe en chino y la respuesta del modelo no salió en chino, se pasa al chino con `pasarAlChino` antes de salir (antes solo se pasaban los textos fijos). El modelo recibe además que el idioma del último mensaje manda aunque lo anterior de la conversación esté en otro idioma, y por correo que, si pasa una pregunta al equipo con un caso, igual conteste las demás que sabe. Prueba nueva en `chinoFlex.test.ts`; candado C-CAMILA-CHINO al día.

## Por qué

En la prueba en producción del 22 dic, con Camila ya en vivo, un correo en chino de nuestra cuenta de prueba, en un hilo que antes iba en español, recibió la respuesta en español: solo la firma y el pie salieron en chino. José, de Somos China, escribe en chino y su hilo de bienvenida va en español, así que le habría pasado lo mismo.

## Riesgo y consecuencias

No toca dinero, tarifas, la base ni las cuentas. Solo cambia algo cuando la persona escribe en chino y la respuesta no sale en chino: entonces se gasta una llamada barata más al modelo, dentro del mismo tope diario. Si esa traducción falla, la respuesta sale como antes. Español e inglés siguen igual: las 379 pruebas de Camila pasan.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: pendiente de la revisión.
Qué puede romper: pendiente de la revisión.
¿Puede esperar a la 1.0?: pendiente
