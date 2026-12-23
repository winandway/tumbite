## C-ARRANQUE-SIN-SENAL · con la sesión guardada, la app se ve en 4 s aunque no haya señal (23 dic 2026, Gerencia, T2 de la prueba del tren f3558841f0) — todos los países · Driver, Divoox y Merchant

- **Qué se rompió:** al abrir Driver sin señal, el logo se quedaba entre 20 y 45 segundos (captura a1).
- **Causa real, medida en el registro del emulador:**
  - Unos 30 s pasaron antes de que el código de la app empezara a correr. El emulador estaba sin memoria (la Mac en amarillo, una limpieza de memoria de 7 s). Ese tramo no depende de la red: la misma versión, con señal, arrancó en 1,7 s tres minutos antes.
  - Lo que sí era nuestro:
    1. **La puerta del celular sin tope:** antes de montar la app se preguntaba por la puerta del celular, `GET /datos/cuentas/telefono`. Con señal mala, el servidor ni contesta ni falla: la lectura espera 15 s y se repite otros 30. Así la ruedita tapaba la app hasta 45 s. El modo avión falla al instante, por eso no se veía siempre.
    2. **Driver mandaba a «Entrar»:** con una sesión guardada por una versión anterior, que no tiene la persona, la sesión no se podía confirmar sin señal. Parecía un cierre de sesión. Divoox y Merchant ya ofrecían reintentar.
- **Qué se hizo:**
  - En `PuertaTelefono`, si la puerta no contestó en `ESPERA_MAXIMA_PRECARGA_MS` (4 s), la app se monta igual.
    - Si la red falla de verdad, sale la franja «sin conexión» con su sondeo.
    - Si la puerta llega después y pide confirmar el celular, lo pide la franja, sin tapar ni desmontar, y bloquea la próxima vez que se abra la app (como en C-FRANJA-SIN-RED-VUELVE).
    - La versión mínima no cambia: es una capa aparte que espera el viaje en curso.
  - En Driver, `app/index.tsx` muestra `SesionSinConfirmar` cuando no se pudo confirmar, igual que `ConSesion`.
- **Cómo comprobar (vistas en ROJO antes del arreglo):**
  - `packages/movil/src/puertaUnSoloArbol.test.ts -t T2`
  - `apps/repartidor/src/arranque/sesionSinConfirmarDriver.test.ts`
- **Qué NO tocar:**
  - No volver a esperar la puerta del celular sin tope antes de montar la app.
  - No quitar el sondeo de la franja sin red.
  - Driver nunca manda a «Entrar» por falta de señal.
