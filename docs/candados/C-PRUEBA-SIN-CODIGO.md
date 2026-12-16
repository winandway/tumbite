## C-PRUEBA-SIN-CODIGO (BRF-4, 2 nov 2026). Todos los países.

- **Qué se rompía y cómo se veía:** en la app del restaurante, el pedido de prueba (C-PEDIDO-PRUEBA) marcado «listo» decía debajo de «Listo para recoger» la ayuda del código QR («muestra el código al repartidor»), aunque el de prueba no tiene QR ni repartidor.
- **Causa real:** en `apps/restaurante/src/Inicio.tsx` la línea de ayuda solo miraba `p.entrega !== 'recoger'`, no `p.prueba` (el QR de debajo ya lo miraba desde BRE-R).
- **Arreglo:** la condición es `p.entrega !== 'recoger' && !p.prueba`.
- **Commit:** 5e2706d7e.
- **Prueba (agregada el 2 nov, comprobada en rojo revirtiendo el arreglo en una copia aparte):** `apps/servidor/src/restauranteInicioBrf4.test.ts`, «BRF-4…» (mira el código de la app: la ayuda del QR exige `!p.prueba`).
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/restauranteInicioBrf4.test.ts`. En pantalla: «Enviar un pedido de prueba», aceptarlo, marcarlo listo: solo sale «Así se ve un pedido listo…» y «Terminar la prueba».
- **Qué NO tocar:** todo lo de recogida (QR, foto de recogida, repartidor) se apaga con `p.prueba`; no se le agrega un código de mentira al de prueba.
