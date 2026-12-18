## C-LIBRO-UNA-PIEZA · el libro del dinero tiene una sola puerta: `escribirEnLibro` (18 dic 2026, Gerencia: «la pieza única del libro, con su candado contra consultas sueltas») — todos los países · servidor

- **Qué se rompía:** veintitrés archivos escribían en el libro cada uno por su lado (cuarenta y cinco sentencias sueltas). Con el dinero repartido en varias bases, no había un solo lugar donde mirar ni donde cuidar que el libro solo agregue filas.
- **Causa real:** cada función nueva de dinero copiaba su propio `INSERT INTO libro`.
- **Qué se hizo:**
  - `escribirEnLibro(db, sql)` en `internacional/libro.ts` es la única puerta. Solo deja pasar sentencias que AGREGAN filas al libro, una por vez. Rechaza un cambio, un borrado, dos sentencias juntas o una tabla que no sea el libro.
  - Las cuarenta y cinco escrituras pasaron por ella SIN cambiar ni una letra de su SQL. Su condición de siempre (solo si alcanza, una vez por referencia) sigue igual.
  - Que el dinero sea de una cuenta que vive en esa base lo cuida la base misma (C-DINERO-SIN-REFLEJOS). Que nadie cambie ni borre filas, los disparadores del libro (`esquemaFlex.ts`).
  - Exentos, con su motivo escrito en la prueba: los disparadores de la base de `esquemaAgentes.ts`, que asientan la venta y el cobro del agente en el mismo instante que su fila.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/libroUnaPieza.test.ts`. Recorre todo el servidor. En ROJO, al devolver una sola escritura de `regaloTodas.ts` a la forma suelta, la prueba la señaló («regaloTodas.ts: … db.prepare(`INSERT OR IGNORE INTO libro …»).
- **Qué NO tocar:** nunca se escribe en el libro con `.prepare` directo, ni se agrega un archivo a los exentos para que «pase». Una función nueva de dinero usa `escribirEnLibro` (o las ayudas de `libro.ts`, que pasan por ella).
