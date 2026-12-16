## C-OPERACION-D1: aviso de verificaciones, bandeja paginada, salud en el panel y restauración de respaldos (puntos 27 y 28, 18 oct 2026)

- **Qué faltaba:** al enviar una verificación nadie avisaba al equipo; la bandeja mostraba 50 y callaba; el canario no se veía en el panel; nunca se había probado restaurar un respaldo.
- **Qué se hizo:** correo a `ADMIN_CORREOS` en `POST /datos/kyc/enviar`; `SuperKyc` muestra totales por pestaña y «Ver más» con `siguiente`; `SaludPiezas` en el Resumen del superadmin lee `/datos/salud`; `restaurarDesdeRespaldo` + `POST /datos/respaldo/restaurar?dia=` (solo hosts de pruebas y con el secreto del reloj): vacía y vuelve a llenar cada tabla de la copia en una sola transacción, con las llaves foráneas diferidas y los disparadores quitados y recreados.
- **Pruebas:** `apps/servidor/src/respaldoRestaurar.test.ts` (respaldar → dañar → restaurar), `tiendasPermisos.test.ts` ajustada (el repartidor pide ubicación «Siempre»).
- **Qué NO tocar:** restaurar en producción NO existe por diseño (se hace a mano con el equipo delante); el cerrojo de host de pruebas no se quita.
