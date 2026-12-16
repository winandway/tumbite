## C-PAPELES-TRAS-CIUDAD: al fijarse la ciudad por la ubicación, Driver vuelve a leer los papeles (22 nov 2026, Gerencia) — Venezuela y todo país con asistente

- **Qué se veía:** un conductor nuevo de Venezuela cuya red no cae dentro de una zona nace «sin ciudad». Driver leía sus papeles en ese momento (como de Estados Unidos: formulario viejo «Documentos», sin asistente de fotos ni plazo de 30 días) y, cuando la ubicación del teléfono fijaba El Vigía segundos después, no los volvía a leer: hasta cerrar y abrir la app no le salía «Tómate la foto de tu cara para empezar». Visto en el emulador de Android contra el sitio de pruebas al comprobar el aviso único de IA.
- **Causa:** en `apps/repartidor/src/Inicio.tsx`, la respuesta de `POST /datos/conductor/zona-por-ubicacion` con `cambio: true` recargaba el panel de servicios y las ofertas, pero no `usePapeles`.
- **Arreglo:** en ese mismo bloque, `void recargarPapeles()` (la función estable de `usePapeles`).
- **Candado:** `apps/repartidor/src/zonaPorUbicacion.test.ts` («si la ciudad cambió, vuelve a leer también los papeles»), visto en rojo sin el arreglo.
- **Cómo se comprueba:** cuenta nueva con celular +58 desde una red de fuera, teléfono ubicado en El Vigía: en la primera sesión, sin cerrar la app, el inicio muestra la tarjeta de papeles de Venezuela. Comprobado en el simulador de iPhone con la cuenta nueva (22 nov).
- **No tocar:** no quitar la recarga de papeles de ese bloque; el país del conductor puede cambiar después de la primera lectura.
