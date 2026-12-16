## C-BUSQUEDAS-RECIENTES (2 nov 2026) — todos los países

- **Qué es:** el buscador del cliente muestra las últimas ocho búsquedas bajo la casilla (como DoorDash y Uber Eats); se tocan para repetirlas, se quita una o se borra todo.
- **Cómo funciona:** `packages/compartido/src/busquedasRecientes.ts` (lógica pura) y `apps/cliente/src/app/search.tsx`. Cuenta como búsqueda lo que se confirma: tecla «buscar» o tocar un resultado. Se guarda en el teléfono con la llave `divoox:busquedas-recientes:<cuenta>` (en un teléfono compartido nadie ve las de otro). Un valor roto devuelve lista vacía.
- **Prueba:** `busquedasRecientes.test.ts` (en rojo si la repetida se duplica).
- **Qué NO tocar:** la llave por cuenta y el tope de ocho.
