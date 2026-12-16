## C-TIENDA-SIN-ALERGIAS · el carrito de una tienda no pide alergias (9 dic 2026) — todos los países

- **Qué se rompió:** el carrito de un mercado, farmacia o recargadora pedía «Alergias (maní, mariscos…)».
- **Qué se hizo:** `cart.tsx` esconde la casilla si `carrito.esTienda` y no manda las de un borrador viejo. Prueba `tiendaSinAlergias.test.ts` (vista en rojo).
