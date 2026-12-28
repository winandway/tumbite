## C-CAMIONES-BARRIOS · la persona encuentra su barrio, y si no está lo escribe y pone el pin (28 dic 2026, Richard en su mudanza) — Venezuela, visible desde cualquier país · app del cliente y servidor

- **Qué se rompió:** Richard buscó el barrio Rosa Virginia, de El Vigía, no salió, y la entrega quedó en el casco urbano.
- **Causa real:** la casilla solo preguntaba al mapa de Google, que no conoce muchos barrios de Venezuela, y en Camiones no había forma de poner el pin a mano.
- **Qué se hizo:** `GET /datos/camiones/barrios` busca en archivos del sitio (`/territorio/VE/barrios`, OpenStreetMap, licencia ODbL) los barrios a 25 km o menos del centro de la ciudad. La casilla enseña primero los barrios, luego el mapa, y al final «Usar «lo escrito» y marcarlo en el mapa». Las dos puntas tienen «Fijar en el mapa» (`PuntoExacto`, el de siempre), y se queda el nombre que la persona escribió.
- **Ningún punto inventado:** los nombres que ningún mapa abierto ubica van en `barriosSinPunto.ts` sin punto, y al elegirlos se abre el mapa.
- **El camionero ve ese barrio como sector** si el pin no lo contradice por más de 3 km. Un conjunto o un edificio no se le enseña: es casi la dirección.
- **No toca** tarifas, el buscador de los viajes ni los lugares propios. Buscar no escribe en la base.
- **Límites:** solo El Vigía tiene lista de nombres sin punto; en otra ciudad, un barrio que OpenStreetMap no trae se escribe a mano. Un barrio nombrado igual en dos lados de la ciudad sale una vez, el más céntrico.
- **Poner al día los barrios:** `node scripts/territorio/generar-barrios.mjs <archivo>` (la consulta está en el guion).
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camiones/barrios.test.ts apps/cliente/src/camiones/barrios.test.ts`. ROJO visto quitando Rosa Virginia de la lista, y poniendo la ruta después de `/camiones/:id`: esa se quedaba con la palabra «barrios», contestaba 404 y la app no enseñaba ninguno (lo cazó el revisor antes de publicar).
- **Qué NO tocar:** la ruta de barrios va antes de `/camiones/:id`; un fallo del momento no se guarda en la memoria; no poner un punto a ojo; no volver obligatorio el pin.
