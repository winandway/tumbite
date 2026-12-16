## C-RENDIMIENTO-REST (29 oct 2026) — todos los países

- **Qué faltaba:** el tablero del restaurante no tenía horas ni días fuertes, clientes nuevos frente a los que repiten, ni cancelados (estándar de DoorDash Merchant y Uber Eats Manager).
- **Arreglo:** `rendimientoRestaurante()` (`packages/compartido/src/rendimiento.ts`, en la hora del restaurante); `GET /datos/restaurante/tablero` suma `porHora`, `porDia`, `clientes`, `canceladosMes` y `zonaHoraria`. Se ve en el panel (`TableroRestaurante.tsx`) y en la app (`apps/restaurante/src/Estadisticas.tsx`). Docs: guía «dashboard».
- **Pruebas:** `compartido/rendimiento.test.ts`, «C-TABLERO-REST» en `rutas/operacion.test.ts`, `panel/TableroRestaurante.test.tsx`.
