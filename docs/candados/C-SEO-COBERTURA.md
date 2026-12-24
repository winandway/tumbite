## C-SEO-COBERTURA · Direcciones históricas y resúmenes públicos

El 24 de diciembre de 2026, seis URL de Docs y la entrada antigua index.php terminaban en 404. Se había mudado la guía de presentaciones a cursos y se habían retirado las dos guías de líneas con jefe. En el middleware público de apps/servidor/src/app.ts se conserva idioma y consulta con 301 a la guía vigente, a la página para unirse al equipo de zona mientras las líneas estén desactivadas y a la portada para index.php. No redirigir otros errores a la portada ni reactivar la función retirada.

El prerender cortaba los resúmenes a 155 caracteres, escapaba las comillas dos veces y declaraba la fecha de compilación como última edición de todas las páginas. Ahora conserva el resumen completo, deshace el escape de React antes de codificar la etiqueta y omite lastmod hasta contar con fechas fiables por URL. No modificar la interfaz, las exclusiones privadas ni los retiros 410.

Verificar desde la raíz con `npx vitest run apps/servidor/src/tumbiteRedirige.test.ts apps/panel/src/tituloPagina.test.tsx` y compilar el panel. Los ocho casos de redirección fallaban antes. Comprobar cada destino final con respuesta 200, título y canónica propia. Comprobar por separado la cobertura en Search Console tras el siguiente rastreo. Una respuesta 200 no garantiza indexación.

Revisión original recuperable con `git log -1 --diff-filter=A --format=%H -- docs/candados/C-SEO-COBERTURA.md`.

La comparación de los 828 HTML reveló que el patrón de párrafos también aceptaba path de un SVG y llegaba hasta el pie de página en 17 índices de Docs. Se delimita el párrafo dentro de main y, cuando no hay introducción, se usan el título y dos temas visibles. El prerender falla si reaparece el atajo de navegación o una descripción superior a 600 caracteres. Antes del ajuste llegaba a 21 805, después el máximo local fue 352.
