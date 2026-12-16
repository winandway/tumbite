## C-ENLACES-TIENDAS (4 nov 2026, Richard con capturas de Google Play en Android). Todos los países.

- **Qué pasaba:** las tres apps ya estaban publicadas en Google Play (fichas abiertas, comprobadas ese día), pero al buscar «Divoox» Google sugería «iVoox» y no las mostraba: el buscador tarda días en poner en la búsqueda una app nueva. Los que iban a probar no las encontraban. La web decía «Muy pronto en App Store y Google Play», sin enlaces.
- **Arreglo:** `GOOGLE_PLAY` (packages/compartido/src/enlacesTiendas.ts, una sola lista) y `BotonGooglePlay` (apps/panel/src/sitio/Tiendas.tsx). Los enlaces están en la cabecera («Get the app», en el celular solo el logo), la portada, cada sección (clientes, restaurantes, repartidores), el pie (las tres apps) y la invitación del conductor. Se abren en pestaña nueva con `rel="noopener noreferrer"`. El App Store no se muestra hasta que Apple apruebe (solo lo terminado).
- **Prueba (comprobada en rojo el 4 nov):** apps/panel/src/sitio/enlacesTiendas.test.tsx.
- **Qué NO tocar:** ningún enlace a una tienda escrito a mano; todos salen de `GOOGLE_PLAY`.
