## C-DIRECCION-LARGA · una dirección larga se busca por su comienzo; el largo del texto ya no da error (27 dic 2026) — todos los países

- **Qué se rompió:** el 27 dic, a la 1:25 p. m. de Michigan, producción anotó al menos cuatro errores seguidos en `/datos/lugares/sugerencias`: el texto pasaba de 120 letras. La persona no veía ninguna sugerencia.
- **Causa:** la ruta rechazaba el texto entero en vez de buscar con lo que cabe.
- **El primer arreglo no bastó (27 dic, 3:07 p. m. de Michigan):** quitó el error, pero en producción una dirección de 162 letras con referencias dio cero sugerencias. La misma dirección sin referencias dio una.
- **Arreglo:** `apps/servidor/src/direccionLarga.ts`: si pasa de 120 letras, se quitan las referencias («frente a…», «portón…», «next to…») y se buscan sus tres primeras partes. Es una sola búsqueda, sin gasto extra. El bloqueo de lugares sancionados y el país escrito miran el texto completo. Divoox One (`apps/servidor/src/one/lugares.ts`) pasa el texto entero.
- **Candado:** `apps/servidor/src/direccionLarga.test.ts`, `apps/servidor/src/rutas/lugares.test.ts` y `apps/servidor/src/one/lugares.test.ts`.
- **Límite:** una dirección de menos de 120 letras con referencias se busca tal cual, y puede no dar nada.
- **NO tocar:** no volver a poner un máximo que rechace; no recortar antes de `busquedaBloqueada`; no agregar una segunda búsqueda (cupo de Google).
