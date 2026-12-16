## C-FOTOS-LIVIANAS · candado de la limpieza en los tamaños chicos (NXT-7x, 3 nov 2026). Todos los países.

- **Qué faltaba (lo encontró el revisor):** el camino que guarda la tarjeta y la miniatura (`?de=…&tam=…` en `apps/servidor/src/rutas/fotos.ts`) no tenía prueba de C-FOTOS-SIN-METADATOS: cambiando `guardarFoto` por un `put` directo todo seguía en verde.
- **Qué se hizo:** prueba «NXT-7x» en `rutas/fotos.test.ts`: se sube como miniatura y como tarjeta un WebP con bloques EXIF (GPS de Miami, modelo «PixelFone») y XMP, y `/media` tiene que entregarlo sin ellos. Comprobada en rojo el 3 nov con el `put` directo.
