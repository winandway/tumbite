## C-COBRO-EFECTIVO-CLARO · al terminar en efectivo, Driver dice «Cóbrale al pasajero ahora» y pregunta si le pagó (31 dic 2026, autorizado por Richard; caso C-12 de Valencia) — todo país con pago en efectivo · Driver y servidor

- **Qué se rompió:** un conductor terminó un viaje en efectivo y no le cobró al pasajero, porque creyó que el pago entraba por la app. La pantalla decía «Viaje terminado» con una palomita verde y el monto en verde; «Cobra en efectivo» iba en letra pequeña y gris. No se preguntaba si le habían pagado, así que tampoco quedaba registro.
- **Qué se hizo:**
  - Mientras falte cobrar no sale la palomita. Se lee en grande «Cóbrale al pasajero ahora» y debajo «Te paga a ti, en la mano. Divoox no te lo abona».
  - «Listo» se cambia por «Ya me pagó» y «No me pagó»: sigue siendo un solo toque. La respuesta va a `viajes_efectivo` por `POST /datos/conductor/operaciones/:id/efectivo`, la ruta del pago dividido.
  - «No me pagó» abre el caso `efectivo_viaje` del equipo con lo que se esperaba. No mueve dinero ni le cobra nada al pasajero.
  - La pregunta nunca atrapa: «Ya me pagó» sale aunque falle el internet, y si «No me pagó» no se pudo anotar, lo dice y aparece «Listo».
  - El aviso de verificación de documentos ya no puede tapar esta pantalla: espera a que se cierre el viaje (`!cierreAbierto` en `Inicio.tsx`). Se vio al tomar las capturas.
- **Solo pregunta en viajes con pasajero (Moto, Carro y Motorratón), cuando el pasajero paga él mismo.** No pregunta en envíos, carga ni motocarga (paga quien envía, al recoger) ni en un viaje para otra persona (paga quien lo pidió, antes de que suba): al terminar, el conductor está con alguien que no debe nada. Tampoco con pago móvil, tarjeta, pago dividido (ya se confirmó en el viaje), monto en revisión, nada que cobrar en mano o mientras el cierre siga sin conexión. La regla es una sola función: `hayQueCobrarEfectivo` en `apps/repartidor/src/viajes/cierreViaje.ts`.
- **«No me pagó» siempre deja caso:** si la primera vez se guardó la respuesta pero no se pudo abrir el caso, repetir el toque lo abre, una sola vez. La respuesta queda en el cierre: no se vuelve a preguntar al cambiar de pestaña.
- **Cómo comprobar (visto en ROJO sin el arreglo):** `npx vitest run apps/repartidor/src/viajes/cobroEfectivoClaro.test.ts apps/servidor/src/rutas/pagoDivididoViajes.test.ts`.
- **Visto en pantalla (31 dic, servidor local):** español en El Vigía e inglés en Novi, a 412 y a 360 de ancho; «Ya me pagó» y «No me pagó» quedaron guardados, y sin internet salió el aviso con «Listo».
- **Límite:** cerrado sin conexión no hay pregunta y no queda registro (si la señal vuelve con el cierre a la vista, sí pregunta). Si acepta otro viaje con la pregunta abierta, tampoco queda registro. Los datos empiezan con la versión de Driver que lo trae.
- **Qué NO tocar:** no volver a poner la palomita ni «Listo» solo mientras falte cobrar; no convertir la pregunta en un paso del que no se pueda salir.
