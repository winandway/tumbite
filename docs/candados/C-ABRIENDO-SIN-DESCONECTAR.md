## C-ABRIENDO-SIN-DESCONECTAR · Mientras se abre lo que aceptó, no hay cómo desconectarse por error (28 dic 2026) — todos los países · Driver: viajes, envíos y comida · necesita app nueva

- **Qué se rompió (visto en el emulador):** tras Aceptar con la red parada, la hoja se iba antes de entrar el viaje y quedaba el inicio libre, con «Desliza para desconectarte» a mano y el viaje quizá ya suyo.
- **Causa real (leída en el código):** a los ocho segundos de confirmado sin datos la hoja se quita (C-ACEPTAR-NO-SE-PEGA), y debajo nada sabía que había un trabajo en camino. En versiones anteriores el hueco ya podía salir, al vencer o al irse la oferta de la lista.
- **Qué se hizo:**
  - `trabajoPorAbrir` y `viajes/useTrabajoPorAbrir.ts`: con el Aceptar de camino o en duda, el inicio dice «Confirmando tu viaje…»; ya suyo, «Abriendo tu viaje…» (y lo mismo con pedido, en español e inglés).
  - `PanelServicios.tsx`: en ese hueco no se pintan la barra ni las tarjetas de servicios, que también se deslizan para desconectar.
  - «Entendido» esconde la tira de arriba sin dar por resuelta la espera.
- **Cuándo termina:** entra el trabajo, el servidor dice que no es suyo, o a los treinta segundos (`TOPE_ABRIENDO_MS`, la última pregunta de `MS_REPREGUNTAR_AVISO`). El plazo cuenta desde el toque y, al quedar en duda o confirmado, otra vez desde ahí.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes/abriendoSinDesconectar.test.ts apps/repartidor/src/servicios/barrasDelPanel.test.ts`.
- **SIN MEDIR** en emulador ni teléfono con este arreglo.
- **Límite:** es solo de la app. El servidor acepta la desconexión aunque haya un viaje en curso.
- **Qué NO tocar:** no quitar el tope (quedaría atrapado); no atar la espera a que la tira siga puesta; no cambiar los testID `conectarme` y `desconectarme`.
