## C-LECTURAS-SALUD-2 — el tope del canario ya no depende de cuántas tablas hay (18 nov 2026) — todos los países

- **Qué se rompió:** la prueba del canario («menos de 2.000 filas») se puso en rojo al sumar las tablas de Camila, sin que el canario leyera peor. El 17 nov, con equipos y banners, el total ya estaba exactamente en 2.000: la lista de disparadores recorre `sqlite_master` entera (sin índice) y esa pasada crece con CADA tabla o índice nuevo.
- **Lo descartado:** guardar la lista de disparadores en memoria unos minutos. Rompe el candado «un disparador que falta se ve enseguida» (misma prueba), así que no se hizo.
- **Arreglo:** el candado se parte en dos y queda más estricto en lo que importa: `sqlite_master` se recorre UNA sola vez por llamada, y las filas de datos (todo lo demás) no pasan de 1.150 (hoy son 1.126; antes ese número se escondía dentro del total de 2.000).
- **Candado:** `apps/servidor/src/canarioLecturas.test.ts`. Se pone en rojo si una pieza vuelve a recorrer el esquema por su cuenta o si el canario lee más datos.
- **Qué NO tocar:** no subir el tope de datos sin medir qué consulta creció; una tabla nueva ya no obliga a tocar esta prueba.
