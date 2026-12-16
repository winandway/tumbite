## C-DOCS-404 con la dieta · La dirección de Docs que no existe da 404 de verdad y sale armada (12 dic 2026, unión del tren 15) — todos los países · servidor

- **Qué pasaba al unir:** el 404 de Docs del buscador (C-DOCS-404) no corría con el paquete real: antes de llegar a él, el servidor caía en la portada del sitio (`/_paginas/`) y respondía 200 (la prueba no lo veía porque no tenía portada). Y con la dieta (C-TROZOS-UNA-VEZ), la portada de Docs que se entrega como 404 saldría con las marcas del pie y la barra sin armar.
- **Qué se hizo:** una dirección de Docs no cae en la portada del sitio; el armado de los trozos es una sola función (`armarPagina` en `app.ts`) que se usa en las páginas y en el 404 de Docs.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/app.test.ts apps/servidor/src/trozosPagina.test.ts` (vistas en rojo: la de app.test con la portada del sitio en el paquete daba 200).
- **Qué NO tocar:** no devolver el 404 de Docs sin pasar por `armarPagina`.
