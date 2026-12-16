## C-SONDEO-DEL-SERVIDOR · el servidor dice a Driver cada cuánto preguntar, y lo que cambia poco va en un carril lento (16 dic 2026, Gerencia, emergencia por base saturada) — todos los países · servidor y Driver

- **Qué se rompió:** con 69 conductores conectados, la base se saturó (36 «overloaded» en dos minutos a las 16:53 UTC del 16 dic). Cada Driver hacía de 5 a 7 llamadas cada 5 s, unas 80 peticiones por segundo, y el ritmo estaba fijo dentro de la app: el servidor no podía bajarlo sin una compilación nueva.
- **Causa real:** el sondeo de 5 s traía todo en cada vuelta: estado, ofertas, viaje en curso, panel de servicios, billetera y ruta de Flex.
- **Qué se hizo:**
  - `GET /datos/repartidor/estado` trae `sondeoMs` y `sondeoLentoMs` (`apps/servidor/src/sondeoDriver.ts`). Salen de la fila `driver_sondeo` de `config`, por ejemplo `{"rapidoMs":8000,"lentoMs":60000}`, con memoria de 60 s. Por defecto son 5 s y 30 s.
  - Driver (`apps/repartidor/src/Inicio.tsx`, `sondeoRitmo.ts`) pregunta el estado, las ofertas y el viaje en curso cada `sondeoMs`.
  - El panel de servicios, la billetera y la ruta de Flex van cada `sondeoLentoMs`. Cualquier otra recarga (tras conectar, aceptar o terminar, con un aviso o al volver a la app) trae todo en el acto.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/sondeoDriver.test.ts`; con el estado anterior, sin los campos, fallan las dos. `apps/repartidor/src/sondeoRitmo.test.ts` cubre los topes y el carril lento. Con carga alta, el equipo sube los valores en `config` y la app nueva los respeta en un minuto.
- **Qué NO tocar:**
  - El carril rápido nunca pasa de 15 s, porque una oferta no puede llegar tarde.
  - El lento nunca va más seguido que el rápido.
  - Las acciones del conductor siempre recargan todo.
