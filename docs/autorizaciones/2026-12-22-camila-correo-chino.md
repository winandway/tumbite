# El correo en chino de Camila sale entero, con el botón sano y en chino (C-CORREO-CHINO)

Módulo: camila
Tipo: normal
Autor: sesión del manual de Somos China (Claude)
Ordenó: Gerencia
Cita: «Cuando esté en vivo, repite la prueba en chino en producción, con la pregunta de las etiquetas, y avísame en una línea.»
Commit: 0fd04b6b97

## Qué se cambia

Solo `apps/servidor/src/correo.ts`, la plantilla de todos los correos, que es una dependencia de Camila. No se toca nada dentro de `apps/servidor/src/camila/`.

- En `aHtml`, un enlace termina en el primer carácter que no es ASCII (`ENLACE`), en vez de llegar hasta el primer espacio. Sin el enlace no quedan paréntesis vacíos.
- La plantilla reconoce un correo escrito en chino (`esCorreoEnChino`: al menos veinte caracteres chinos y más que letras latinas). Solo lo mira cuando el correo llega marcado como inglés, que es como Camila manda los suyos en chino. Entonces el botón, el aviso de baja y el pie van en chino: `etiquetaBoton` conoce los tres idiomas y `envolverCorreo` recibe el dato `zh`.
- Hay una prueba nueva, `apps/servidor/src/correoChino.test.ts`, con el texto real del correo de hoy, y el candado C-CORREO-CHINO.

## Por qué

En la prueba en producción del 22 dic, Camila contestó bien en chino cómo imprimir las etiquetas. Pero la dirección del panel iba pegada a la puntuación china, y el detector de enlaces se tragó la frase hasta el primer espacio. El botón llevaba a una dirección rota y la primera frase salió cortada. Además, el botón («Open my panel») y el pie («Need help?») salieron en inglés en un correo en chino. A Somos China le llegaría así cada respuesta con un enlace.

## Riesgo y consecuencias

No toca dinero, la base, las cuentas ni el cerebro de Camila. Un correo en español o sin idioma no cambia, aunque cite un mensaje en chino: siguen en español sus botones y su pie. Esto incluye los avisos internos de tickets y los casos de Camila. Un correo en inglés con un nombre chino tampoco cambia. Un enlace entre paréntesis se va con sus paréntesis. Lo único distinto en esos correos es que un enlace con letras no ASCII dentro de la dirección se corta antes. Nuestras direcciones no las usan. Pasan las 467 pruebas de correos, tickets y Camila.

## Cómo se vuelve atrás

Revertir los commits 1cf5fb4f82, ab0deaa110 y 0fd04b6b97. Los correos en chino vuelven a salir con el botón roto y en inglés.

## Respuesta del dueño

Contesta: revisor-calidad

Qué gana: las respuestas en chino de Camila llegan con la frase entera, el enlace sano y el botón y el pie en chino. Los avisos internos en español que citan un mensaje en chino siguen en español.

Qué puede romper: es la plantilla de todos los correos. Una dirección con letras no ASCII sin codificar se corta antes. No encontré correos nuestros que armen ese caso.

¿Puede esperar a la 1.0?: no — el fallo está en producción y Somos China recibiría el botón roto en cada respuesta con un enlace.

## Firma

Aprobado por Gerencia (sesión local_aab4a3ed), 22 dic 2026, sobre 0fd04b6b97: «Gerencia revisó el diff: el correo en chino de Camila sale entero, con el botón sano y en chino, y los avisos internos en español no cambian».
