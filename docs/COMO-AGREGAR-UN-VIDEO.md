# Cómo agregar un video (o tutorial, pódcast o reunión) a «Marketing y tutoriales»

Lo hace la sesión de Metricool en CADA publicación. Toma cinco minutos y no hay que programar nada.
Al publicarse, la pieza aparece sola en Docs («Marketing y tutoriales»), en el mapa del sitio, en la
franja «Mira nuestros videos» de la portada, en la guía de Docs que explica lo mismo y en lo que
Camila recomienda.

## Lo que necesitas

- El enlace de cada red donde salió (YouTube, Facebook, Instagram, TikTok), comprobado sin sesión.
- El título y un resumen de una o dos frases, en español Y en inglés.
- Lo que dice el video, en dos a cuatro frases (en el idioma del video).
- Para quién es: cliente, conductor, negocio o gerente.
- Cuánto dura (segundos) y la fecha de publicación.

## Los pasos

1. Abre `packages/compartido/src/videosPublicados.ts`.
2. Copia la primera entrada de `VIDEOS_PUBLICADOS` y pégala ARRIBA de todas (la más nueva va primero).
3. Cambia:
   - `id`: en inglés, minúsculas y guiones (por ejemplo `how-to-pay-with-pago-movil`). Es la dirección
     de su página (`divoox.com/docs/marketing/<id>`): no se cambia nunca después.
   - `fecha` (AAAA-MM-DD), `tipo` (`video`, `tutorial`, `podcast` o `reunion`), `idioma` (`es` o `en`,
     el que se habla en la pieza), `para`, `segundos`.
   - `guia`: la guía de Docs que explica lo mismo (`seccion/guia`, como en su dirección), o `null`.
   - `es` y `en`: `titulo` y `resumen`. En el resumen en el otro idioma, termina con «The video is in
     Spanish.» (o «El video está en inglés.»).
   - `dice`: lo que dice la pieza, en párrafos cortos.
   - `enlaces`: los de cada red. En un video, `youtube` es obligatorio (es el que manda Camila).
4. Comprueba:
   ```
   npx vitest run apps/servidor/src/camila/videosPublicados.test.ts apps/panel/src/sitio/docs/marketing.test.tsx
   ```
   Falla si un enlace no es de su red oficial, si la guía no existe, si un `id` se repite, si falta un
   idioma o si el orden no va del más nuevo al más viejo.
5. Commit (`docs(marketing): <título>`) y publica como siempre.
6. Comprueba en vivo `https://divoox.com/docs/marketing/<id>` y `https://divoox.com/es/docs/marketing/<id>`.

Reglas: nada de montos ni promociones que no existan en la app; datos neutros (nunca el celular de una
persona); nunca escribir las direcciones de las piezas en otro archivo.
