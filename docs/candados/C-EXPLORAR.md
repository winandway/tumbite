## C-EXPLORAR (30 oct 2026) — todos los países

- «Más» (`apps/cliente/src/app/service/[id].tsx` con id «mas») muestra todos los servicios en grupos, como «Services» de Uber: `agruparServicios` y `GRUPOS_EXPLORAR` en `packages/compartido/src/servicios.ts` (viajes, pedidos, envíos y «otros» para lo que el código no conoce; «Más» nunca se lista a sí mismo). Debajo sigue «Ver tiendas».
- Ficha: `docs/investigaciones-rea/2026-10-30-mas.md`. Pruebas: `servicios.test.ts` y `e2e/recorrido/mas.spec.ts` (captura en `docs/capturas/mas-servicios-*.png`).
