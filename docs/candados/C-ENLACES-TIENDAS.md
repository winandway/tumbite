## C-ENLACES-TIENDAS (4 nov 2026, Richard con capturas de Google Play en Android). Todos los países.

- **Qué pasaba:** las tres apps ya estaban publicadas en Google Play (fichas abiertas, comprobadas ese día), pero al buscar «Divoox» Google sugería «iVoox» y no las mostraba: el buscador tarda días en poner en la búsqueda una app nueva. Los que iban a probar no las encontraban. La web decía «Muy pronto en App Store y Google Play», sin enlaces.
- **Arreglo:** `GOOGLE_PLAY` (packages/compartido/src/enlacesTiendas.ts, una sola lista) y `BotonGooglePlay` (apps/panel/src/sitio/Tiendas.tsx). Los enlaces están en la cabecera («Get the app», en el celular solo el logo), la portada, cada sección (clientes, restaurantes, repartidores), el pie (las tres apps) y la invitación del conductor. Se abren en pestaña nueva con `rel="noopener noreferrer"`. El App Store no se muestra hasta que Apple apruebe (solo lo terminado).
- **Prueba (comprobada en rojo el 4 nov):** apps/panel/src/sitio/enlacesTiendas.test.tsx.
- **Qué NO tocar:** ningún enlace a una tienda escrito a mano; todos salen de `GOOGLE_PLAY`.

### Accesos superiores de la web pública · 24 de diciembre de 2026

La cabecera corporativa ocultaba la descarga hasta 760 px y heredaba la regla que ocultaba Panel hasta 600 px. El logo de Google Play heredaba un solo color de texto. En la web pública se recuperan Panel en rojo y el botón de descarga negro con el símbolo de cuatro colores de Google Play. En pantallas pequeñas se mantiene el nombre accesible del botón y se muestra el ícono. El selector, el menú, el panel privado, la sesión y la exclusión de tiendas en la app iOS conservan su comportamiento. Se corrige además la apertura del menú entre 900 y 960 px.

Verificar en la cabecera de las seis páginas públicas del recorrido visual en español e inglés, a 320 y 375 px y en escritorio. Con el menú cerrado, Panel abre el panel o su acceso normal. El triángulo abre las tres descargas en el idioma actual. Revisar sus cuatro colores en cabecera, pie y descargas. No ocultar ninguno de los dos accesos en el CSS público ni cambiar la ruta de sesión. Localizar la revisión original con git log -1 -S 'Los accesos principales deben funcionar' --format=%H -- e2e/visual/candadoVisual.spec.ts.
