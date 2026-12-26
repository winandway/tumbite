## C-ZONA-IDIOMA · el idioma de la ciudad se cambia desde su tarjeta (26 dic 2026, Gerencia) — todos los países · servidor y panel

- **Fecha:** 26 dic 2026 · **País:** todos · **Pidió:** Gerencia, al abrir la zona real de Novi.
- **Qué pasaba:** la zona real de Novi quedó con idioma español y no había dónde cambiarlo. El servidor
  guardaba el idioma solo al escribir la ciudad entera; la tarjeta de Zonas no tenía casilla. Además, la
  lista de zonas del superadmin no devolvía el idioma, así que ni siquiera se veía.
- **Causa real:** el campo existía en la tabla y en la ruta que crea la ciudad, pero nunca llegó a la
  ruta que edita una zona ni a la pantalla.
- **Qué se hizo:** la lista de zonas del equipo trae `idioma`; la ruta que edita una zona acepta
  `idioma` (`es` o `en`) sin tocar nada más; la tarjeta de cada zona tiene la casilla «Idioma de la
  ciudad» y guarda al elegir. Si el servidor no guarda, se dice y la casilla vuelve a lo que hay.
- **Cómo comprobar:** `apps/servidor/src/zonaIdioma.test.ts` y `apps/panel/src/panel/ZonaIdioma.test.tsx`.
  Comprobadas en rojo: sin guardar el idioma en la ruta fallan dos pruebas del servidor; sin mandarlo
  desde la tarjeta falla la del panel.
- **Qué NO tocar:** cambiar el idioma no cambia nombre, moneda, hora ni si la ciudad está activa. Otro
  cambio de la tarjeta (activar, foto de la puerta) no cambia el idioma.
- **No cubierto:** la ruta que crea la ciudad entera sigue poniendo inglés si no se le manda idioma.
