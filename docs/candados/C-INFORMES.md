## C-INFORMES (29 oct 2026) — todos los países

- **Qué faltaba:** no había informe por rango de fechas ni forma de bajarlo para la contabilidad.
- **Arreglo:** `GET /datos/admin/informes?desde&hasta[&formato=csv]` (`apps/servidor/src/rutas/informes.ts`): por ciudad y moneda (nunca mezcla monedas), pedidos, entregados, cancelados, ventas, cobrado, propinas y lo que queda para la plataforma. El CSV escapa comas y comillas y nunca deja una celda que la hoja de cálculo lea como fórmula (`celdaCsv`). Pantalla: superadmin → «Informes» (`SuperInformes.tsx`), con el rango guardado como borrador.
- **Pruebas:** `rutas/informes.test.ts`, `panel/SuperInformes.test.tsx`.
