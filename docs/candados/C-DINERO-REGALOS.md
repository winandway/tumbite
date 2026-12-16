## C-DINERO-REGALOS (7 dic 2026, Richard) — el equipo ve cuánto dinero de regalos hay sin pasar

- Qué faltaba: la lista por conductor estaba al fondo de «Regalos Divoox», sin totales ni estado.
- Qué se hizo: arriba de la pantalla, «Dinero de regalos» (sin pasar, pasado a saldo, pagado por pago móvil, en revisión, regalo de clientes sin usar) y la tabla justo debajo, primero quien tiene dinero sin pasar. Todos los países; las cuentas de prueba no suman.
- Cómo comprobar: `SuperRegalosDivoox.test.tsx` y `saldoConductores.test.ts` (C-DINERO-REGALOS).
- No tocar: los totales salen de la misma consulta de lo acreditado (`COBRADO_POR_DIVOOX`) que usa «Pasar a mi saldo».
