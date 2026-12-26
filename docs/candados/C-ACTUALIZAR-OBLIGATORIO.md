## C-ACTUALIZAR-OBLIGATORIO · una Driver vieja no trabaja hasta actualizar (16 dic 2026, Richard por Gerencia) — todos los países · servidor, Driver Android, paquete compartido

Una Driver por debajo de la mínima no se conecta ni recibe nada nuevo. Termina lo que lleva en curso, y en Android se actualiza dentro de la app.

- **Qué se rompió:** la «Mínima que sigue sirviendo» de Configuración (C-AVISO-ACTUALIZAR) nunca se usó. Si se ponía, pasaban tres cosas:
  - la pantalla que no se cierra cortaba al conductor en pleno viaje;
  - el servidor lo dejaba conectarse y le seguía mandando ofertas;
  - «Actualizar» abría la tienda en vez de actualizar dentro de la app.
    Richard: «Amazon, Instacart, DoorDash no te dejan trabajar hasta que actualices».
- **Causa real:**
  - El servidor solo frenaba con la variable `APP_VERSION_MINIMA`, que corta TODA la API, también el viaje en curso.
  - La pantalla no sabía si había trabajo en curso.
  - No había flujo de Google Play dentro de la app.
  - Ficha: `docs/investigaciones-rea/2026-12-16-actualizar-obligatorio.md`.
- **Qué se hizo:**
  - **Servidor**, en `apps/servidor/src/appVieja.ts`:
    - `conectarRepartidor` responde 426 con el código `actualizar_app` y el mensaje de actualizar, en los dos idiomas. Desconectarse sigue funcionando.
    - El despacho de viajes, de pedidos y del conductor de confianza salta a quien tiene, en todos sus teléfonos activos, una Driver por debajo de la mínima.
    - `GET /datos/conductor/trabajo-en-curso` dice si el conductor tiene un pedido, un viaje o una ruta en curso.
  - **App**, en `packages/movil/src/AvisoVersion.tsx`, con `modoObligatorio` de `packages/compartido/src/avisoVersion.ts`:
    - Con trabajo en curso, o mientras no lo sabe, muestra arriba la tarjeta «Actualiza al terminar».
    - Sin trabajo en curso, muestra la pantalla que no se cierra.
  - **Android**: al bloquear se abre el flujo inmediato de Google Play.
    - Lo hace el módulo propio `packages/actualizar-play`, con Play Core `app-update:2.1.0`.
    - Si Play no lo ofrece (instalador directo o versión todavía no en Play), abre la tienda.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `apps/servidor/src/actualizarObligatorio.test.ts`: con la pieza rota, tres de cuatro pruebas quedan en rojo.
  - `packages/compartido/src/avisoVersion.test.ts`: falló sin `modoObligatorio`.
  - En pruebas, poner la mínima de Driver y conectarse con una versión vieja: responde 426 con «Actualízala desde Google Play».
  - Con un viaje aceptado, se ve la tarjeta de «al terminar», no la pantalla que no se cierra.
- **Qué NO tocar:**
  - Ninguna ruta del viaje en curso (pasos, ubicación, cobro) mira la versión.
  - Sin mínima puesta, nada cambia.
  - Una versión desconocida nunca frena a nadie.
  - `APP_VERSION_MINIMA` sigue cortando toda la API: es la emergencia, no el camino normal.
  - La zona de desconexiones (C-SENAL-NO-DESCONECTA) no se toca.

**Cambiado el 26 dic 2026 (C-ACTUALIZAR-COMO-LOS-GRANDES).** Ya no vale «una Driver por debajo de la mínima no recibe nada nuevo»: eso es solo para la mínima CRÍTICA. La de rutina se exige al conectarse estando desconectado y sin trabajo; un conectado sigue recibiendo ofertas.
