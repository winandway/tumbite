## C-ENTREGA-REAL (29 oct 2026) — todos los países

- **Qué se rompió:** el detalle del pedido del cliente decía «Tipo de entrega: Dejar en la puerta» mientras arriba decía «Te lo entregaron en mano» (pedido 5A2F, con cerveza, hecho antes de C-EDAD-EN-MANO).
- **Causa:** la pantalla mostraba siempre lo que se pidió, nunca cómo se entregó.
- **Arreglo:** `entregaMostrada()` en `packages/compartido/src/entregaMostrada.ts`: si ya se entregó manda `entregadoComo` («seguro» cuenta como puerta); si no, lo pedido. La usa `apps/cliente/src/app/order/[id].tsx`.
- **Prueba:** `packages/compartido/src/entregaMostrada.test.ts` (en rojo sin la función).
