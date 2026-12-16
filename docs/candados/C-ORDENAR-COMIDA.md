## C-ORDENAR-COMIDA (2 nov 2026) — todos los países

- **Qué es:** en la lista de Comida, además de «Solo abiertos», «Más cerca» y «Más rápido»: «Mejor calificados» (los nuevos sin calificación pública al final), «Menos de 30 min» y «4,5 o más», como Uber Eats.
- **Cómo funciona:** `filtrarRestaurantes` en `packages/compartido/src/filtrosComida.ts`. «Menos de 30 min» usa el extremo largo que promete la tarjeta (preparación + 20 min, `MINUTOS_ENTREGA_EXTRA`), para no prometer de más; en «Recoger» no aparece.
- **Prueba:** «C-ORDENAR-COMIDA» en `filtrosComida.test.ts` (en rojo si se usa solo la preparación).
