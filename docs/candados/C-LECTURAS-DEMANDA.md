## C-LECTURAS-DEMANDA: el mapa de demanda lee solo la última hora (14 nov 2026, orden de Richard) — todos los países

- **Qué pasaba:** `GET /datos/repartidor/demanda` leyó 63.442 filas en una vuelta del sitio de pruebas: partía de los restaurantes de la zona y leía TODOS los pedidos de su historia en cinco estados para quedarse con los de la última hora.
- **Arreglo (`rutas/demanda.ts`, sin índices nuevos):** parte de los pedidos por `pedidos_zona_estado (zona_id, estado, creado_en)` con `INDEXED BY` y el rango de la última hora, y busca el local de cada uno por su clave (`CROSS JOIN`). El pedido nace con la zona de su local (`pedidos.ts`); se exige además que el local siga en esa zona.
- **Medido:** la consulta vieja, más de 20.000 filas con la base de volumen (la historia de cada local); la nueva lee los pedidos de la última hora (unos 80 en la prueba) y un local por cada uno. 0 escrituras.
- **Candado:** `lecturasCatalogo.test.ts`, «C-LECTURAS-DEMANDA»: mismos pedidos que la consulta vieja, plan fijado (`SEARCH p USING INDEX pedidos_zona_estado (zona_id=? AND estado=? AND creado_en>?)` y el local por su clave), la ruta usa esa consulta y no escribe.
- **Qué NO tocar:** no quitar el `INDEXED BY` ni el `CROSS JOIN` (sin ellos SQLite vuelve a partir de los restaurantes).
