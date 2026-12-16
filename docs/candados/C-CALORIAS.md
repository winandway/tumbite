## C-CALORIAS (2 nov 2026) — EE. UU.

- **Qué es:** calorías opcionales por plato, como Uber Eats: el restaurante las escribe en el menú (panel y app) y el cliente ve «$12.00 · 520 cal» junto al precio.
- **Cómo funciona:** columna `platos.calorias` (INTEGER, por COLUMNAS en `apps/servidor/src/esquema.ts`). `esquemaPlato` la acepta entre 0 y 10.000 o `null`; POST y PUT de `/datos/mi-restaurante/platos` la guardan y `aPlato` la devuelve.
- **Prueba:** `apps/servidor/src/caloriasPlato.test.ts` y `apps/panel/src/panel/Menu.test.tsx` (en rojo sin el cambio).
- **Qué NO tocar:** los DOS editores (panel `Menu.tsx` y app `apps/restaurante/src/MiMenu.tsx`) mandan `calorias`; si uno deja de mandarla, el PUT la borra al editar el plato.
