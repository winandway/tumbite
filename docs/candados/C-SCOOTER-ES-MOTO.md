## C-SCOOTER-ES-MOTO · En Venezuela un scooter con placa es una moto y lleva pasajeros (30 dic 2026, Richard, conductor real de Valencia) — Venezuela · servidor

- **Qué pasaba:** la ficha de un conductor de Valencia decía «Todavía no puede trabajar · Le falta: abrir el servicio en su ciudad · el equipo», con Valencia abierta para Moto.
- **Causa real:** registró su moto automática como «Scooter». Ese tipo solo sirve para Comida, Envíos y Mercado, nunca para Moto; Valencia no tiene comercios todavía y Envíos está cerrado allí. C-VEHICULO-QUE-DA-TRABAJO no lo cubría: no tenía otro vehículo aprobado que usar. Una lectura de producción con la regla del reparto dio un solo conductor real así.
- **Qué se hizo:**
  1. El país dice si un scooter es una moto (`scooterEsMoto` en `packages/compartido/src/perfilPasajeros.ts`; solo Venezuela). Al registrar o corregir el vehículo se guarda como moto (`tipoVehiculoDelPais`), también desde una app vieja y desde «Datos para Comida y Envíos» (`vehiculoDeReparto.ts`).
  2. Reparación de una vez (`apps/servidor/src/reparacionScooterEsMoto.ts`, marca `reparacion:scooter-es-moto:1`): el que ya estaba así, con placa de moto, queda como moto y con Moto encendida si nunca la eligió ni la apagó.
  3. El equipo corrige el tipo desde la ficha del conductor («Editar datos», `PUT /datos/admin/vehiculos/:id/datos` con `tipo`): solo hacia moto o carro, con el conductor desconectado, y con su línea de auditoría. Caso: una camioneta registrada como scooter.
- **Cómo se comprueba:** `apps/servidor/src/rutas/scooterEsMoto.test.ts` (vistas en ROJO sin el arreglo).
- **Qué NO tocar:** la placa decide en la reparación: un «scooter» con placa de camioneta no se vuelve moto. En Estados Unidos el scooter sigue aparte. No se abre Moto al tipo `scooter` en `servicio_vehiculos`: el tipo se corrige al guardar.
