## C-FLEX-OPTIMIZAR · El orden sugerido nunca se aplica solo

- Qué: `optimizarRuta` (`packages/compartido/src/flexOptimizar.ts`, puro): vecino más cercano + 2-opt sin romper reglas (ventanas, urgentes), sin coordenadas al final, distancia en línea recta marcada como estimada, sin tiempos. `POST …/optimizar` no escribe; aplicar es `PUT …/orden`, que solo vale antes de salir.
- Candados: `flexOptimizar.test.ts` (12 pruebas, 150 paradas en menos de 1 s) y `flexFase3.test.ts`.
