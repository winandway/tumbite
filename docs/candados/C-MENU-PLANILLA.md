## C-MENU-PLANILLA (30 oct 2026) — todos los países

- **Qué es:** el menú de comida desde una hoja de cálculo (plantilla de menú de DoorDash y Uber Eats) y el alta asistida del estudio E2, página 3 (nuestro equipo carga el menú por el restaurante). Lector: `packages/compartido/src/menuPlanilla.ts` (columnas en los dos idiomas y alias comunes, precio en la moneda del restaurante, errores por fila). Rutas: `POST /datos/mi-restaurante/platos/importar` (dueño o manager) y `POST /datos/admin/restaurantes/:id/platos/importar` (equipo, queda en `auditoria_admin` como `menu_importado`). Sin «confirmar» es vista previa. Mismo nombre = se actualiza, nunca se duplica.
- **Pantalla:** `apps/panel/src/panel/ImportarMenu.tsx`, en Menú y en la ficha del restaurante del superadmin.
- **Candados:** `menuPlanilla.test.ts`, `catalogo.test.ts` («menú desde una planilla») e `ImportarMenu.test.tsx`. Guía: Docs → «Cargar el menú desde una planilla».
