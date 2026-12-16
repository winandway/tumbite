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

### C-SONDEO-UNA-LLAMADA (misma emergencia, orden de Gerencia: de 5-7 llamadas cada 5 s a unas 2)

- `GET /datos/conductor/sondeo` (`apps/servidor/src/app.ts`) junta en UNA llamada el estado, las ofertas de comida, el viaje en curso y las ofertas de viaje. Cada parte es la misma ruta de siempre, con su sesión y sus candados, y las reglas son las que usaba la app: ofertas solo si está conectado y libre, y ofertas de viaje solo sin viaje en curso. Un estado que no es 200 sale tal cual (sesión terminada).
- Driver (`traerVueltaRapida` en `apps/repartidor/src/sondeoRitmo.ts`) la usa en el carril rápido. Con un servidor que no la tiene (404) vuelve a las cuatro llamadas de antes.
- Medido en `apps/repartidor/src/sondeoRitmo.test.ts`: un conductor conectado y libre pasa de unas 72 llamadas por minuto a 18 (unas 1,5 cada 5 s). Con la ruta vieja, la misma prueba da 55: es el rojo.
- **Qué NO tocar:** las ofertas de comida que fallan siguen haciendo fallar la vuelta, como antes: el sondeo espacia y no se pierde una oferta en silencio. El viaje en curso sin conexión no desaparece (C-VIAJE-SIN-SENAL).

- **Ajuste (17:20 UTC):** el panel de servicios va en la llamada rápida, no en el carril lento. Con C-DRIVER-MEMORIA-POR-CONDUCTOR ya es barato: lo pesado sale de la memoria y lo que cambia desde afuera (lo que lleva, conectado) se ve en 5 s. El carril lento queda para la billetera y la ruta de Flex. Medido: 16 llamadas por minuto (antes unas 72); con un servidor viejo, 65.
