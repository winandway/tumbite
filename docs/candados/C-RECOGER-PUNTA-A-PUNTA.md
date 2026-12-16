## C-RECOGER-PUNTA-A-PUNTA (2 nov 2026, BRE-7) — todos los países

- **Qué protege:** «Recoger en el local» completo en el navegador: el cliente elige «Recojo en el local», paga (Stripe simulado), ve su PIN; el restaurante acepta, marca listo y entrega en SU APP con el PIN; un PIN equivocado no entrega; la tarjeta se cobra al entregar (liquidación por el total) y no hay pago de repartidor.
- **Dónde:** `e2e/recorrido/recogerCompleto.spec.ts` (en y es), corre en cada `npm run recorrido`. Con `CAPTURAS=1` rehace las capturas `cliente-recoger-*` y `restapp-recoger-pin` de las guías de recogida.
- **Arreglo que fijó:** en la recogida, la tarjeta del PIN decía «El repartidor lo necesita para entregarlo en mano»; ahora dice «Muéstralo en el mostrador cuando recojas tu pedido» (`tuPinRecoger` en `apps/cliente/src/app/order/[id].tsx`). Comprobado en rojo antes del arreglo.
