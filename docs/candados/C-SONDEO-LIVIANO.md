## C-SONDEO-LIVIANO · la pregunta corta de cada app lee la sesión una sola vez (18 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** en la vista previa, con 300 conductores, la pregunta corta del Driver (cada cinco segundos) era el 59 % del tiempo de la base: 4,7 ms por pregunta, frente a 0,4 ms de cualquier lectura normal. Nadie lo veía, porque se mide por número de llamadas y es una sola.
- **Causa real:** la consulta arma «quién pregunta» (`yo`: la sesión y, si actúa como dueño, su negocio) con tablas comunes encadenadas. SQLite copiaba esa parte dentro de cada una de sus subconsultas: la del Driver buscaba la sesión trece veces por pregunta, la del restaurante cinco, la de un pedido o un viaje tres.
- **Qué se hizo:** `yo` va `MATERIALIZED` y en una sola lectura por la sesión (`preguntaCorta.ts`, constante `YO`). La sesión y el negocio salen juntos en un `LEFT JOIN`, con el negocio buscado por la sesión. Las cuatro consultas leen la sesión una vez; la del Driver pasa de 164 pasos a 121.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/preguntaCorta.test.ts`, «cada consulta busca la sesión una sola vez». Con la consulta de antes: driver 13, restaurante 5, pedido 3, viaje 3. Las 23 pruebas de la pregunta corta siguen igual: respuesta, sello y filas leídas.
- **Qué NO tocar:**
  - No quitar `MATERIALIZED` de `yo`.
  - No materializar una parte que se una con `usuarios` o `duenos_negocio` sin la sesión: SQLite recorre entonces todos los restaurantes (1 401 filas en la prueba con volumen).
  - Lo que se agregue a la pregunta corta usa `yo.u`, nunca vuelve a leer `sesiones`.
- **Segunda vuelta (18 dic 2026): la pregunta se prepara liviana.**
  - Medido en la vista previa: la pregunta de Driver tardaba 0,15 ms al repetirse en la misma llamada y 2,6 ms cada vez que D1 tenía que prepararla de nuevo, que es lo que pasa en cada sondeo. Casi 2 ms eran de preparar la vista de los conductores elegibles («¿hay un viaje que mover?»), aunque no hubiera ningún viaje.
  - Ahora la pregunta solo dice si en la zona del conductor hay un viaje buscando sin oferta abierta (`hay_viaje_buscando`). Qué viaje mover se pregunta aparte (`VIAJE_POR_MOVER`), y solo si lo hay y el conductor está libre, sin viaje propio ni oferta abierta: son las mismas condiciones de esa consulta, así que sin ellas no hallaría nada.
  - Preparar la pregunta de Driver baja de 1.638 a 842 instrucciones.
  - Prueba: «la pregunta de Driver se prepara liviana: sin la vista de elegibles adentro» (`preguntaCorta.test.ts`). En ROJO con la versión anterior. «Un viaje que busca conductor se le ofrece al conductor libre que pregunta» falla si el viaje deja de moverse.
  - Qué NO tocar: no volver a meter `viajePorMoverSql` ni la vista de elegibles dentro de la pregunta corta.
- **«Qué te falta» pregunta una vez a la vista de elegibles (18 dic 2026).** Antes la preguntaba dos veces en la misma consulta («¿recibe algo?» y «¿recibe algo que no sea Comida?»), unos 3,4 ms de la base por lectura. Ahora sale un nivel (`nivel_elegible`: 1, solo Comida; 2, algún otro servicio) y de ahí las dos respuestas. Prueba: `queTeFaltaElegible.test.ts`, que compara las dos reglas en cada conductor y mira «recibe viajes». En ROJO si cualquiera de las dos respuestas se rompe.
