## C-CHAT-SIN-DOBLES — un mensaje del chat nunca se ve dos veces (1 nov 2026, todos los países)

- **Qué se vio:** en el recorrido del sitio de pruebas (red lenta), el mensaje del cliente salió dos veces en su chat: la consulta de cada 4 s y la de después de enviar se cruzaban y las dos traían el mismo mensaje.
- **Qué hay:** `unirMensajes` en `packages/compartido/src/chatMensajes.ts` (une por número de mensaje, sin repetir, en orden) y `ChatPedido.tsx` la usa; el «desde» guarda el número mayor visto.
- **Prueba:** `chatMensajes.test.ts`, comprobada en rojo.
