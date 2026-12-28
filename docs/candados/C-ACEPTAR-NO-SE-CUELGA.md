## C-ACEPTAR-NO-SE-CUELGA · Sin red, Aceptar se corta a su tope y la oferta vencida siempre se quita (28 dic 2026) — todos los países · Driver: viajes, envíos y comida · necesita app nueva

- **Qué se rompió (medido en el emulador, una de tres tomas en modo avión al tocar Aceptar):** el botón se quedó girando, la oferta muda, sin aviso al bloquear, y la hoja seguía puesta después de vencer.
- **Causa real (leída en el código):**
  - El envío esperaba treinta segundos, casi todo lo que dura la oferta; con Driver detrás, Android frena ese reloj y tarda más.
  - C-ACEPTAR-NO-SE-PEGA había quitado el cierre en cero mientras el Aceptar iba de camino.
  - Mientras viajaba el envío, la oferta contaba como respondida: ni tono ni aviso.
- **Qué se hizo:**
  - `viajes/envioConTope.ts`: Aceptar y Rechazar se cortan a los doce segundos y nunca después de vencer. Al volver al frente se mira la hora, por si el reloj estuvo frenado.
  - En cero la hoja se quita y calla, menos si el servidor ya dijo que es suya (`seVence`, `soltarAlVencer`).
  - Aceptando sin respuesta, el tono vuelve a los cinco segundos. Si se bloquea o sale con el Aceptar de camino, suena su aviso; no mientras pone la clave encima del bloqueo.
  - Rechazar ya no espera la recarga para soltar el botón.
- **Llegó, pero la respuesta se perdió:** al cortarse, la app pregunta por su trabajo: si es suyo, entra y calla. Vuelve a preguntar una vez al volver la red, una al volver al frente y una última a los doce segundos. Son lecturas, nunca otro envío. La vuelta normal de la app sigue aparte.
- **Tocar Aceptar otra vez:** el servidor contesta 200 si ya era suya, en viaje y en comida. En viaje puede salir antes un 409 de otra comprobación (horas al volante, selfie con casco). Tras una duda, la app pregunta antes de mostrar cualquier «no»; si tampoco sabe, sigue en duda.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes`. Visto en ROJO quitando dieciséis piezas, una por una. En el emulador, diez tomas seguidas sin una colgada.
- **SIN MEDIR** en emulador ni teléfono con este arreglo.
- **Límite:** con Driver detrás la app no pregunta: si el Aceptar llegó y la respuesta se perdió, el aviso puede sonar hasta volver al frente o vencer.
- **Qué NO tocar:** no volver a dejar abierta la hoja en cero por un envío de camino; no reintentar el envío solo; no repreguntar en serie durante la duda; no mostrar un «no» tras una duda sin preguntar antes.
