## C-REGALO-RESCATE-8DIC · quien confirmó el celular con el corte puesto recibe su bienvenida (10 dic 2026) — Venezuela

- **Qué se rompió:** al confirmar con el corte general puesto, la cuenta salía de la fila de pendientes. Al reabrir Valencia y Maracay, esas cuentas quedaban fuera para siempre (el 10 dic: dos de Valencia).
- **Qué se hizo:** la vuelta del reloj las devuelve a la fila UNA sola vez (marca `bienvenida_rescate_8dic` en `config`): clientes reales de esas dos ciudades creados entre el 8 y el 10 dic, con el celular confirmado y sin bienvenida. La entrega usa las mismas llaves y el mismo cupo de siempre. Nada a mano.
- **Prueba:** `apps/servidor/src/regaloAnuncio.test.ts`.
- **Qué NO tocar:** no borrar la marca (volvería a barrer).
