## C-TURNOS-REPARTIDOR (29 oct 2026) — todos los países

- **Qué faltaba:** el repartidor no podía reservar horas (DoorDash tiene «Schedule»: turnos de 30 minutos hasta una semana, con prioridad y turno perdido si no se conecta a tiempo).
- **Arreglo:** regla `validarTurno` (`packages/compartido/src/turnos.ts`: 1 a 12 horas, franjas de 30 min, hasta 7 días). Tabla `turnos_repartidor`. Rutas `GET`, `POST` y `DELETE /datos/repartidor/turnos` (`apps/servidor/src/rutas/turnos.ts`, no se cruzan turnos). `actualizarTurnos` (activo al conectarse, perdido a los 30 min sin conectarse, cumplido al terminar) corre en cada vuelta del Manager. En `repartirOfertas`, a igual distancia va primero quien está en su turno (`en_turno` en `libresEn`). App Driver: menú → «Mis turnos» (`apps/repartidor/src/grandes/Turnos.tsx`). Docs: guía «driver-shifts».
- **Pruebas:** `compartido/turnos.test.ts`; «C-TURNOS-REPARTIDOR» en `rutas/operacion.test.ts` (la prioridad en rojo sin el arreglo).
