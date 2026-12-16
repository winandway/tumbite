## C-CARGO-AL-AFECTADO (30 oct 2026) — todos los países (Moto y lo que venga: Carro)

- **Qué estaba mal:** el cargo de cancelación o de «no se presentó» no le llegaba al conductor que fue a buscar al pasajero. Con tarjeta se cobraba y quedaba sin dueño; en efectivo se sumaba al viaje siguiente y se lo quedaba el conductor de ESE viaje.
- **Cómo quedó (como Uber):** `deudas_pasajero.conductor_id` guarda al afectado. Con tarjeta, `soltarCobroViaje` le acredita lo capturado (`movimientos`, referencia `cargo-viaje-<viaje>`). En efectivo, al cobrarse la deuda en otro viaje, `pasarDeudasAlAfectado` (`rutas/viajes.ts`) le descuenta al que la cobró (ajuste negativo) y se la acredita al afectado (referencias `deuda-viaje:<deuda>:…`). Todo una sola vez.
- **[INF]** El cargo va entero al conductor; si Richard decide cobrar comisión sobre él, se descuenta aquí.
- **Prueba:** `viajesPasajero.test.ts` (C-CARGO-AL-AFECTADO, rojo comprobado antes del arreglo) y `viajeTarjeta.test.ts`.
