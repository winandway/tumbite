## C-PAQUETE-TOPE: el paquete del sitio no pasa de 120 MB (15 nov 2026) — todos los países

- **Qué se rompió:** con la capa de diseño nueva, la versión web de cada app metía las 18 letras de Poppins y las 18 de Montserrat (8,7 MB por app). El paquete pasó de 109 a 133 MB y YaDominios Cloud dejó de publicar el sitio de pruebas: `republicar` respondía «Memory limit exceeded before EOF» y el sitio siguió sirviendo la versión anterior, sin aviso. El semáforo de «publicar» esperó 25 minutos y quedó en rojo; producción no recibió el diseño.
- **Causa:** `diseno.tsx` importaba las letras desde el índice de `@expo-google-fonts/poppins` y `…/montserrat`, que hace `require` de todos los pesos.
- **Arreglo:** se importan peso por peso (`@expo-google-fonts/poppins/600SemiBold`, etc.); la exportación web de Restaurants quedó con 7 archivos de letra. Y `scripts/verificar-paquete.mjs` frena todo paquete de más de 120 MB (`PAQUETE_TOPE_MB` lo cambia solo para las pruebas).
- **Candados:** `candadoDiseno.test.ts` («las fuentes se importan solo con los pesos que se usan») y `publicacion.test.ts` («frena un paquete más grande que el tope de la plataforma»), los dos comprobados en rojo.
- **Cómo se comprueba:** la herramienta `estado_del_sitio` de la llave del sitio de pruebas dice `al_dia: true`, y `https://staging.tumbite.com/` lleva en `<meta name="version">` el commit recién publicado.
- **No tocar:** no volver a importar del índice de un paquete de letras; no subir el tope sin probar antes que la plataforma publica ese tamaño.
