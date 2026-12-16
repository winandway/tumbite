## C-RESUMEN-1099 (2 nov 2026, bloque G, punto G5) — EE. UU.

- **Qué es:** quién pasa en el año el umbral del formulario 1099-NEC (2.000 dólares, estudios E2 p.11), con la misma cuenta que «Ganancias» y «Tu año» (envío + complemento + propina + bono + propina después de entregar), solo en dólares.
- **Cómo:** `GET /datos/admin/fiscal/1099?anio=` en `rutas/repartidorGrandes.ts` (solo admin; responde `umbral`, `emision: 'apagada'` y la lista); vista `apps/panel/src/panel/Resumen1099.tsx` al final de «Control del dinero» del superadmin.
- **Apagado:** no emite ni envía formularios; eso lo decide el contador (PENDIENTES).
- **Pruebas:** «G5» en `repartidorGrandes.test.ts` (en rojo sin la ruta) y `Resumen1099.test.tsx` (2).
