## C-REMITENTE-ESPERA-EL-CORTE · durante el corte o la pausa de un estado, su correo y su WhatsApp esperan (1 ene 2027) — Venezuela · servidor

- **Qué se rompió:** lo encontró el dueño de Camila al revisar: el correo y el WhatsApp entran sin sesión y no pasaban por el freno del corte. Un mensaje podía escribir en una base que debía estar quieta. No llegó a producción.
- **Qué se hizo:** `remitenteDetenido` (`baseDelRemitente.ts`), llamado en la entrada de `celdas.ts`, responde con error. Meta repite el aviso y el correo se desvía al buzón del equipo. Sin estados detenidos no lee nada.
- **Cómo comprobar (vista en ROJO quitando la llamada):** `correoDelEstado.test.ts`.
- **Qué NO tocar:** no contestar «recibido» durante un corte: el mensaje se perdería.
