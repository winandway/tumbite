## C-FLEX-VEHICULO-DRIVER — el vehículo del conductor sale de lo que registró en Driver (1 nov 2026, todos los países)

- **Qué fallaba:** «Vehículos», la capacidad al asignar y la placa del aviso «ya llega» leían la tabla `vehiculos`, que ninguna app llenaba (Driver guarda en `repartidor_datos`).
- **Qué hay:** `apps/servidor/src/flex/vehiculoDriver.ts` (`asegurarVehiculoDesdeDriver`): crea una sola vez su vehículo (origen «migracion») y lo deja activo. Se llama al aceptar la invitación, al vincular por correo y antes del aviso «ya llega».
- **Prueba:** `invitarConductor.test.ts` → «C-FLEX-VEHICULO-DRIVER», comprobada en rojo.
