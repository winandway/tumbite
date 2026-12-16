## C-FOTOS-SIN-METADATOS · PNG y WebP (SIG-6y, 3 nov 2026). Todos los países.

- **Qué se rompía:** el mismo agujero de SIG-6x en los otros formatos: un PNG sin bloques ocultos se devolvía ORIGINAL aunque llevara algo pegado después de IEND, y un WebP se recorría hasta el final del archivo sin mirar su largo RIFF; una foto con otra imagen (con su EXIF y GPS) pegada detrás pasaba entera.
- **Qué se hizo (`apps/servidor/src/fotoLimpia.ts`):** `limpiarPng` corta en IEND y cuenta lo de detrás como quitado; `limpiarWebp` recorre solo hasta 8 + largo RIFF (un largo imposible vale como «hasta el final») y lo de detrás se corta; si se cortó algo, el largo RIFF se reescribe.
- **Pruebas (comprobadas en rojo el 3 nov):** `fotoLimpia.test.ts` («PNG: lo pegado después de IEND no pasa…», «WebP: lo pegado después del largo RIFF no pasa»). Las reproducciones del revisor (`sig6xr.test.ts`, `sig6xr2.test.ts`) pasan.
- **Qué NO tocar:** los tres formatos se cortan en el fin real de la imagen (EOI, IEND, largo RIFF), siempre.
