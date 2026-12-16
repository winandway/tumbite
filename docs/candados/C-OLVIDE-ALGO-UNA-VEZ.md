## C-OLVIDE-ALGO-UNA-VEZ · «Olvidé algo» no duplica tickets y el conductor ve un texto limpio (14 nov 2026) — todos los países

- **Qué se rompió:** el ticket se creaba ANTES del `INSERT OR IGNORE` del caso: dos toques a la vez dejaban dos tickets (y dos correos). El conductor veía hasta 300 caracteres del texto libre, con teléfonos o enlaces si el pasajero los escribía.
- **Cómo funciona:** `crearTicket` acepta sentencias `junto` que van en el MISMO lote; `viajesHistorial.ts` mete ahí el `INSERT` (sin OR IGNORE) en `ayuda_viajes`: si choca con la clave (viaje, motivo), no nace el ticket y se devuelve el primero. `textoParaConductor` deja 140 caracteres sin enlaces, correos ni teléfonos (el ticket guarda el texto entero para soporte).
- **Prueba:** `rutas/viajesHistorial.test.ts` («C-OLVIDE-ALGO-UNA-VEZ», en rojo con el código anterior).
