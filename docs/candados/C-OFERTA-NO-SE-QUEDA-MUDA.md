## C-OFERTA-NO-SE-QUEDA-MUDA · Con la oferta viva, bloquear la pantalla o salir de Driver no la calla, y el tono no vuelve sin oferta (28 dic 2026) — todos los países · Driver Android · necesita app nueva

- **Qué se rompió (medido en el emulador, Android 16):**
  - Con la oferta a la vista, al bloquear la pantalla o ir al inicio el tono se callaba y no quedaba ningún aviso: el resto de la oferta corría en silencio.
  - Si vencía con Driver detrás, al volver sonaba el tono sin oferta y no paraba hasta reiniciar la app.
- **Causa real (leída en el código):**
  - Muda: `useAlarmaOferta` para la alarma al pasar atrás (`parar('fondo')`) contando con que detrás suena el aviso del sistema. Pero ese aviso no existe si la oferta llegó con la app a la vista, o ya se había quitado al sonar el tono. Además, expo-audio pausa por su cuenta todo lo que suena al irse la app.
  - Fantasma: expo-audio (`AudioModule.kt`, `OnActivityEntersBackground`) pausa y marca el reproductor; al volver toca todo lo marcado. Nuestro `pause()` no borra esa marca.
- **Qué se hizo (`apps/repartidor/src/sonidoOferta.ts`):**
  - Al pasar atrás con la oferta sin responder, `reponerAviso` pone el aviso de siempre (`OfertaBloqueo.mostrar`, canal `ofertas`) con los segundos que le quedan. Con la pantalla bloqueada pide abrir Driver encima del bloqueo, como la oferta que llega con la app cerrada. Android lo quita solo al vencer.
  - Al volver con la oferta viva, el tono propio suena y quita el aviso. Si se cierra detrás, su hoja quita el aviso. Ya respondida, ni aviso ni tono.
  - Callar ahora suelta el reproductor: `pause`, `remove` y `release`. En Android `remove` solo lo saca de la lista de expo-audio, no lo apaga. Cada oferta crea el suyo.
  - Seguro: al irse o volver la app sin oferta sonando se apaga cualquier tono, también el corto de «No has iniciado el viaje».
  - `OfertaBloqueoModule.kt`: el aviso puede durar menos de cinco segundos; antes el mínimo lo dejaba sonando ya vencida.
- **Por qué no se dejó sonando el tono detrás:** `shouldPlayInBackground` existe, pero con la app detrás los relojes de JavaScript se frenan y nadie lo callaría al vencer. El aviso lo apaga Android.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/ofertaNoSeQuedaMuda.test.ts`. Visto en ROJO con el código anterior y quitando cada pieza una por una. En el emulador, tres tomas: sin tocar; bloquear a los cinco segundos; ir al inicio a los cinco segundos. Debe sonar hasta vencer o responder, y no sonar nada al volver si ya venció.
- **SIN MEDIR** en emulador ni teléfono con este arreglo.
- **Límites:** el aviso suena por el volumen de notificaciones: con el teléfono en silencio o vibración, detrás solo vibra. Su tono dura unos veintinueve segundos y no se repite. Sin permiso de avisos no hay nada que suene detrás. En iPhone el aviso no se repone.
- **Qué NO tocar:** no volver a dejar el reproductor en pausa; no quitar `release`; no crear otro canal; no quitar el aviso antes de que suene el tono (C-OFERTA-SOBRE-BLOQUEO); no usar `shouldPlayInBackground` sin algo nativo que lo apague al vencer.
