## C-SIN-RED-LECTURA · sin señal, una lectura dice solo «Sin conexión», sin hablar de lo escrito (23 dic 2026, prueba en el emulador de Gerencia) — todos los países · las tres apps y la web (api compartida)

- **Qué se rompió:** al abrir la billetera o el inicio sin señal salía «Sin conexión. Lo que escribiste sigue aquí», sin haber escrito nada (capturas 02a y 02f de la prueba del 23 dic).
- **Causa real:** `packages/compartido/src/api.ts` usaba el mismo texto para todo pedido sin respuesta, lectura o envío.
- **Qué se hizo:** en una lectura (GET) el aviso dice «Sin conexión. Revisa tu internet e intenta de nuevo en un momento.» / «No connection. Check your internet and try again in a moment.». En un envío se queda «Lo que escribiste sigue aquí» / «Your info is safe here».
- **Cómo comprobar (vista en ROJO antes del arreglo):** `packages/compartido/src/api.test.ts`, bloque C-SIN-RED-LECTURA (los dos idiomas, lectura y envío).
- **Qué NO tocar:** no volver a un texto único para lecturas y envíos.
