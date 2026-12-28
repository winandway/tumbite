## C-ACEPTAR-NO-SE-PEGA · Tras «Aceptar», el trabajo sale con una sola pregunta y la espera nunca es muda (28 dic 2026) — todos los países · Driver (Android, iPhone y web): viajes, envíos y comida · necesita app nueva de Driver

- **Qué se rompió:** los conductores decían que la app «se guinda» al aceptar. Con señal lenta, la hoja se quedaba con los botones apagados y sin decir nada.
- **Causa real (leída en el código):**
  - Con el «sí» del servidor en la mano, la app esperaba la carga completa antes de pintar: hasta cuatro preguntas en fila en viajes y dos en comida. La respuesta de Aceptar solo dice «ok», no trae el viaje.
  - Las cargas no llevaban orden: una pedida antes de aceptar podía llegar después y borrar el viaje recién pintado.
  - La cuenta atrás en cero cerraba la hoja con el «Aceptar» todavía de camino.
  - Un rechazo o una falta de señal solo se veían dentro de la hoja de espera, que casi siempre está recogida.
- **Qué se hizo:**
  - `viajes/aceptarOferta.ts` (`aceptarTrabajo`): con el «sí» pide SOLO el trabajo (el viaje, o el estado en comida), lo pinta y carga lo demás detrás. Solo se pinta si el servidor dice que ese trabajo es suyo. Si los datos tardan ocho segundos, la hoja se quita, se dice que es suyo y se repregunta.
  - `cargaViva.ts` (`crearNumeroDeCarga`): cada carga lleva su número; por cada pieza gana la que se pidió después, y al contestar un «Aceptar» todo lo pedido antes se descarta.
  - La hoja que se está aceptando no se quita aunque una carga ya no traiga la oferta. La cuenta en cero no la cierra mientras el «Aceptar» va de camino. A los tres segundos dice que la señal está lenta.
  - Un «no» sale arriba, en cualquier pantalla, con el motivo del servidor (`viajes/AvisoAceptar.tsx`). Sin respuesta, dice que no se sabe y se le pregunta al servidor de inmediato. Si a la oferta le queda tiempo, sigue ahí para tocar otra vez: el servidor contesta que sí si ya era suya y no la da dos veces.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes apps/repartidor/src/ofertaBloqueo.test.ts`. Visto en ROJO de diez formas: sin numerar las cargas, sin descartar lo pedido antes, cerrando en cero, tratando un «no» como duda, sin tope para la lectura, sin preguntar en la duda, buscando un viaje en la oferta de prueba, sin cambiar el aviso, con la hoja cerrándose por su cuenta y esperando antes de mudar de pantalla.
- **Pruebas que cambiaron:** `ofertaEnCualquierPantalla.test.ts` exigía mudar de pantalla después de recargar todo, para que la alarma no volviera a sonar. Ahora exige que quitar la hoja y mudar vayan en el mismo cuadro, sin esperas en medio. `ofertaVencida`, `mapaCuadraAlAceptar` y `ofertaBloqueo` comprueban lo mismo de antes en su sitio nuevo.
- **Sin medir:** los segundos con red lenta, antes y después, y el sonido en un teléfono.
- **Qué NO tocar:**
  - Nunca se pinta un trabajo por el solo «ok»: hace falta que el servidor diga que es suyo.
  - No se vuelve a esperar la carga completa antes de pintar.
  - No se muda de pantalla con la hoja abierta: la alarma sonaría otra vez.
