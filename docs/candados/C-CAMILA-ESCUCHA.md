## C-CAMILA-ESCUCHA · la nota de voz de soporte se baja, se pasa a texto y entra al caso; cada fallo queda anotado con su nombre (26 dic 2026, Richard por Gerencia) — todos los países · servidor, WhatsApp

- **Qué se rompió:** Camila nunca escuchó un audio. En treinta días llegaron 31 notas de voz de 25 personas por WhatsApp y ninguna se bajó ni se pasó a texto: a 15 se les pidió escribirlo, a 7 les contestó el modelo sin haber oído nada y a 5 no les contestó nadie en una hora. No había forma de saber cuántas llegaban ni por qué fallaban.
- **Causa real:** el aviso de WhatsApp de tipo audio entraba al hilo solo como la marca «(mandó un audio)». No existía ninguna pieza que bajara el archivo ni un motor de transcripción.
- **Qué se hizo:** `apps/servidor/src/camila/percepcion/`. `escucharAudio` baja el archivo con el token, mira que sea un audio de verdad y cuánto dura (`formatoAudio.ts`), lo manda al motor (`transcriptor.ts`) y devuelve el texto, que entra al hilo como mensaje de la persona, junto con sus textos y capturas (la ráfaga los une). Los tramos que el motor no oyó con seguridad van marcados `[¿…?]` y el texto guía manda preguntar solo por eso (`REGLAS_DE_MEDIOS`). Cada audio deja una fila en `camila_medios` con su estado: transcrito, entendido_mal, sin_voz, no_transcribio, no_descargo, sin_archivo, formato, grande, muy_largo, tope, apagado o solo_personas. Los contadores salen por `GET /datos/admin/camila/percepcion`.
- **Costo con tope en código:** el motor sale de una lista cerrada (`MOTORES_ESCUCHA`) y solo se enciende con dos ajustes del servidor, el motor y su llave. Sin ellos, la escucha está apagada y Camila pide el mensaje por escrito, como antes. Topes: cincuenta centavos de dólar al día en total, cinco minutos por audio y doce audios por persona al día. Al llegar al tope no se llama al motor.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `escucha.test.ts` y `formatoAudio.test.ts`, con audios de prueba generados, en español y en inglés. Quitando el texto oído de `whatsappEntrante.ts` fallan cuatro pruebas (ENTENDIDA, EN INGLÉS, JUNTO y DUDOSO).
- **Qué NO tocar:**
  - Un motor nuevo entra por la lista cerrada, con su precio y prepago; nunca por una dirección escrita en un ajuste.
  - No quitar los topes ni dejar que un fallo del motor lance un error: el mensaje de la persona tiene que entrar siempre.
  - Quien pidió atención solo por personas no pasa por el motor (`solo_personas`).
  - Un audio que no se pudo abrir nunca se contesta como si se hubiera oído.
  - Ningún texto para la persona nombra al proveedor ni dice que la escucha una máquina (C-CAMILA-SIN-AVISO).
  - Las pruebas usan solo audios generados; nunca audios reales de usuarios.
- **Estado real al escribir esto:** construido y probado con audios de prueba y un motor simulado. Sin medir en producción: el motor de pago no está encendido porque falta el sí de Richard y su llave.
