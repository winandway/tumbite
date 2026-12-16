## C-PANICO-ZONA — el pánico avisa por SMS al responsable de la zona (16 nov 2026, todos los países)

- **Qué hace:** cuando un pasajero, un conductor (viaje) o un repartidor toca el botón de pánico, además del correo al equipo sale un SMS al responsable de ESA zona (`zonas.responsable_nombre` y `zonas.responsable_telefono`) con quién es, su teléfono, el enlace de Google Maps con su ubicación y el viaje o pedido. Si ese número es también el de una cuenta de Divoox con la app instalada, le llega además el aviso al celular. Sin zona guardada se usa la zona del lugar donde tocó el botón.
- **Dónde:** `apps/servidor/src/panicoZona.ts`; se llama desde `registrarEmergencia` (viajes) y `/repartidor/emergencia`. El superadmin carga el responsable en Zonas (`ResponsableZona.tsx`, `PATCH /datos/admin/zonas/:id`), con el número en formato internacional (+58…). La lista pública de zonas no lo muestra y el panel lo enmascara.
- **La excepción de país:** el SMS de tipo `equipo_panico` sale a cualquier país aunque `SMS_PREFIJOS` no lo tenga (en `enviarSms`). Los demás SMS a Venezuela siguen apagados por costo; la verificación del teléfono por SMS sigue apagada.
- **Prueba:** `apps/servidor/src/panicoZona.test.ts` (comprobada en rojo quitando la excepción de país).
- **No tocar:** no quitar la excepción `equipo_panico`; no agregar el teléfono del responsable a `aZona` (la lista pública).
