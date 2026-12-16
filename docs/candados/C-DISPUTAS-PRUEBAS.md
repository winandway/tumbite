## C-DISPUTAS-PRUEBAS (29 oct 2026) — todos los países

- **Qué faltaba:** las disputas (contracargos) ya llegaban por el aviso de Stripe y se veían con su plazo, pero las pruebas había que juntarlas a mano.
- **Arreglo:** `pruebasDisputa` en `apps/servidor/src/disputas.ts` arma, con los nombres de campo de Stripe y en inglés, los hechos guardados del pedido: cliente y correo, platos, dirección, fecha de entrega, cómo se entregó, metros por GPS, si hay foto, calificación y lo ya devuelto. `GET /datos/admin/disputas/:id/pruebas` las muestra; `POST` las guarda en la disputa de Stripe con `submit=false` (BORRADOR): las envía una persona desde Stripe. Superadmin: botón «Pruebas» en Control de dinero → Disputas.
- **No tocar:** nunca `submit=true` automático (una vez enviadas no se pueden cambiar).
- **Prueba:** `apps/servidor/src/devolucionesDisputas.test.ts` y `apps/panel/src/panel/ControlDinero.test.tsx` (C-DISPUTAS-PRUEBAS).
