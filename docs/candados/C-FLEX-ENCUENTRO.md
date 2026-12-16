## C-FLEX-ENCUENTRO (31 oct 2026, LG2, pedido de Richard) — todos los países

- **Qué es:** además de «a domicilio» y «retiro en el centro», un envío puede entregarse en un **punto de encuentro de la vía** («Estación Doña María»), como los transportistas que entregan sobre la Panamericana. Se crea con `entrega: 'encuentro'`, `puntoEncuentro` (nombre) y el punto en el mapa (`lat`/`lng`, obligatorios). Columna `envios.punto_encuentro` en COLUMNAS. El panel lo ofrece al crear el envío; Driver lo muestra en la lista y en la parada.
- **Prueba:** `apps/servidor/src/flex/encuentro.test.ts` (comprobada en rojo) y `flexMiRutaRepaso.test.ts`.
