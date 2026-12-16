## C-FLEX-MARGEN (13 nov 2026, Richard) — todos los países

- **Qué se veía:** en `/panel/business`, «Mis empresas» y «Crear empresa» de Divoox Flex salían pegadas al borde izquierdo, sin margen, con los títulos casi cortados.
- **Causa:** `.contenido-flex` quita el relleno del contenedor porque la vista de una empresa trae su propio menú lateral; las páginas sin menú (lista, crear empresa, invitación) se quedaban sin ningún relleno.
- **Arreglo:** `apps/panel/src/estilos.css`, regla `.contenido-flex > section.flex-panel` (centrada, ancho máximo 880, relleno 32/24 y 24/16 en celular).
- **Cómo se comprueba:** `e2e/recorrido/flexMargen.spec.ts` (computadora y celular), comprobada en rojo quitando la regla. Capturas en `docs/capturas/recorrido/flex-margen-*.png`.
