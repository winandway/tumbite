## C-DESLIZAR-TEXTO-ENTERO (19 nov 2026) — todos los países

- **Qué se rompió y cómo se veía:** en la versión web de Driver, en pantallas de 360 de ancho, el botón de deslizar decía «Desliza para terminar el vi…», cortado con puntos suspensivos.
- **Causa real:** el texto del deslizador confiaba en `adjustsFontSizeToFit`, que en la web no hace nada; con `numberOfLines={1}` el navegador cortaba el texto.
- **Qué se hizo:** la pieza `packages/movil/src/letraQueCabe.ts` calcula la letra más grande (hasta 17, mínimo 12) con la que el texto cabe en el ancho medido del deslizador, y `Deslizador.tsx` la usa para su texto. En las apps nativas sigue además el ajuste propio del sistema.
- **Cómo se comprueba:** `npx vitest run packages/movil/src/letraQueCabe.test.ts`. A mano: Driver web a 360 de ancho, viaje en curso; el botón se lee entero.
- **Qué NO tocar:** no volver a un `fontSize` fijo en el texto del deslizador.
