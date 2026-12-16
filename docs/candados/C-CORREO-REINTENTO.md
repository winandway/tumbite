## C-CORREO-REINTENTO · Un corte suelto con el servicio de correo no tranca las publicaciones (24 nov 2026) — todos los países · servidor

- **Qué se rompió y cómo se veía:** la publicación de main 1a92d58 se frenó en el semáforo del sitio de pruebas: la salud respondía 503 porque la pieza `correo` estaba en `error`. Había un solo fallo en 24 horas: «No se pudo hablar con el servicio de correo: TimeoutError» (21:01 UTC, durante una pasada de pruebas). Con un único corte, la pieza queda en rojo 24 horas y ninguna publicación pasa el semáforo en todo ese tiempo.
- **Causa real:** `enviarCorreo` anotaba el fallo al primer corte de red o de tiempo, sin reintentar.
- **Qué se hizo:** `apps/servidor/src/correo.ts` reintenta una sola vez cuando el primer intento no obtiene respuesta (corte de red o de tiempo). Solo si el segundo intento también falla se anota el fallo en `correo_fallos`. Un error con respuesta del servicio (rechazo, rebote, cupo) no se reintenta. El aviso del primer corte queda en `console.error`.
- **Cómo se comprueba:** `apps/servidor/src/correoReintento.test.ts` (corte y luego respuesta: sale el correo en dos intentos; dos cortes: falla y no hay tercer intento). Vista en ROJO quitando el reintento.
- **Qué NO tocar:** el canario sigue en rojo con un fallo real (dos intentos fallidos). No se sube el umbral del canario ni se quita la pieza del semáforo.
