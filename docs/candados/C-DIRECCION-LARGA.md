## C-DIRECCION-LARGA · una dirección larga se busca por su comienzo; el largo del texto ya no da error (27 dic 2026) — todos los países

- **Qué se rompió:** el 27 dic, a la 1:25 p. m. de Michigan, producción anotó al menos cuatro errores seguidos en `/datos/lugares/sugerencias`: el texto pasaba de 120 letras. La persona no veía ninguna sugerencia.
- **Causa:** la ruta rechazaba el texto entero en vez de buscar con lo que cabe.
- **El primer arreglo no bastó (27 dic, 3:07 p. m. de Michigan):** quitó el error, pero en producción una dirección de 162 letras con referencias dio cero sugerencias. La misma dirección sin referencias dio una.
- **Arreglo:** `packages/compartido/src/direccionLarga.ts`: si pasa de 120 letras, se quitan las referencias («frente a…», «portón negro…», «next to…»). Si aún no cabe, se quita del medio: quedan el comienzo y las tres últimas partes. Al elegir una sugerencia, las referencias vuelven a la dirección (hasta 200 letras, lo que acepta el servidor): le sirven al conductor. Eso llega a la web al publicar y a las apps con su próxima versión. Es una sola búsqueda, sin gasto extra. El bloqueo de lugares sancionados y el país escrito miran el texto completo. Divoox One (`apps/servidor/src/one/lugares.ts`) pasa el texto entero.
- **Candado:** `packages/compartido/src/direccionLarga.test.ts`, `packages/compartido/src/lugares.test.tsx`, `apps/servidor/src/rutas/lugares.test.ts` y `apps/servidor/src/one/lugares.test.ts`.
- **Límite:** hasta 120 letras se busca tal cual, y con referencias puede no dar nada. Una ciudad escrita dentro de una referencia («cerca del mercado de El Vigía») se pierde con ella.
- **NO tocar:** no volver a poner un máximo que rechace; no recortar antes de `busquedaBloqueada`; no agregar una segunda búsqueda (cupo de Google).
