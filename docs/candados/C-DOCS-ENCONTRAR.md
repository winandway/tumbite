## C-DOCS-ENCONTRAR (29 oct 2026) — todos los países

- **Qué se rompió:** Richard no encontraba las presentaciones. Tocaba un resultado del buscador y «no abría nada» (la guía se abría, pero el texto buscado quedaba guardado y la pantalla seguía mostrando los resultados). La dirección `/docs/restaurants/presentations` o `/docs/<guia>` caía en el inicio sin decir nada. Secciones y guías del menú tenían la misma letra.
- **Arreglo (`apps/panel/src/sitio/docs/Docs.tsx`):** al cambiar de ruta se limpia la búsqueda; Enter abre el primer resultado; la guía se busca en TODAS las secciones si la dirección trae otra o ninguna (las guías pueden cambiar de sección sin romper enlaces); una guía inexistente muestra un aviso (`noExiste`). Íconos por guía en `iconosGuia.ts`. Estilo en `estilos.css`: sección en mayúsculas pequeñas, negrita y con raya arriba; guía en gris, más chica, con su ícono.
- **Prueba:** `apps/panel/src/sitio/docs/Docs.test.tsx` (cuatro casos comprobados en rojo quitando cada arreglo, y que los cuatro PDF existen en los dos idiomas).
- **No tocar:** la sección «courses» va primera; no se quita el campo de búsqueda del mismo lugar (perdería el foco al escribir).
