## C-REPARTIDOR-UN-TELEFONO: un repartidor, un solo teléfono (8 nov 2026, Richard) — todos los países

- **Qué se rompió:** en la prueba de las tres apps, Richard entró con la misma cuenta de repartidor en dos teléfonos y los dos recibieron la misma oferta.
- **Qué se hizo:** `rutas/cuentas.ts` (`/entrar`): si la cuenta es de repartidor, al entrar se borran sus otras sesiones; el teléfono anterior recibe 401 y vuelve a la pantalla de entrar. Como Uber y DoorDash. Clientes, restaurantes y empresas siguen pudiendo tener varias pantallas.
- **Candado:** `cuentas.test.ts` bloque C-REPARTIDOR-UN-TELEFONO (comprobada en rojo).
