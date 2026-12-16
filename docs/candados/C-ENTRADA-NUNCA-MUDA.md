## C-ENTRADA-NUNCA-MUDA · la entrada del gerente enseña el número escrito y qué revisar (15 dic 2026) — todos los países · panel

- **Qué pasó:** Fernando, gerente de operaciones de Valencia, estuvo tres días sin recibir el código de «Recibir mi código». Su cuenta guardaba el celular con 412 y él escribía 422 (mismos siete últimos dígitos). El servidor responde igual exista o no el número (a propósito, para no regalar la lista), no manda nada y no deja fila: la pantalla quedó muda.
- **Qué se hizo:** el segundo paso (`SegundoPaso` en `apps/panel/src/agente/Agente.tsx`) muestra el número que la persona escribió y qué revisar si no llega (el celular que registró su Gerente; un dígito cambiado basta), en español e inglés. El servidor NO cambia: sigue sin decir si el número existe.
- **Cómo comprobar:** `codigoPrueba.test.tsx`, bloque «C-ENTRADA-NUNCA-MUDA», visto en ROJO sin el cambio.
- **Qué NO tocar:** la respuesta neutra del servidor (anti-enumeración); no se le debe decir a la pantalla si el número existe.
