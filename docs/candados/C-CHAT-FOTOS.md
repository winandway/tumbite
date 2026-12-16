## C-CHAT-FOTOS (30 oct 2026) — todos los países

- **Qué es:** fotos dentro del chat del pedido (brecha 2 de `docs/investigaciones-rea/2026-10-29-tiendas-reemplazos.md`, estilo Instacart). `POST /datos/pedidos/:id/mensajes/foto` (bytes, solo imágenes reales, 3 MB, chat abierto) guarda en `chat/<pedido>/…` y anota `mensajes_pedido.foto_clave`; `GET /datos/pedidos/:id/mensajes/:mid/foto` solo para los del pedido y soporte. `ChatPedido` recibe `elegirFoto` (cliente: galería; Driver: cámara) y muestra la foto con `api.verFoto`.
- **Candado:** `operacion.test.ts` («el chat lleva fotos…»: texto disfrazado da 415, un extraño no la ve).
- **C-CHAT-FOTOS, lección (30 oct):** el botón se llamaba «Send a photo» y el recorrido buscaba «Send»: dos botones y la verificación en la nube cayó, frenando la publicación de todo el día. Ahora se llama «Adjuntar una foto» / «Attach a photo». Antes de publicar algo que agrega botones a pantallas del recorrido, correr el recorrido completo en local.
