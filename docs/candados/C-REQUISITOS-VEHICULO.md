## C-REQUISITOS-VEHICULO (2 nov 2026, bloque G, punto G4) — todos los países

- **Qué faltaba:** los requisitos iban solo por servicio; DoorDash pide licencia y seguro si se reparte en carro (E2 p.3).
- **Qué se hizo:** tabla nueva `servicio_vehiculo_requisitos` (schema.sql) con Comida, Mercado, Farmacia, Licores y Envíos: en carro `licencia` y `seguro_vehiculo`; en moto `licencia_moto` y `seguro_vehiculo`; a pie o en bici nada. `estadoDelConductor` (`rutas/servicios.ts`) suma esos requisitos según el vehículo activo aprobado. Sin vehículo registrado, Comida sigue igual (C-COMIDA-INTACTA).
- **Límite que queda:** Comida todavía no lee el catálogo de habilitaciones para repartir (eso es M6); hasta entonces el requisito se ve y se exige en el catálogo y en los servicios nuevos, no en el reparto de Comida. Punto G4b de la fila.
- **Pruebas:** «G4» en `servicios.test.ts` (3), en rojo sin la tabla.
