## C-CHAT-ENVIA-LO-ESCRITO · Ninguna letra se pierde al escribir en el chat ni en el destino (30 dic 2026, encontrado al ensayar la app para Apple) — todos los países · Divoox, Driver y Merchant

- **Qué se rompió:** en el iPhone, al escribir muy rápido en una casilla recién abierta, se perdía el final. El chat mandó «I am at the main» de una frase más larga; el destino quedó en «Sambil Valencia» sin «Carabobo».
- **Causa:** la casilla llevaba `value`. Comprobado el 30 dic en el simulador, en el chat y con la app recién abierta: con `value`, cortada 2 de 2; sin `value`, entera 2 de 2; la app Ajustes de Apple, entera 2 de 2. La explicación (React Native repone un texto viejo cuando la pantalla se repinta) es inferida. A ritmo de persona nunca se vio.
- **Qué se hizo:** `packages/movil/src/ChatPedido.tsx` y `apps/cliente/src/viajes/BuscarDestino.tsx` ya no pasan `value`: la casilla es dueña de su texto y se vacía con `clear()`. El chat manda `escrito.current`, se vacía al tocar «Enviar» (lo que se siga escribiendo es el mensaje siguiente, sin repetirse) y, si falla, la casilla recupera lo que no salió.
- **Cómo comprobar (vista en ROJO):** `npx vitest run packages/movil/src/registroYChat.test.ts`.
- **Sin tocar:** las demás casillas (`Campo`, formularios) siguen con `value`; en el registro no se vio corte.
- **Qué NO tocar:** no volver a poner `value` en estas dos casillas.
