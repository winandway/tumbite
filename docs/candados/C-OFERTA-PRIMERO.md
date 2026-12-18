## C-OFERTA-PRIMERO · la oferta de viaje llega a Driver en una sola ida y vuelta (18 dic 2026, emergencia del lanzamiento de Valencia, Gerencia) — todos los países · Driver

- **Qué pasaba:** en el lanzamiento de Valencia las ofertas se veían en Driver entre 13 y 21 s después de creadas, y duran 35 s.
  - Medido en producción, de 10:18 a 14:10 UTC, solo con lectura: de 18 ofertas, 10 se vieron. Siete entre 1 y 9 s, y tres entre 13 y 28 s.
  - El servidor no tenía la culpa. La pregunta corta marca la oferta nueva como cambio en la pregunta siguiente, como mucho a los 5 s. Lo prueba «una oferta creada por otro cambia el sello del conductor».
- **Causa real:** la carga de Driver iba en fila. Primero el estado, luego las ofertas de comida, luego el viaje actual y, al final, las ofertas de viaje. Con la red de Venezuela son tres o cuatro idas y vueltas, de 2 a 4 s, antes de ver la oferta.
- **Qué se hizo:**
  - `apps/repartidor/src/cargaViva.ts` (`cargaViva`) lleva el orden de esas lecturas.
  - Si en la carga anterior el conductor estaba conectado y libre (`libreAntes`, un ref en `Inicio.tsx`), las ofertas de viaje se piden a la vez que el estado y se muestran apenas llegan.
  - Al final se decide como siempre: con un viaje en curso, desconectado u ocupado, quedan vacías.
  - No hay ni una petición de más: la de las ofertas ya se hacía en ese caso, ahora solo sale antes.
  - Con el conductor desconectado antes, no se piden por adelantado.
- **Cómo comprobar (vista en ROJO):** `cd apps/repartidor && npx vitest run src/ofertaPrimero.test.ts`. Cada petición tarda 400 ms. Con el orden de antes, la oferta se veía a los 1,6 s y la prueba falla; ahora se ve a los 0,4 s.
- **Qué NO tocar:**
  - No volver a poner las ofertas de viaje al final de la fila.
  - No pedirlas por adelantado cuando el conductor no estaba libre (sería una petición de más en cada vuelta).
  - La regla «el viaje en curso manda» sigue en `libreParaViaje`.
- **Lo que esto no arregla:** con la app en segundo plano Driver no pregunta nada. La oferta llega solo por el aviso al celular, y eso lo lleva la sesión del despacho.
