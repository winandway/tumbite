## C-CIERRES-A-LA-VISTA · cada viaje cerrado dice por qué terminó (7 dic 2026, Richard) — todos los países

- **Qué pasaba.** «Pedidos en curso» mostraba una lista de «Cancelado» y «No se presentó» sin decir quién canceló ni cuándo; lo completado no se podía ver aparte.
- **Qué se hizo.** Pieza única `packages/compartido/src/cierresViaje.ts` (causa y texto); el servidor manda `cierre` en cada viaje y la ruta `GET /admin/pedidos/cierres` (resumen por causa, con alcance); el panel tiene Vivos · Completados · Cancelados · Todos y el resumen «Qué pasó con los viajes» (`ResumenCierres.tsx`). «Cerrados» sigue valiendo en el servidor para filtros guardados viejos.
- **Cómo comprobar.** `cancelacionJusta.test.ts` («qué pasó con cada viaje»), `packages/compartido/src/cierresViaje.test.ts`, `apps/panel/src/panel/resumenCierres.test.tsx`.
- **Qué NO tocar.** «No se presentó» queda como `terminada` en la operación: Completados filtra por el estado del viaje (`terminado`), nunca por el estado general.
