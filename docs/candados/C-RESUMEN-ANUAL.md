## C-RESUMEN-ANUAL (29 oct 2026) — EE. UU. primero; los demás países con su moneda

- **Qué es:** «Tu año» en Ganancias del Driver (como el resumen de Dasher): por mes, entregas, distancia estimada (km y millas) y lo ganado por moneda, con CSV para el contador.
- **Cómo:** `resumenAnual` y `csvResumenAnual` en `packages/compartido/src/resumenAnual.ts`; `GET /datos/repartidor/resumen-anual?anio=` en `rutas/repartidorGrandes.ts` (misma cuenta que «Ganancias»); tarjeta `apps/repartidor/src/grandes/ResumenAnual.tsx` (CSV con el Compartir del teléfono). Docs: «year-summary».
- **Honestidad:** la distancia es `pedidos.distancia_km` (restaurante → cliente en línea recta), NO el camino recorrido: así se dice en la app y en Docs. Medir el camino real necesita GPS en segundo plano (pendiente de la auditoría, punto 23).
- **Prueba:** `compartido/resumenAnual.test.ts` y `rutas/repartidorGrandes.test.ts` (C-RESUMEN-ANUAL).
