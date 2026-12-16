## C-BS-REFERENCIA · Bolívares de referencia con la tasa del equipo (13 nov 2026) — Venezuela

- **Qué es:** como Ridery y Yummy, el precio de Moto va en dólares y al lado «≈ Bs. X (tasa del día D)». La tasa la escribe a mano el equipo (`PUT /datos/admin/tasas-referencia/VE`, panel «Moto · Abrir y aprobar»), en `tasas_cambio` con fuente `equipo`, `creado_por` y `creado_en`; sin proveedor externo ni tarea automática (la de Flex, fuente `bcv`, no se toca ni se usa aquí).
- **Dónde se ve:** la cotización (`referencia`), el viaje del pasajero, el viaje del conductor (`/conductor/operaciones/actual`) y la respuesta de «terminar» (pantalla de cobro). Con más de 48 horas (`HORAS_VIGENCIA_TASA`), `referencia: null`: nunca un número viejo.
- **Solo informativo:** el dinero sigue en dólares en centavos; la conversión es entera (`equivalenteLocal`, mitad hacia arriba) y no entra en la comisión. No es el diseño de cobrar en bolívares de `docs/DISENO-TASA-VES.md` (sigue sin construir).
- **Prueba:** `tasasReferencia.test.ts` (3, vista en rojo), `tasaReferencia.test.ts` (compartido) y `SuperMoto.test.tsx`.
