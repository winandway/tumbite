## C-DIRECCION-LARGA · una dirección larga se busca por su comienzo; nunca da error (27 dic 2026) — todos los países

- **Qué se rompió:** el 27 dic, a la 1:25 p. m. de Michigan, producción anotó al menos cuatro errores seguidos en `/datos/lugares/sugerencias`: el texto pasaba de 120 letras. La persona no veía ninguna sugerencia.
- **Causa:** la ruta rechazaba el texto entero en vez de buscar con lo que cabe.
- **Arreglo:** `apps/servidor/src/rutas/lugares.ts` busca con las primeras 120 letras. El bloqueo de lugares sancionados y el país escrito miran el texto completo: el país suele ir al final.
- **Candado:** `apps/servidor/src/rutas/lugares.test.ts` (dos pruebas «dirección larga»).
- **NO tocar:** no volver a poner un máximo que rechace; no recortar antes de `busquedaBloqueada`.
