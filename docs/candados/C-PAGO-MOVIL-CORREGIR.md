## C-PAGO-MOVIL-CORREGIR · «No me llegó» por error se corrige una vez (13 nov 2026) — Venezuela

- **Regla:** de `no_recibido` a `recibido`, una sola vez y dentro de 30 minutos (`MINUTOS_CORREGIR_PAGO_MOVIL`, columna `viajes_pago_movil.corregido_en` en COLUMNAS); el caso `pago-movil-viaje:<id>` se cierra solo con nota en el mismo lote. Repetir lo mismo devuelve 200; cualquier otro cambio, 409 «escribe a soporte». Driver muestra «Me equivoqué: sí me llegó».
- **Prueba:** `motoVenezuelaRevision.test.ts` (2), vistas en rojo.
