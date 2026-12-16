## C-SESION-REINTENTA: un corte puntual no deja la app en «No pudimos confirmar tu sesión» (19 oct 2026)

- **Qué pasó:** en staging, un corte de conexión del alojamiento hizo fallar una vez la consulta de la sesión al abrir el buscador; la app del cliente mostró «No pudimos confirmar tu sesión» y se quedó ahí hasta que alguien tocara «Reintentar». El recorrido se agotó por tiempo esperando.
- **Cómo quedó:** `confirmarSesionConReintentos` (`packages/compartido/src/confirmarSesion.ts`): reintenta sola dos veces (0,8 s y 2,5 s) si no se pudo confirmar por red, servidor o tiempo; un 401 o 403 no se reintenta. `packages/movil/src/sesion.tsx` la usa. La pantalla de reintento sigue existiendo si los tres intentos fallan.
- **Pruebas:** `confirmarSesion.test.ts` (corte puntual, 401 sin reintento, tres cortes) y la comprobación de que las apps la usan.
