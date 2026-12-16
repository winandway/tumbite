## C-IMAGENES-APPS-LIGERAS (10 dic 2026) — todos los países

- **Qué se rompió:** la vista previa del primer tren del 10 dic falló porque el paquete del sitio pesaba 112,0 MB, justo el tope de C-PAQUETE-TOPE. La plataforma no lo habría publicado.
- **Causa real:** las apps web viajan dentro del paquete, y siete fotos del inicio del cliente (rellenos de ofertas y restaurantes, ilustración de mercado) pesaban 2,4 MB en PNG.
- **Qué se hizo:** esas siete fotos pasaron a WebP (230 KB en total), con las mismas referencias en `apps/cliente/src/inicio/recursos.ts` y `recursosNuevo.ts`.
- **Cómo comprobar:** `apps/cliente/src/imagenesLigeras.test.ts` falla si una imagen de las tres apps pasa de 200 KB (comprobado en rojo con la foto vieja).
- **Qué NO tocar:** no volver a poner fotos grandes en PNG dentro de las apps; una foto va en WebP.
