## C-CHAT-ENVIA-LO-ESCRITO · El chat manda lo último que se escribió (30 dic 2026, encontrado al ensayar el chat para Apple) — todos los países · Divoox, Driver y Merchant

- **Qué se vio:** en el simulador, uno de cinco mensajes escritos a velocidad de máquina salió cortado («I» en vez de la frase entera). A ritmo de persona no se repitió.
- **Causa:** sin demostrar. Lo más probable es que el botón leyera el texto de antes del último repintado. También se vio en el código que, al terminar el envío, se borraba lo que la persona hubiera seguido escribiendo.
- **Qué se hizo:** `packages/movil/src/ChatPedido.tsx` manda una referencia viva y solo quita de la casilla lo que ya se mandó.
- **Cómo comprobar (vista en ROJO):** `npx vitest run packages/movil/src/registroYChat.test.ts`.
- **Qué NO tocar:** `enviar()` no vuelve a leer `texto` ni a vaciar la casilla a ciegas.
