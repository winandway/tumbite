## C-PUERTA-SE-ABRE-SOLA · Si el código no puede salir, la persona entra sin reiniciar la app (30 dic 2026, encontrado al ensayar el registro para Apple) — todos los países · Divoox, Driver y Merchant

- **Qué se rompió:** una cuenta nueva cuyo código no salía por ningún canal se quedaba parada en «Confirma tu celular» hasta cerrar y volver a abrir la app. Además la pantalla decía a la vez «Te mandamos un código» y «No pudimos mandar el código». Al cambiar a un número de un país sin código, decía «Tu celular quedó confirmado» sin ser verdad.
- **Causa real:** el servidor abre la puerta (C-TELEFONO-SIN-CANAL), pero la app solo volvía a preguntar al arrancar.
- **Qué se hizo:** en `packages/movil/src/PuertaTelefono.tsx`, si el envío responde 503 se consulta la puerta ahí mismo. Solo si el servidor ya la abrió, la pantalla dice que no salió, pide mirar el número y ofrece «Continuar» y «Cámbialo». No ofrece otro código: con la puerta abierta el servidor contesta 409. Abierta desde el pago, pregunta una sola vez y no se cierra sola. «Te mandamos» solo aparece si el servidor contestó que salió.
- **Cómo comprobar (vista en ROJO):** `npx vitest run packages/movil/src/registroYChat.test.ts`.
- **Qué NO tocar:** `alSinCanal` nunca muestra «confirmado». El panel web tiene su propia pieza (`apps/panel/src/panel/PuertaCelular.tsx`) y sigue sin este arreglo: es de un módulo congelado.
