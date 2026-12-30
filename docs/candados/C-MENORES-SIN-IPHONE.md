## C-MENORES-SIN-IPHONE · La app de viajes del iPhone no ofrece viajes para un menor (30 dic 2026, dictamen del auditor de tiendas) — todos los países · solo Divoox en iPhone

- **Qué pasaba:** «Viajes fijos» ofrecía «Es para un menor» también en el iPhone, en moto y sin preguntar la edad, en una app que se presenta para adultos. La ayuda decía que el viaje no puede empezar sin el PIN, y el adulto puede confirmarlo desde su app.
- **Qué se hizo:** en la variante solo viajes (`EXPO_PUBLIC_DIVOOX_VARIANTE=viajes`) el interruptor no sale y un borrador viejo no lo cuela. Un viaje de menor creado en otra app se sigue viendo y editando con su nombre y su PIN. El texto de la ayuda dice lo que de verdad pasa.
- **Cómo comprobar (vista en ROJO):** `npx vitest run apps/cliente/src/viajes/pantallasFijos.test.ts`.
- **Falta (no es de esta app):** Android y la web siguen ofreciendo moto para un menor sin preguntar la edad; la política de privacidad no nombra los datos del menor.
- **Qué NO tocar:** no volver a ofrecerlo en el iPhone sin otro dictamen del auditor de tiendas.
