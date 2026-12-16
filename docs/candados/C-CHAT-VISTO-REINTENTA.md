## C-CHAT-VISTO-REINTENTA · El «visto» del chat del viaje se repite si falla, y cada aviso vuelve a abrir el chat (25 nov 2026) — todos los países · apps de clientes y Driver

- **Qué fallaba (revisor de calidad):** `packages/movil/src/ChatPedido.tsx` marcaba «visto» con `.catch(() => undefined)`: si fallaba, el número rojo de mensajes sin leer se quedaba pegado sin que nadie se enterara. Y en la app de clientes, tocar un segundo aviso de mensaje con el chat ya cerrado no lo volvía a abrir (el parámetro era siempre «1»).
- **Qué se hizo:** el «visto» queda pendiente si falla y se repite en la siguiente consulta (cada 4 s), con aviso en el registro. El aviso de mensaje lleva la hora del toque (`chat=<número>`) y `ViajeEnCurso` abre el chat con cada valor nuevo, igual que Driver.
- **Cómo se comprueba:** `apps/repartidor/src/rediseno/candadoCodigoYChat.test.ts`, bloque C-CHAT-VISTO-REINTENTA, visto en ROJO con el código viejo.
