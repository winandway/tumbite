## C-DOCS-SIN-BUSCAR-ENLACES (7 dic 2026) — todos los países

- **Qué se rompió:** la publicación de `3eab8f1` quedó frenada porque «la lista muestra cada pieza publicada» (`marketing.test.tsx`) tardó 5166 ms en la nube contra el tope de 5 s.
- **Causa real:** `getByRole('link', { name })` sobre la página entera de Docs calcula el nombre de sus 263 enlaces (cuatro quintas partes del tiempo de la prueba). Crece con cada guía nueva.
- **Qué se hizo:** el enlace del menú se toma directo (`a.docs-inicio.activo`) y las páginas de cada pieza se pintan solas (`PaginaMarketing`). No se subió ningún tope.
- **Cómo se comprueba:** `npx vitest run apps/panel/src/sitio/docs/marketing.test.tsx`; la prueba candado falla si una prueba que pinta `<Docs>` vuelve a buscar un enlace por su rol.
- **Qué NO tocar:** no «arreglar» una prueba lenta de Docs subiendo el tope; buscar directo.
