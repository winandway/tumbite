# C-RASTREO-FIRME — cuatro caminos por los que Driver se quedaba sin ubicación por su cuenta

- **Alcance:** todos los países · Driver Android (y la pieza compartida de la marca de lectura).
- **Qué se rompió (auditoría del 25 dic 2026, pedida por Richard):** el conductor quedaba «conectado» sin ubicación por fallos propios de la app, además de los cierres del fabricante:
  1. **Sesión ilegible.** `leerTokenGuardado` devolvía nada ante cualquier error del llavero; la tarea lo leía como «cerró sesión» y detenía el rastreo. Como lo detuvo la propia app, ni el pulso ni el arranque lo revivían.
  2. **Arranque que apaga.** `iniciarUbicacionFondo` miraba si la app estaba delante, esperaba otra lectura y después detenía y arrancaba. Si en ese hueco la app pasaba atrás, el «detener» funcionaba y el «arrancar» fallaba (Android no deja arrancar un servicio en primer plano desde atrás).
  3. **Lectura vieja contada como envío.** Con el reloj del teléfono adelantado más de 90 segundos, el servidor respondía `ok` con `lecturaVieja` sin guardar nada, y la app lo tomaba como enviado.
  4. **Cola trancada.** Un lote rechazado con 400 o 413 se quedaba en la cola y tapaba los envíos siguientes.
- **Evidencia:** ficha `docs/investigaciones-rea/2026-12-24-ubicacion-que-no-se-pierde.md`, sección 9. Visto en el código. **No se reprodujo en teléfono y no se midió cuántos conductores caen por cada camino.**
- **Qué se hizo (25 dic 2026):**
  - C-SESION-ILEGIBLE-NO-APAGA: `leerTokenConEstado` (`packages/movil/src/sesion.tsx`) distingue «no hay» de «no se pudo leer». Ilegible: la lectura se guarda y se reintenta; no se detiene ni se recuerda «apagado».
  - C-ARRANQUE-NO-APAGA: un solo arranque a la vez; justo antes de detener se vuelve a mirar que la app esté delante; si falla detrás, se reintenta al volver al frente.
  - C-LECTURA-VIEJA-NO-ES-ENVIO: la respuesta `lecturaVieja` no cuenta como envío; a la tercera seguida la lectura se marca con la hora en que llegó (`marcarLectura`), no con la del GPS. Dura lo que viva el proceso.
  - C-COLA-NO-SE-TRANCA: el lote también se suelta con 400 y 413.
- **Cómo comprobar:** `npx vitest run apps/repartidor/src/rastreoFirme.test.ts packages/compartido/src/latidoUbicacion.test.ts`. En rojo: sin los cambios, la prueba no carga.
- **Falta (no cerrado):** prueba en teléfono real (adelantar el reloj tres minutos; cambiar de app durante el arranque), y la versión de tienda. Llega al conductor solo con una versión nueva de Driver.
- **Qué NO tocar:** no volver a usar `leerTokenGuardado` para decidir si se detiene el rastreo; no poner un `await` entre la mirada de `AppState` y `stopLocationUpdatesAsync`; C-LATIDO-UBICACION sigue en el servidor (una lectura vieja nunca cuenta como «ahora»; desde el 30 dic 2026, la de un conductor conectado y libre se guarda con su hora verdadera: C-UBICACION-TARDIA).
