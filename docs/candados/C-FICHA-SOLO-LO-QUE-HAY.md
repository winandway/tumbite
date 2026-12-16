## C-FICHA-SOLO-LO-QUE-HAY (11 nov 2026) — todos los países

- **Qué pasó:** las fichas de Google Play seguían con el ícono y el gráfico negros del 26 oct (las tres apps se veían iguales) y la del Driver prometía «retiros cuando quieras» con una captura del retiro al banco, cuando los retiros están apagados. El auditor de tiendas dio NO APTO por eso (`~/Gerencia/auditorias-tiendas/2026-11-11-divoox-google-play.md`).
- **Arreglo:** `scripts/marca/graficos-google-play.mjs` hace el gráfico destacado con el color y el «para quién es» de cada app; `scripts/tiendas/imagenes-google-play.mjs` sube ícono, gráfico y capturas a todas las fichas y NO sube la captura del retiro; `fichas-google-play.json` ya no promete retiros (y el guion de textos también pone al día las fichas es-ES y es-US).
- **Cuándo se revierte:** el día que Richard encienda los retiros se devuelve la frase y la captura (quitar el filtro `retiro-al-banco`).
- **Candados de revisión:** las tres apps están publicadas desde el 30 oct (comprobado en la página pública de Google Play); los candados viejos se movieron a `~/.config/tumbite/play-aprobadas/`. Cada subida vuelve a poner el suyo.
