## C-ENLACES-ABREN-APP · contraste del botón «Abrir» (29 nov 2026) — todos los países

- El botón «Abrir» de la franja «Abrir en la app» era blanco sobre el rojo principal (4,0:1) y la revisión de accesibilidad frenaba la publicación. Ahora usa el rojo oscuro de apoyo de Divoox (#C20A1A, 5,9:1). Candado `apps/panel/src/abrirAppContraste.test.ts` (rojo comprobado con el color de antes). La lógica de los enlaces no se tocó.

- **Idioma (1 dic 2026):** la franja decidía el idioma por la etiqueta de la página, y Divoox Driver en inglés se sirve con lang="es": a quien usa la app en inglés le salía «Ábrelo en la app». Ahora manda la elección guardada de la persona (`tumbite.idioma`), después la dirección (/es/…), la página y el celular. Rojo comprobado en `apps/panel/src/abrirAppIdioma.test.ts`. No tocar: no volver a decidir solo por `lang`.
