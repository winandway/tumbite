## C-VIDEO-LINEAS-RETIRADO — los videos del modelo viejo de líneas no se sirven en ningún lado (30 nov 2026, Richard vía Gerencia) — todos los países

- **Qué pasaba:** el video «¿Diriges una línea de mototaxis o de taxis?» seguía en el almacén del sitio y se abría por enlace directo en producción y en pruebas (`/media/docs-video/taxi-and-mototaxi-lines-es-aa5a0995.mp4`, 200), aunque ninguna página lo mostraba desde que Docs quedó sin videos.
- **Qué se hizo:** `VIDEOS_RETIRADOS_PREFIJOS` y `videoRetirado` en `packages/compartido/src/modeloZona.ts`. `rutas/fotos.ts` responde 404 a esos archivos (GET y HEAD) y `rutas/videosAyuda.ts` no deja ponerlos en la ayuda del panel. El archivo sigue guardado (nada se borra). El tema de videos «Para líneas y equipos» pasa a «Para equipos». La página de progreso ya no dice que esos videos esperan publicarse.
- **Prueba (rojo comprobado sin el bloqueo):** `apps/servidor/src/rutas/fotos.test.ts` («C-VIDEO-LINEAS-RETIRADO…»).
- **Cómo comprobar:** `curl -I https://divoox.com/media/docs-video/taxi-and-mototaxi-lines-es-aa5a0995.mp4` da 404.
- **Qué NO tocar:** no quitar un prefijo de la lista sin orden escrita de Richard. Las redes sociales las limpia la sesión de Metricool.
