## C-TIEMPO-RESPUESTA-OFERTA · A qué hora tocó Aceptar o Rechazar y cuánto tardó la respuesta (28 dic 2026) — todos los países · Driver (Android, iPhone y web) · necesita app nueva de Driver

- **Para qué:** saber si «la app se guinda» al responder una oferta es la señal, el servidor o la app.
- **Qué se hizo:** `viajes/tiempoRespuesta.ts` (`conTiempo`) envuelve las cuatro respuestas (aceptar y rechazar, de viaje o envío y de comida). Anota la oferta, la hora del toque en el reloj del teléfono, los milisegundos hasta la respuesta y si fue «ok» o con qué código. Las últimas treinta, solo en el teléfono. Sin cuenta ni ubicación.
- **No se manda al servidor: no tiene dónde guardarlo.** Falta, y va en un trabajo del servidor:
  - `ofertas_operacion` guarda `respondida_en`, que es la hora en que el servidor procesó la respuesta, no la del toque. No hay columna para el toque ni para la demora.
  - `ofertas` (comida) guarda `respondida_en` solo al aceptar; al rechazar no anota ninguna hora.
  - Las rutas de aceptar y rechazar no leen el cuerpo: lo que se mandara se perdería.
  - La demora solo se sabe cuando la respuesta ya llegó: no cabe en esa misma petición. Hace falta que viaje con la siguiente o en una ruta propia.
  - Las columnas nuevas van en la migración (`COLUMNAS`), y la hora del teléfono necesita la del servidor al lado: puede estar corrida.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes/tiempoRespuesta.test.ts`. Visto en ROJO sin anotar los fallos, sin guardar en fila y con Rechazar fuera de la medida.
- **Qué NO tocar:** anotar nunca frena la respuesta ni cambia lo que devuelve. No se usa el registro de errores para esto.
