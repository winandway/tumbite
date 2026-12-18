## C-SONDEO-LIVIANO · la pregunta corta de cada app lee la sesión una sola vez (18 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** en la vista previa, con 300 conductores, la pregunta corta del Driver (cada cinco segundos) era el 59 % del tiempo de la base: 4,7 ms por pregunta, frente a 0,4 ms de cualquier lectura normal. Nadie lo veía, porque se mide por número de llamadas y es una sola.
- **Causa real:** la consulta arma «quién pregunta» (`yo`: la sesión y, si actúa como dueño, su negocio) con tablas comunes encadenadas. SQLite copiaba esa parte dentro de cada una de sus subconsultas: la del Driver buscaba la sesión trece veces por pregunta, la del restaurante cinco, la de un pedido o un viaje tres.
- **Qué se hizo:** `yo` va `MATERIALIZED` y en una sola lectura por la sesión (`preguntaCorta.ts`, constante `YO`). La sesión y el negocio salen juntos en un `LEFT JOIN`, con el negocio buscado por la sesión. Las cuatro consultas leen la sesión una vez; la del Driver pasa de 164 pasos a 121.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/preguntaCorta.test.ts`, «cada consulta busca la sesión una sola vez». Con la consulta de antes: driver 13, restaurante 5, pedido 3, viaje 3. Las 23 pruebas de la pregunta corta siguen igual: respuesta, sello y filas leídas.
- **Qué NO tocar:**
  - No quitar `MATERIALIZED` de `yo`.
  - No materializar una parte que se una con `usuarios` o `duenos_negocio` sin la sesión: SQLite recorre entonces todos los restaurantes (1 401 filas en la prueba con volumen).
  - Lo que se agregue a la pregunta corta usa `yo.u`, nunca vuelve a leer `sesiones`.
