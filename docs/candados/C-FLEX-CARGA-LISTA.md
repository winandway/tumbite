## C-FLEX-CARGA-LISTA, C-FLEX-MAPA-ENCUADRE y C-FLEX-DISTANCIA-PAIS (31 oct 2026) — todos los países (millas en EE. UU.)

- **Cómo se vio:** repasando «Mi ruta» en el simulador de iPhone con una ruta de prueba en Michigan (`scripts/staging/armar-ruta-flex-novi.mjs`). Con los tres paquetes cargados seguía «Escanear siguiente» y «Salir a la ruta» quedaba abajo, debajo de «escanea todos los paquetes»; el mapa de la ruta no mostraba las paradas; la distancia a la parada salía en kilómetros.
- **Arreglo:** con la carga completa (todo escaneado o marcado como faltante) el botón principal es «Salir a la ruta», también en la pantalla de «Paquete cargado» (como Amazon Flex). `MapaRuta` encuadra en `onMapReady` (el mismo fallo de C-MAPA-ENCUADRE). El detalle de la ruta trae `pais` de la empresa y la app usa `textoDistancia` (C-DISTANCIA-POR-PAIS).
- **Prueba:** `packages/compartido/src/flexMiRutaRepaso.test.ts` (comprobada en rojo).
