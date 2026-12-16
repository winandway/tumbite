## C-MAPA-PANTALLA-LIMPIA · El mapa de Google va sin botones de sobra y con los créditos intactos (15 nov 2026) — todos los países

- **Qué es:** `opcionesMapaGoogle` (`packages/compartido/src/mapaWebGoogle.tsx`) crea todos los mapas web sin el botón del teclado (`keyboardShortcuts: false`) y, en pantallas táctiles (`pantallaTactil()`), sin los botones de acercar y alejar. En la computadora los de acercar se quedan.
- **Qué NO hay que tocar:** el logo de Google y la línea de datos y términos. La política de atribución de Google prohíbe quitarlos, ocultarlos o taparlos; nada de estilos que los escondan.
- **Costo (para no asustarse ni encarecerlo):** el mapa vectorial con relieve cuesta lo mismo que el plano (Dynamic Maps, 10.000 cargas gratis al mes). Las apps de Android usan `customMapStyle` sin identificador de mapa y por eso son gratis; ponerles identificador las vuelve de pago.
- **Prueba:** `packages/compartido/src/mapaWebGoogle.test.ts` («C-MAPA-PANTALLA-LIMPIA»), vista en rojo antes del cambio.
- **Ficha con fuentes:** `docs/investigaciones-rea/2026-11-15-mapa-precio-y-creditos.md`.
