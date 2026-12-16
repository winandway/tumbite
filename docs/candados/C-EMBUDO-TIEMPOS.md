## C-EMBUDO-TIEMPOS · Cuántos empiezan, terminan y cuánto tardan (30 nov 2026, roadmap 0.5) — todos los países · servidor y panel

- **Qué es.** `embudoRegistro` devuelve `resumen`: empiezan (abrieron el registro), terminan (cuentas reales del período con el celular confirmado, en clientes; con sus papeles enviados, en conductores) y la mediana y el percentil 90 en minutos desde crear la cuenta, con las horas que guarda la base (no lo que anota la app). El panel lo muestra arriba del Embudo de registro.
- **Candado.** `rastro.test.ts`, «C-EMBUDO-TIEMPOS», y `RobotIdentidad.test.tsx` (panel). Rojo: sin el resumen → falla.
