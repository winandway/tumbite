## C-PAGO-MOVIL-DISPONIBLE (25 nov 2026) — Venezuela

- **Qué se rompía:** se podía pedir con Pago Móvil aunque ningún conductor de la zona lo tuviera cargado: el viaje quedaba buscando a nadie (el despacho solo ofrece a quien lo tiene).
- **Arreglo:** `hayConductorQueRecibe` (`operaciones.ts`, una lectura con LIMIT 1, mismo filtro que `conductoresConPagoMovil` sobre conductores elegibles con ubicación reciente). La cotización devuelve `disponibles`; la pantalla apaga la opción con «Aún no disponible para este viaje» y pasa a Efectivo con una línea; el servidor responde 409 en palabras si dejó de estar disponible. Solo Pago Móvil (Yape y Plin de Perú siguen como hoy).
- **Pruebas:** `saldoCliente.test.ts` (bloque C-PAGO-MOVIL-DISPONIBLE) y `motoVenezuela.test.ts` (rojo comprobado).
