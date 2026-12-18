## C-SERVICIOS-DESDE-LA-CENTRAL · solo la central decide qué servicios atiende el código (18 dic 2026, hallado al probar C-MODO-VISITANTE) — Venezuela y todos · servidor

- **Qué se rompía:** en la base de un estado, Moto salía «no disponible» aunque estaba abierto en la central.
- **Causa real:** cada base calculaba en su arranque qué servicios atiende el código (`servicios_implementados`), y la de un estado lo hacía sin las aperturas por país, así que los dejaba fuera.
- **Qué se hizo:** `sincronizarServicios` corre solo en la central (`esquema.ts`, celda «DB»). `servicios_implementados` entró a `TABLAS_GLOBALES` y llega a cada estado por la réplica. Un estado nunca suspende un servicio por su cuenta.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/rutas/modoVisitante.test.ts`. En ROJO: la cotización en Valencia daba 409 «servicio no disponible en tu ciudad».
- **Qué NO tocar:** la lista de lo que atiende el código se decide en un solo lugar.
