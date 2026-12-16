## C-CAMILA-FORMATO · Camila escribe una idea por renglón y hace UNA pregunta a la vez (1 dic 2026, Richard por Gerencia) — todos los países · servidor

- **Qué pasó:** Camila contestaba por WhatsApp y por el chat con párrafos pegados y, a veces, varias preguntas juntas.
- **Qué se hizo:** la pieza única `formatoDeChat` (`apps/servidor/src/camila/formatoChat.ts`) pasa toda respuesta de chat (web, app, WhatsApp, SMS) a una idea por renglón, con un renglón en blanco entre bloques, las listas intactas, los enlaces enteros y UNA sola pregunta (si hay varias, queda la primera). Un renglón corto de hasta dos frases (CORTO, 90 caracteres, como «¡Hola! ¿En qué te puedo ayudar?») queda junto. El correo no pasa por aquí: va completo. Las instrucciones del modelo dicen lo mismo (`COMO_ESCRIBE_EN_CHAT`). Se aplica en `recibirMensaje` (cerebro) antes de guardar y enviar, así lo guardado es igual a lo enviado.
- **Ficha:** `docs/investigaciones-rea/2026-12-01-camila-formulario-whatsapp.md` (cómo lo hacen los bots de WhatsApp y WhatsApp Flows de Meta; decisión: formulario por conversación).
- **Pruebas en ROJO comprobadas:** `formatoChat.test.ts` y `examenAceptacion.test.ts` (sin la llamada en el cerebro, el texto del equipo de dinero sale pegado).
- **No tocar:** no mandar varias preguntas juntas; no pasar el correo por `formatoDeChat`.
