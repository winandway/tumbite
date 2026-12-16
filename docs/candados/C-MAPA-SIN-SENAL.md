## C-MAPA-SIN-SENAL y C-NAVEGAR-CON-SU-APP · el conductor no se pierde sin señal y «Cómo llegar» abre su app de mapas (6 dic 2026, Gerencia) — todos los países · Driver

- **Qué pasaba:** un conductor que se quedaba sin datos en medio de un viaje perdía el mapa, y «Cómo llegar» preguntaba la app cada vez, sin recordar la que usa.
- **Causa real:** nadie le enseñaba a guardar el mapa de su zona en Google Maps, y no había preferencia de navegación guardada.
- **Qué se hizo:**
  - `packages/compartido/src/mapas.ts`: `PreferenciaMapa` (google, waze, apple solo en iPhone, preguntar), `LLAVE_APP_MAPAS`, `appPreferida`, `preferenciasDe`, `textosNavegacion`. `apps/repartidor/src/comoLlegar.ts` abre directo la app guardada; si es «preguntar», la que elige queda guardada. «Navegar con» en la cuenta (`AjusteNavegacion.tsx`, como Ajustes → Navegación de Uber Driver).
  - `apps/repartidor/src/mapaSinSenal/`: la tarjeta «Descarga el mapa de tu zona para no perderte sin señal» sale al conectarse, una sola vez (`divoox:mapa-sin-senal-visto`), se cierra con la X, con los seis pasos de Google Maps y «Abrir Google Maps» (enlace universal: abre la app si está). Los mismos pasos en Ayuda → «Mapa sin señal». Sin nombres de ciudades.
  - Guía pública `drivers/drive-offline-map` (`apps/panel/src/sitio/docs/mapaSinSenal.ts`), en español e inglés, con capturas del candado visual (`scripts/docs/capturas-mapa-sin-senal.mjs`). Se enciende con `MAPA_SIN_SENAL_PUBLICADA` cuando están las capturas, junto con la línea de Camila.
- **Cómo comprobar:** `npx vitest run apps/repartidor/src/mapaSinSenal packages/compartido/src/mapas.test.ts`; candado visual `driver-mapa-sin-senal` y `driver-ayuda-mapa-sin-senal` (al cerrar la tarjeta y recargar, no vuelve).
- **Pruebas en rojo comprobadas:** la tarjeta sin montar en el inicio y en Ayuda hace fallar `logica.test.ts`; `appPreferida` que siempre devuelve nada hace fallar `mapas.test.ts`.
- **Qué NO tocar:** la tarjeta no lleva ciudades ni zonas; no se quita la X ni la llave de «ya visto»; «Cómo llegar» usa los enlaces universales (https), no esquemas propios que exigen permisos en iPhone.
