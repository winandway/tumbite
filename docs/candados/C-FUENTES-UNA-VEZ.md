## C-FUENTES-UNA-VEZ · Las fuentes de las apps web viajan una sola vez (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países · web

- **Qué pasaba:** las tres apps web (cliente en /app, Driver en /driver, Merchant en /restaurant) traían cada una su copia de las mismas fuentes e íconos de Expo: 64 archivos y 4,3 MB repetidos, con el paquete a 111,8 MB de un tope de 112 que no se sube.
- **Qué se hizo:** `scripts/una-sola-vez.mjs`, dentro de `scripts/empaquetar.sh`, quita de Driver y Merchant todo archivo de `assets/` con los MISMOS bytes en la misma ruta de /app y cambia sus referencias a `/app/assets/…`. Un archivo con otros bytes, o que solo tiene una app, no se toca.
- **Cómo comprobar:** `npx vitest run scripts/verify/unaSolaVez.test.mjs` (vista en rojo sin el guion). En el paquete real, ninguna referencia de /driver ni /restaurant queda sin su archivo.
- **Qué NO tocar:** no quitar el paso del empaquetado ni compararlo por nombre en vez de por bytes.
