## C-RUTA-SIN-BARRA (31 oct 2026) — todos los países

- **Qué se veía:** al entrar al panel del restaurante por «/panel/» (con barra final) salía «Esta sección llega en el siguiente paso» en vez del tablero.
- **Arreglo:** `sinBarraFinal` en `apps/panel/src/ruta.ts`: la dirección se lee sin la barra del final (salvo «/»). Prueba `apps/panel/src/ruta.test.tsx`.
