## C-LETRAS-PROPIAS · Las letras de la marca salen del propio sitio, sin Google Fonts (21 dic 2026, importadora de China) — todos los países · panel y web

- **Qué se rompía:** el sitio pedía Poppins y Montserrat a fonts.googleapis.com; desde China eso tarda o no abre y la página queda en blanco o lenta.
- **Qué se hizo:** `apps/panel/index.html` declara las letras con `@font-face` desde `/letras/` (`apps/panel/public/letras/`: Montserrat 400-700 y Poppins 600, 700, 800 en woff2 y 900 en woff; licencia SIL OFL 1.1) y precarga las dos más usadas.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/panel/src/sitio/letrasPropias.test.ts` (en rojo con el `index.html` viejo).
- **Qué NO tocar:** no volver a enlazar fonts.googleapis.com ni fonts.gstatic.com.
