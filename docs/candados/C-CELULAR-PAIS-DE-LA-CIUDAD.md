## C-CELULAR-PAIS-DE-LA-CIUDAD · El código de país del celular sale de la ciudad elegida (30 dic 2026, encontrado al ensayar el registro para Apple) — todos los países · Divoox y Driver

- **Qué se rompió:** tras «Empezar de nuevo», o sin sugerencia por la red, el registro pedía «Elige el país» del celular aunque la persona acabara de elegir su ciudad.
- **Causa real:** la sugerencia se ponía una sola vez, al llegar, y nada miraba la ciudad.
- **Qué se hizo:** `packages/movil/src/Acceso.tsx` lo llena con el país de la ciudad elegida (o el sugerido) siempre que esté vacío o lo haya puesto la propia app: la ciudad manda sobre la sugerencia de la red.
- **Cómo comprobar (vista en ROJO):** `npx vitest run packages/movil/src/registroYChat.test.ts`.
- **Qué NO tocar:** lo que la persona ya eligió no se cambia nunca.
