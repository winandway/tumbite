## C-CIUDAD-CONDUCTOR · La ciudad del conductor como el mercado (13 nov 2026) — todos los países

- **Regla:** la primera vez elige cualquier ciudad abierta; después solo una del mismo país, una vez cada 24 horas (`repartidores.ciudad_elegida_en`, columna en COLUMNAS), nunca conectado ni con viaje en curso. `GET /conductor/papeles` ya trae solo las ciudades de su país y `cambioCiudad`. El equipo la cambia a cualquiera con `PUT /admin/conductores/:id/ciudad` (motivo obligatorio, auditoría `conductor.ciudad`), desde el panel (detalle del conductor en «Moto · Abrir y aprobar»).
- **Prueba:** `motoVenezuelaRevision.test.ts` (2) y `SuperMoto.test.tsx`, vistas en rojo.
