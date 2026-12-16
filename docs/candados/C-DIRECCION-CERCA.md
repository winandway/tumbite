## C-DIRECCION-CERCA (29 oct 2026) — todos los países

- **Qué se rompía:** al escribir «100 Biscayne» en el carrito, desde Miami, las primeras sugerencias eran de Canadá y Ohio. La mayoría de las casillas de dirección no mandan la ubicación de la persona, y sin ella Google no sabe qué va primero.
- **Arreglo:** `/datos/lugares/sugerencias` usa la ubicación que manda la pantalla y, si no hay, la ciudad aproximada de la conexión (`request.cf` de Cloudflare, o las cabeceras `cf-iplatitude`/`cf-iplongitude`), con un radio de 30 km como preferencia (no como límite). En el carrito, sin GPS, se usa la ubicación de la tienda.
- **Prueba:** `lugares.test.ts` («C-DIRECCION-CERCA», en rojo sin el arreglo).
