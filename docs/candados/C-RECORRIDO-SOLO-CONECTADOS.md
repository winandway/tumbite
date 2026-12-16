## C-RECORRIDO-SOLO-CONECTADOS: la limpieza del recorrido solo toca a los repartidores conectados (11 nov 2026, parte de consumo de YaDominios) — todos los países

- **Qué se rompió:** el 10 nov la base de pruebas subió a 12.420 filas escritas; la consulta culpable fue `UPDATE repartidores SET conectado = 0 WHERE zona_id = 'US-FL-MIAMI' …`, con 106.860 filas tocadas.
- **Causa real:** el recorrido automático (carpeta `e2e/recorrido`) desconecta a los repartidores de Miami antes de cada caso. La consulta reescribía a TODOS los repartidores de prueba acumulados en esa zona, aunque ya estuvieran desconectados, con sus índices.
- **Arreglo:** las cuatro limpiezas llevan `WHERE conectado = 1 AND …`: solo se escribe lo que cambia.
- **Prueba:** `packages/compartido/src/recorridoNoPisa.test.ts` (segundo bloque), comprobada en rojo quitando el filtro (4 fallos).
- **No tocar:** no quitar `conectado = 1` de esas limpiezas ni agregar otras sin ese filtro.
