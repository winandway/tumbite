## C-FILA-POR-LLEGADA · la compuerta local entra por orden de llegada, no por sorteo (6 dic 2026, aprobado por Gerencia) — todos los países

- **Qué pasó.** La compuerta en fila (C-COMPUERTA-EN-FILA) dejaba entrar a la primera sesión que preguntara al soltarse el candado, cada 5 segundos. Era un sorteo: el arreglo urgente C-VIAJE-DESTINO-TOLERANTE esperó 66 minutos mientras entraban sesiones que habían llegado después, con main congelado.
- **Qué se hizo.** `scripts/verify/fila.mjs`: cada sesión saca un número de turno al llegar (un archivo con la hora y el proceso en `~/.cache/divoox-verify.lock.turnos/`). Solo entra el turno más antiguo de un proceso vivo; los turnos de procesos muertos se borran solos. `en-fila.mjs` espera su turno, lo devuelve al entrar o al salir (también con Ctrl-C) y avisa cuántos turnos van delante.
- **Cómo comprobar.** `scripts/verify/fila.test.mjs` (C-FILA-POR-LLEGADA): el que llegó primero entra aunque el otro pregunte veinte veces; un turno muerto no frena. En ROJO sin el cambio.
- **Qué NO tocar.** No volver a entrar «al que pregunte primero». No usar `DIVOOX_COMPUERTA_ESPERA_MS` para colarse: con turnos ya no sirve, y solo cambia cada cuánto se mira.
- **Ojo.** Las ramas que todavía no tienen este cambio siguen sorteando. Entran en orden en cuanto rebasan sobre main.
