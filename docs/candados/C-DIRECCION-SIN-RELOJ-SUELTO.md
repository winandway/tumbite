## C-DIRECCION-SIN-RELOJ-SUELTO · la casilla de dirección no deja un reloj vivo al cerrar la pantalla (8 dic 2026) — todos los países · panel y web

- **Qué se rompió:** la segunda pasada de la verificación de main del 8 dic (corrida 48123542522) terminó en rojo con todas las pruebas verdes: «Uncaught Exception: window is not defined» desde `lugares.ts` (`cerrar`) al terminar `FormEspera.test.tsx`. Causa real: `CampoDireccion` cerraba la lista con un `setTimeout` de 200 ms al perder el foco y nunca lo cancelaba; si la pantalla se cerraba antes, el reloj tocaba un componente que ya no existía.
- **Qué se hizo:** el reloj vive en una referencia, se reemplaza en cada salida de la casilla y se cancela al desmontar (`apps/panel/src/sitio/CampoDireccion.tsx`).
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/panel/src/sitio/CampoDireccion.test.tsx -t RELOJ-SUELTO`: sin el arreglo queda 1 reloj vivo; con él, 0.
- **Qué NO tocar:** no volver a un `setTimeout` suelto en `onBlur`.
