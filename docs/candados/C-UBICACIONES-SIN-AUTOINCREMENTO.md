## C-UBICACIONES-SIN-AUTOINCREMENTO · cada punto del GPS escribe dos filas, no tres (9 dic 2026) — todos los países · servidor

- **Qué se rompió:** el 8 dic la base de producción escribió 78.416 filas (tope 10.000). La que más: `INSERT INTO ubicaciones_recientes`, 20.688 filas de 6.896 puntos, tres por punto. Reparto completo en `docs/ESCRITURAS-BASE-2026-12-09.md`.
- **Causa real:** la tabla nació con `AUTOINCREMENT`, y cada punto escribía también el contador interno `sqlite_sequence`.
- **Qué se hizo:** `apps/servidor/src/esquemaUbicaciones.ts` rehace la tabla sin `AUTOINCREMENT`, una sola vez y sin perder filas, dentro de `migrarCompleto`. `schema.sql` ya la crea así. El id sigue subiendo porque nunca se borra la fila más nueva. El despacho no cambia: mismos puntos guardados, mismas lecturas.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/servidor/src/ubicacionesSinAutoincremento.test.ts`. Sin el cambio, un punto deja fila en `sqlite_sequence` y la prueba falla.
- **Qué NO tocar:** no volver a poner `AUTOINCREMENT` en tablas que se escriben a cada rato. Para ver cuántas filas escribe cada consulta, `node scripts/vigilancia/escrituras-base.mjs AAAA-MM-DD`.
