## C-MAS-EN-LA-APP (31 oct 2026, Richard grabando el video para Apple) — todos los países

- **Qué es:** en la app del restaurante, Más → «Datos del restaurante», «Ganancias», «Equipo» y «Configuración» se abren DENTRO de la app (`apps/restaurante/src/MasPantallas.tsx`), como DoorDash Merchant; antes mandaban a la web. Solo el alta de cobros en Stripe se abre afuera (es de Stripe). Formularios con borrador; contraseñas nunca en el borrador; quitar a un miembro va en los tres puntos.
- **Prueba:** `packages/compartido/src/cuentaEnLaApp.test.ts` (comprobada en rojo).
