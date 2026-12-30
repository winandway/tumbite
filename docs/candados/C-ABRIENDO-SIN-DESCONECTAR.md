## C-ABRIENDO-SIN-DESCONECTAR · Mientras se abre lo que aceptó, no hay cómo desconectarse por error (28 dic 2026) — todos los países · Driver: viajes, envíos y comida · necesita app nueva

- **Qué se rompió (visto en el emulador):** tras Aceptar con la red parada, la hoja se iba antes de entrar el viaje y quedaba el inicio libre, con «Desliza para desconectarte» a mano y el viaje quizá ya suyo.
- **Causa real (leída en el código):** a los ocho segundos de confirmado sin datos la hoja se quita (C-ACEPTAR-NO-SE-PEGA), y debajo nada sabía que había un trabajo en camino. En versiones anteriores el hueco ya podía salir, al vencer o al irse la oferta de la lista.
- **Qué se hizo:**
  - `trabajoPorAbrir` y `viajes/useTrabajoPorAbrir.ts`: con el Aceptar de camino o en duda, el inicio dice «Confirmando tu viaje…»; ya suyo, «Abriendo tu viaje…» (y lo mismo con pedido, en español e inglés).
  - `PanelServicios.tsx`: en ese hueco no se pintan la barra ni las tarjetas de servicios, que también se deslizan para desconectar.
  - «Entendido» esconde la tira de arriba sin dar por resuelta la espera.
- **Segunda vuelta (medido en el emulador, modo avión al tocar Aceptar):** la primera versión soltaba la barra a los treinta segundos del fallo, sin red y con el viaje ya suyo; un deslizamiento al volver la red lo desconectó. Ahora ningún reloj la suelta sin respuesta del servidor.
- **Cuándo se suelta:**
  - Entra el trabajo.
  - El servidor contesta que no: un rechazo claro, o una lectura buena sin ese trabajo pedida más de diez segundos después de que el envío terminó de verdad (o del «sí» sin datos). Un error no cuenta. Una lectura pedida antes, o con el envío todavía vivo, tampoco.
  - Red de seguridad, solo en duda: sesenta segundos seguidos con red (`TOPE_ABRIENDO_MS`) desde la primera respuesta buena del servidor. Sin red no corre, y al volver empieza entero.
  - Ya confirmado por el servidor no hay tope: sigue «Abriendo tu viaje…» mientras las lecturas fallen. No queda atrapado: la app relee sola al menos cada minuto y reiniciarla lo suelta.
- **Sin red** no hay tope, y se dice: «Sin conexión. Confirmando tu viaje…». Cerrar y abrir la app vuelve al inicio normal. «Pausar» también se esconde.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes/abriendoSinDesconectar.test.ts apps/repartidor/src/servicios/barrasDelPanel.test.ts`.
- **SIN MEDIR** en emulador ni teléfono con este arreglo.
- **Límite:** es solo de la app. El servidor acepta la desconexión aunque haya un viaje en curso.
- **Qué NO tocar:** no soltar la barra por un reloj sin respuesta del servidor; no quitar la red de seguridad; no atar la espera a que la tira siga puesta; no cambiar los testID `conectarme` y `desconectarme`.
