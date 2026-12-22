## C-MAPA-GOOGLE-AL-MANEJAR · Manejando, Driver muestra el mapa de Google con edificios en relieve y locales (21 dic 2026, orden de Richard) — todos los países · app Driver (Android y iPhone) · necesita app nueva de Driver

- **Qué pasaba:** Richard, con su Android en la mano en Novi y la versión de la tienda: «yo sigo sin ver el mapa en 3D… usted tiene seleccionado un mapa plano». Tenía razón en lo que se veía. La cámara sí iba inclinada (los nombres de las calles se achican hacia arriba), pero el mapa era una lámina lisa: sin edificios y sin locales.
- **Causa real:** no es un ajuste de Google Cloud ni hace falta un identificador de mapa. Es nuestro propio estilo: `usePropsMapaDivoox` aplicaba a TODOS los mapas el estilo limpio de Divoox, que apaga los puntos de interés, y en el teléfono además `landscape.man_made` (C-MAPA-SIEMPRE-CLARO). Sin esa capa, Google no levanta los edificios aunque se pida `showsBuildings`. Quedó anotado como límite conocido el 20 dic en C-ESPERA-EN-MAPA; aquí se cierra.
- **De dónde sale:** la captura de la competencia que mandó Richard el 20 y el 21 dic 2026 ([OBS]: el mapa de Google sin estilo encima, inclinado, con edificios en relieve y los locales con su nombre). Reproducido en el emulador en la misma esquina de Novi con el código anterior: la misma lámina lisa de su foto.
- **Qué se hizo:**
  - `packages/compartido/src/estiloMapaDivoox.ts`: `estiloMapaManejoDe(tema)`. De día no devuelve ninguna regla (el mapa de Google como viene). De noche devuelve la noche de Divoox sin las reglas que apagan los locales y sus íconos, con sus nombres en un gris que se lee.
  - `packages/movil/src/mapaDivoox.tsx`: `usePropsMapaDivoox(punto, { manejo: true })` devuelve ese estilo con `showsPointsOfInterests` y `showsBuildings` encendidos. Sin `manejo`, todo sigue igual que antes.
  - `apps/repartidor/src/piezas/Mapa.tsx` (espera en mapa) lo pide solo mientras maneja (`{ manejo: enManejo }`); `apps/repartidor/src/piezas/MapaViaje.tsx` (el viaje), siempre.
  - `ZOOM_MANEJANDO` pasa de 16,6 a 17 y vive en `navegacionLogica.ts`: Google levanta los edificios de 17 en adelante.
- **Prueba (en rojo antes):** `packages/compartido/src/estiloMapaManejo.test.ts` (tres casos) y el bloque C-MAPA-GOOGLE-AL-MANEJAR de `apps/repartidor/src/rediseno/esperaEnMapa.test.ts` (tres casos). Las cinco que tocaban el cambio fallaban antes de escribirlo.
- **Visto en el emulador (21 dic 2026, Driver PRUEBAS 0.1.148, sitio de pruebas, esquina de Montmorency Dr en Novi):** esperando carreras y en un viaje aceptado, el mapa sale inclinado, con las casas levantadas y los locales con su nombre; la oferta conserva su mapa pequeño de siempre. Con «Colores del mapa» en Oscuro sale la noche de Divoox con locales (los edificios, en un tono apenas distinto del suelo). Cero cierres de la app.
- **Qué NO tocar:**
  - No volver a pasar el estilo limpio a los mapas de manejo de Driver, ni apagarles edificios o locales.
  - No encender edificios ni locales en los demás mapas (ofertas, vistas previas, app del cliente, web): C-MAPA-SIEMPRE-CLARO sigue vigente para ellos.
  - No bajar `ZOOM_ESPERANDO` ni `ZOOM_MANEJANDO` de 17: por debajo, Google no dibuja los edificios.
- **Costo:** ninguno nuevo. Es el mismo mapa del teléfono, sin identificador de mapa ni estilos en la nube.
