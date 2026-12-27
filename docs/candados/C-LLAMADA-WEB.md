## C-LLAMADA-WEB · «Llamar» también funciona en la web de las apps (27 dic 2026) — todos los países · servidor

- **Qué se rompió:** en divoox.com/app y divoox.com/driver el botón «Llamar» sale y la llamada fallaba siempre. En Camiones, el aviso de la llamada manda al camionero a divoox.com/cargas, donde no podía contestar. Lo encontró el revisor de calidad.
- **Causa real:** `apps/servidor/src/seguridad.ts` negaba el micrófono (`microphone=()`) y la conexión con el servicio de llamadas en todas las páginas, también en las de las apps.
- **Qué se hizo:** `dejaLlamar(ruta)` permite el micrófono propio y la conexión con `*.livekit.cloud` solo en /app, /driver, /cargas y /carga/ID. La portada, Docs, los paneles, /restaurant y las invitaciones de /driver siguen cerrados.
- **Cómo comprobar (vista en ROJO):** `npx vitest run apps/servidor/src/seguridad.test.ts`. Medido el 27 dic con dos navegadores, micrófono simulado y las cabeceras reales del servidor: uno en /cargas y otro en /app se oyeron en los dos sentidos, sin bloqueos; en /docs falló, como debe. Sin medir: la llamada entera desde el botón en producción, y Safari de iPhone.
- **Qué NO tocar:** no abrir el micrófono en todo el sitio ni quitar `*.livekit.cloud` de esas páginas. Una página nueva con «Llamar» se agrega en `dejaLlamar`.
