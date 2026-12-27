## C-DIRECCION-LARGA · una dirección larga se busca por su comienzo; el largo del texto ya no da error (27 dic 2026) — todos los países

- **Qué se rompió:** el 27 dic, a la 1:25 p. m. de Michigan, producción anotó al menos cuatro errores seguidos en `/datos/lugares/sugerencias`: el texto pasaba de 120 letras. La persona no veía ninguna sugerencia.
- **Causa:** la ruta rechazaba el texto entero en vez de buscar con lo que cabe.
- **Arreglo:** `apps/servidor/src/rutas/lugares.ts` busca con las primeras 120 letras, sin partir un emoji. Divoox One (`apps/servidor/src/one/lugares.ts`) le pasa el texto entero. El bloqueo de lugares sancionados y el país escrito miran el texto completo: el país suele ir al final.
- **Candado:** `apps/servidor/src/rutas/lugares.test.ts` («dirección larga» y «emoji») y `apps/servidor/src/one/lugares.test.ts`. Vistas en rojo en la nube con el código anterior.
- **NO tocar:** no volver a poner un máximo que rechace; no recortar antes de `busquedaBloqueada`.
