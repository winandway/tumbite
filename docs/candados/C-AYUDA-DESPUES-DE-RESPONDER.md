## C-AYUDA-DESPUES-DE-RESPONDER — pedir ayuda después de contestar «estoy bien» llega al equipo (27 dic 2026, hallado leyendo el código) — todos los países · servidor

- **Qué se rompió:** quien ya había contestado y después tocaba «Necesito ayuda» podía quedarse sin que el equipo se enterara, y la app le decía que sí.
- **Causa real, dos fallos distintos:**
  - «¿Todo bien?» por desvío (`POST /viajes/:id/alerta`, solo el pasajero): respondía 404 si la pregunta ya tenía respuesta y 400 con el cuerpo vacío o malo. La app calla el error y no quedaba caso.
  - «¿Estás bien?» (`…/emergencia/:panico/respuesta`: pasajero, conductor y enlace del viaje compartido): respondía 200, pero si el equipo ya había cerrado el caso seguía cerrado y nadie recibía nada; si el caso ya había subido por no contestar y la persona dijo «Fue sin querer», pedir ayuda no volvía a avisar. Vacío o malo, 400.
- **Qué se hizo:** `responderPanico` (`apps/servidor/src/panicoCaso.ts`) reabre el caso con un solo UPDATE condicional, manda el SMS «PIDE AYUDA» al equipo y llama a `avisarReabierto` (`panicoZona.ts`): aviso al celular en ese momento y la insistencia de 2, 4 y 6 minutos desde cero. La hora de reapertura es una marca en `flex_avisos` (`panico:<id>:reabierta`); sin columnas nuevas. La alarma del panel la cuenta como nueva. «¿Todo bien?» acepta pedir ayuda siempre y, si la persona ya tiene un caso abierto, sube ese.
- **Cómo comprobar:** `apps/servidor/src/ayudaDespuesDeResponder.test.ts` (en la nube), con el mismo `crearApi` de las apps.
- **Qué NO tocar:** repetir «Necesito ayuda» sobre un caso abierto que ya la pidió no crea otro, no da error y no repite el SMS. Quién puede contestar (sesión, viaje propio, enlace vigente) se sigue comprobando.
