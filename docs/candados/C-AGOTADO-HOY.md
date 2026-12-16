## C-AGOTADO-HOY (30 oct 2026) — todos los países

- **Qué es:** como DoorDash Merchant, un plato se agota «por hoy» (vuelve solo) o «sin fecha». Columna `platos.agotado_hasta` (vía COLUMNAS) con la medianoche del restaurante en UTC (`limitesDelDia`); la tarea del reloj `platos_vuelven` (`volverPlatosAgotados`) los reactiva. Panel: «Agotado por hoy» en los tres puntos; app: «Agotado por hoy» y «Agotado sin fecha».
- **Candados:** `catalogo.test.ts` («agotado por hoy») y `Menu.test.tsx` (en rojo sin el cambio). Guía: Docs → «Marcar un plato como agotado».
