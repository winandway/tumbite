## C-PAGO-MOVIL-VIAJE · Pago móvil en los viajes (13 nov 2026) — Venezuela

- **Qué es:** además de efectivo, el pasajero elige «pago móvil» (solo donde el perfil del país lo tiene: Venezuela; en EE. UU. responde 422). Ve los datos de pago móvil que el conductor cargó en su cuenta de cobro (banco, titular, teléfono y cédula) desde que lo asignan, paga, y el conductor confirma en su app si le llegó (`POST /datos/conductor/operaciones/:id/pago-movil`, con el pasajero a bordo). Si no le llegó, se abre un caso `pago_movil_viaje` en la bandeja de dinero. Es una confirmación MANUAL: nunca se dice «verificado por el banco». La comisión sale igual del prepago al terminar.
- **Despacho:** un viaje con pago móvil solo se ofrece a quien tiene una cuenta de pago móvil activa en ese país (`conductoresConPagoMovil`).
- **Tabla:** `viajes_pago_movil` (una fila por viaje).
- **Precio:** el viaje está en dólares; el pasajero paga el equivalente en bolívares a la tasa oficial del día. La tasa BCV automática NO está construida (diseño en `docs/DISENO-TASA-VES.md`), anotada en `PENDIENTES.md`.
- **Prueba:** `motoVenezuela.test.ts` («C-PAGO-MOVIL-VIAJE», 2), comprobada en rojo quitando el filtro del despacho.
