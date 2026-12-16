## C-PLAY-NO-CANCELAR (30 oct 2026) — todos los países

- **Qué se rompió:** cada subida a Google Play cancelaba el envío en revisión anterior. Divoox y Divoox Driver tenían nueve envíos «Cancelada» en su Actividad de envío y la lista de apps decía «Aún no se envió a revisión». El script decía «a revisión de Google» y eso se le repitió a Richard sin comprobarlo en la consola.
- **Arreglo:** `scripts/tiendas/publicar-google-play.mjs` no sube si existe `~/.config/tumbite/play-en-revision/<paquete>` (sale con código 3 y explica por qué); al subir, pone el candado. Se quita a mano cuando Google aprueba. `FORZAR=1` solo si Richard lo pide.
- **Cómo se comprueba:** consola de Google Play, cuenta go@windoce.com (cuenta 2 del Chrome) → app → Descripción general de la publicación → Actividad de envío: el último envío dice «En revisión» y ninguno nuevo lo cancela.
