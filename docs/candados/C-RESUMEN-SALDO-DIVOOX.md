## C-RESUMEN-SALDO-DIVOOX · el resumen dice quién pagó (9 dic 2026, Gerencia) — todos los países · Driver

- **Qué se rompió:** «Incluye $14.72 de regalos de Divoox» confundía al Gerente y al conductor. Ese dinero lo pagaron los pasajeros con su Saldo Divoox.
- **Qué se hizo:** `resumenPeriodo` separa `regalos` (origen `saldo_divoox`) de `cupones` (los cupones de regalo de Divoox). Driver dice «Incluye $14.72 que pagaron pasajeros con su Saldo Divoox» (en inglés, «paid by riders with their Divoox Balance») y, aparte, «Incluye … de cupones de regalo de Divoox».
- **Cómo se comprueba:** `npx vitest run apps/repartidor/src/grandes/resumenPeriodo.test.ts apps/repartidor/src/billetera/saldoEnRevision.test.ts`.
- **Qué NO tocar:** un servidor viejo sin `origen` cuenta todo como Saldo Divoox, como antes.
