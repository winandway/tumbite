## C-PLANTILLA-NOMBRE-CABE (6 dic 2026) — todos los países

- **Qué se rompió:** en Configuración → WhatsApp, a 375 px, el nombre largo de la plantilla `divoox_driver_carrera_ya_no_es_tuya` se partía en dos renglones (`word-break: break-all`) y el recorrido del panel en celular dejó main en rojo tras d0543c8529.
- **Qué se hizo:** el nombre va en un solo renglón, recortado con «…» (`.wa-plantillas code` en `rezagados.css`), y entero en el globo (`title`).
- **Cómo comprobar:** `npx vitest run apps/panel/src/panel/plantillaNombreCabe.test.ts` (rojo sin el arreglo) y `e2e/recorrido/panelCelular.spec.ts`.
- **Qué NO tocar:** no volver a `break-all` ni `overflow-wrap: anywhere` en los nombres de plantilla.
