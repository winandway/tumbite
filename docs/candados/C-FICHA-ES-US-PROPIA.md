## C-FICHA-ES-US-PROPIA, C-RESUMEN-ANUAL-POR-PAIS y C-OFERTA-RUTA-A-LA-VISTA (16 dic 2026, auditor de tiendas)

- **Qué se rompió:**
  - **Ficha es-US:** el subidor de imágenes de Google Play mandaba la carpeta «Español» también a la ficha en español de Estados Unidos (es-US). Con eso, un conductor o un cliente de Estados Unidos veía bolívares, efectivo y saldo prepago.
  - **«Tu año» en Driver:** le decía «registro de millas» a un conductor de Venezuela, y lo ganado de cada mes iba en gris.
  - **Oferta de viaje con cobro en efectivo:** el botón «Aceptar» tapaba la dirección de recogida.
- **Qué se hizo:**
  - **Ficha es-US:** `scripts/tiendas/idiomasPlay.mjs` le da su propia carpeta de capturas, «Español EE. UU.», y comparte el gráfico destacado con el español. Si esa carpeta falta, no se sube nada; nunca se usan las capturas de Latinoamérica.
  - **«Tu año»:** `ResumenAnual` recibe `millas` según el país del conductor (`usaMillas(paisDelCodigoZona(zona))`). Fuera de Estados Unidos muestra kilómetros y no da el consejo de impuestos. Lo ganado va en `C.exito`.
  - **Oferta de viaje:** la ruta (de dónde a dónde) va arriba del mapa en `OfertaViaje.tsx`.
- **Cómo comprobar:** `scripts/tiendas/paqueteCompleto.test.mjs`, `apps/repartidor/src/grandes/resumenAnualPorPais.test.ts` y `apps/repartidor/src/viajes/viajeLargo.test.ts`. Las tres se vieron en rojo con el fallo puesto de vuelta.
- **Segundo lugar con el mismo fallo (mismo día):** `publicar-google-play.mjs`, con `CAPTURAS=`, mandaba a «Español» todo idioma que empezaba con «es». Ahora usa `IDIOMAS_PLAY`. Además, `FICHA_TEXTOS=1` pone los textos de la ficha en la MISMA edición que la versión.
- **Qué NO tocar:**
  - No volver a mapear es-US a «Español».
  - No poner la ruta debajo del mapa.
