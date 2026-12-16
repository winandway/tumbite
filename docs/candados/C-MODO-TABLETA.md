## C-MODO-TABLETA (29 oct 2026) — todos los países

- **Qué faltaba:** en el panel web (lo que muchos restaurantes abren en una tableta) la pantalla se apagaba y el botón de salir quedaba a la vista. La app del restaurante ya usaba `useKeepAwake`.
- **Arreglo:** `apps/panel/src/panel/modoTableta.ts` (`useModoTableta`): pantalla completa, candado de pantalla encendida del navegador (Screen Wake Lock, se vuelve a pedir al volver a la pestaña) y clase `modo-tableta` en el body que esconde `.cabecera` y `.panel-menu`. Botón «Modo tableta» en Pedidos, que también enciende la alarma. Docs: guía «tablet-mode».
- **Prueba:** `apps/panel/src/panel/modoTableta.test.tsx` (comprobada en rojo quitando el volver a pedir el candado).
