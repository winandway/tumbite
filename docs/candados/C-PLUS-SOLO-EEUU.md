## C-PLUS-SOLO-EEUU · El carrito decide Plus y saldo de regalo por el país, no por la moneda (14 nov 2026) — Venezuela y EE. UU.

- **Qué se rompió:** `cart.tsx` aplicaba Plus y el saldo de regalo con `moneda === 'USD'`; El Vigía cobra en dólares y la app mostraba un descuento que el servidor (que usa `enEeuu`) no aplica.
- **Cómo funciona:** `const enEeuu = pais?.tarjetaActiva ?? moneda === 'USD'` (el servidor manda `tarjetaActiva: pais === 'US'` en `/datos/pais`).
- **Prueba:** `apps/servidor/src/plusSoloEeuuApp.test.ts` (en rojo con el carrito anterior).
