## C-DESPACHO-LIVIANO · preguntar por las ofertas no prepara la vista de elegibles si no hay viaje (18 dic 2026, Gerencia) — todos los países · servidor

- **Qué pasaba:** las Driver de antes de la pregunta corta preguntan por sus ofertas (`GET /datos/conductor/operaciones/ofertas`) cada cinco segundos. Cada pregunta corría `viajePorMoverSql` («¿hay un viaje que mover?»), que arrastra la vista de conductores elegibles. En D1 cada pregunta se vuelve a preparar: unos 2,2 ms de la base, unas 55.000 veces al día en la vista previa, cerca del 10 % de su tiempo, aunque no hubiera ningún viaje.
- **Qué se hizo:** `moverDespachoSiToca` (`apps/servidor/src/rutas/viajes.ts`) mira primero `HAY_VIAJE_POR_MOVER_SQL`, que no usa la vista. Esa consulta comprueba que el conductor no tenga ocupación ni oferta abierta, y que en su zona haya un viaje buscando sin oferta abierta. Son condiciones de `viajePorMoverSql`: si una falla, esa consulta tampoco hallaría nada. La vista solo se prepara cuando sí puede haber un viaje. La zona de la vista (`d.zona_id`) es la del conductor.
- **Medido en la vista previa (18 dic 2026):** preparada de nuevo, la pregunta previa cuesta unos 0,2 ms y la de la vista unos 1,5 ms.
- **Cómo comprobar (vista en ROJO):**
  - `apps/servidor/src/despachoLiviano.test.ts`: sin ningún viaje buscando, el sondeo de ofertas no toca la vista. Falla con la versión de antes.
  - Que el viaje se siga moviendo lo cuidan «el conductor libre que pregunta por sus ofertas recibe el viaje que tiene al lado» y «la oferta cerrada no mueve nada…». Fallan si la pregunta previa dice siempre que no.
- **Qué NO tocar:**
  - No quitar la pregunta previa.
  - No agregarle condiciones que `viajePorMoverSql` no tenga: dejaría viajes sin mover.
  - Si cambia `viajePorMoverSql`, revisar que la pregunta previa siga siendo una condición necesaria de esa consulta.
