## C-REGALO-EN-REVISION-VISIBLE · el conductor ve el Saldo Divoox que está en revisión (9 dic 2026, Gerencia, caso Modesto) — todos los países con Saldo Divoox · servidor y Driver

- **Qué se rompió:** cuando una carrera terminaba lejos del destino, la parte pagada con Saldo Divoox quedaba en `usos_saldo_divoox` 'en_revision' y el conductor no veía nada. Creía que la carrera «no aparece». Le pasaba a cinco conductores de Guayana.
- **Qué se hizo:**
  - `detalleParaConductor` (`viajeReal.ts`) dice el motivo con palabras del conductor (en inglés, en millas o pies).
  - `saldoEnRevisionDeConductor` (`saldoCliente.ts`) lo pone en el recibo de la carrera (`saldoEnRevision`) y en `saldo-prepago` (`saldoDivooxEnRevision`). Driver lo muestra en el detalle de la carrera y en Ganancias.
  - `resolverRevisionSaldo` avisa al conductor al aprobar o rechazar, en ES y EN, por el canal dinero.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/servidor/src/rutas/saldoRevisionConductor.test.ts apps/repartidor/src/billetera/saldoEnRevision.test.ts`.
- **Qué NO tocar:** no quitar `env: c.env` de la ruta de revisiones, porque sin él no sale el aviso.
