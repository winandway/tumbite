## C-PAGO-ENCUENTRA-SU-ESTADO · el aviso de Stripe se atiende en la base que tiene el pago (1 ene 2027, antes de mudar Carabobo) — todos los países · servidor

- **Qué se rompió:** Una recarga con tarjeta de un conductor de un estado encendido se cobraba y no se acreditaba. No llegó a producción: los estados siguen apagados.
- **Causa real:** Stripe avisa a una sola dirección, sin sesión, y todo entraba por la central.
- **Qué se hizo:** `avisoDePago.ts`: busca los ids del aviso en cada estado, sin contar reflejos. Si una base no contesta responde error para que Stripe repita.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `enlacesPublicos.test.ts` (recarga acreditada una sola vez, en su base).
- **Qué NO tocar:** Nunca contestar «recibido» si no se supo de quién es el pago.
