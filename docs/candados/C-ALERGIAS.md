## C-ALERGIAS (2 nov 2026) — todos los países

- **Qué es:** casilla «Alergias» en el carrito, aparte de las indicaciones (como «Allergy requests» de Uber Eats). El restaurante la ve resaltada en rojo en su app y en el panel, y arriba del ticket impreso («*** ALERGIA: … ***»).
- **Cómo funciona:** columna `pedidos.alergias` (TEXT, vacía por defecto) que llega con `COLUMNAS` de `esquema.ts` (no en schema.sql). El esquema del pedido la acepta hasta 200 letras y `aPedido` la devuelve. Si el restaurante no puede cumplirla, usa «Rechazar» (devolución total, ya existía).
- **Prueba:** `apps/servidor/src/alergias.test.ts` (en rojo si el pedido no la devuelve).
- **Qué NO tocar:** el rojo es correcto aquí (es un riesgo, no un éxito); sin emojis (regla sinEmojis).
