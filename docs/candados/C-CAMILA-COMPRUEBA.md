## C-CAMILA-COMPRUEBA · Camila mira la cuenta de quien escribe antes de contestar (23 dic 2026, orden de Richard por Gerencia) — todos los países · servidor (Camila en todos sus canales)

- **Qué se rompió:** «no me llegan carreras», «me cancelaron», «no me llegó la recarga» recibían una guía general o «le paso tu caso al equipo», y una persona del equipo tenía que mirar la base a mano cada vez. Palabras de Richard: _«no tenemos la capacidad de atender esto… se tiene que automatizar… puede ver si lo que está preguntando el usuario es real o no»_.
- **Causa real:** Camila solo tenía el estado de la cuenta y el saldo. No veía ofertas, conexión, viajes, movimientos ni la versión de la app. Además, dos silencios: una respuesta del equipo por la puerta de Gerencia la callaba 12 horas, y una segunda pregunta seguida con la misma respuesta no recibía nada.
- **Qué se hizo:**
  - `camila/comprobarTexto.ts` reconoce de qué se queja, por palabras. `camila/comprobar.ts` elige qué mirar; `comprobarCarreras.ts`, `comprobarViaje.ts` y `comprobarDinero.ts` leen y escriben la respuesta.
  - Si lo que cuenta no coincide con los datos, dice lo que ve y pregunta. Nunca acusa ni da por cierto.
  - Si hace falta una persona (dinero cobrado por un viaje que no se hizo, un cargo, un viaje que el conductor soltó, insistir con lo mismo), el caso se abre con «Comprobado: …» para que el equipo solo decida. Un reclamo de dinero sigue abriendo caso siempre (C-CAMILA-DINERO-AL-EQUIPO).
  - Textos fijos revisados (`frecuentes.ts`): uniforme, bolso, casco y calcomanía; cómo paga el pasajero; cortes de pago; dónde van los papeles; el código del viaje. `tipoComercio.ts`: qué comercios se registran hoy, leído del servidor. `tarifas.ts`: el mínimo de Moto o de Carro, con la ciudad de su último viaje si la ficha no la tiene.
  - La puerta del equipo ya no calla a Camila (`respuestaEquipo.ts`); desde el panel siguen las 12 horas. Si el equipo hizo una pregunta por la puerta, lo que la persona contesta abre su caso (`elEquipoPregunto`).
- **Cómo comprobar (vista en ROJO):** `apps/servidor/src/camila/comprobar.test.ts` (35 pruebas: los cuatro puntos, las veinte lecciones de la bitácora de Camila, los límites, la puerta y la ráfaga). Sin la revisión de la cuenta fallan 21. También se vieron en rojo, una por una: el historial al proveedor, la pausa de la puerta, la pregunta del equipo, los textos fijos, el tipo de comercio, el precio de Carro y el caso de la comisión que no volvió.
- **Qué NO tocar:**
  - Solo se lee, con índice y con tope, y solo la cuenta ligada (`usuario_id`). Un correo sin confirmar no tiene cuenta que mirar.
  - Nunca sale nada de otra persona: ni nombre, ni teléfono, ni dirección, ni dónde está.
  - No mueve dinero, no aprueba y no promete devolver.
  - Lo comprobado se guarda con la marca `comprobado:` y no va al proveedor de IA, ni con permiso (`ultimosMensajes`). No quitar la marca ni ese filtro.
