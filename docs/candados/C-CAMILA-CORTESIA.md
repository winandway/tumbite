## C-CAMILA-CORTESIA — un saludo se contesta con un saludo (18 nov 2026, Richard) — todos los países

- **Qué pasó:** Richard escribió «Hola» en el chat de divoox.com y Camila contestó «No estoy segura de haberte entendido». Sin IA, un saludo no coincidía con ninguna guía y caía en «no supo».
- **Cómo quedó:** `cortesiaDe` (`camila/identidad.ts`) reconoce cuando el mensaje ENTERO es un saludo, un «gracias», un «ok» o una despedida (español e inglés, con o sin «Camila») y `recibirMensaje` responde desde el código, antes del modelo: «¡Hola! ¿En qué te puedo ayudar?», «Con mucho gusto…», «Perfecto…», «¡Hasta luego!…». Igual con IA y sin ella (no gasta una llamada). No cuenta como intento fallido ni abre caso. «Hola, ¿cómo pido una moto?» sigue a la guía.
- **Candado (visto en rojo el 18 nov apagando `cortesiaDe`: 31 pruebas):** `tono.test.ts`, bloque C-CAMILA-CORTESIA.
- **Qué NO tocar:** no meter en la lista palabras que pueden ser una respuesta de verdad («sí», «ya»).
