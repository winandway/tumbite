## C-MAPA-VERDAD — el mapa de la portada no dice «Live» donde no hay restaurantes (4 nov 2026) — todos los países

- **Qué se rompió:** la portada de divoox.com decía «Miami · Live» en el mapa de Florida, aunque en Miami no hay ni un restaurante. El auditor de tiendas lo marcó para Apple (regla 2.3: lo que se muestra tiene que ser verdad).
- **Causa real:** el mapa pintaba como «Live» toda zona que devuelve `/datos/zonas`, y la zona de Miami existe en el servidor para la cobertura de la app.
- **Arreglo:** `apps/panel/src/sitio/MapaCobertura.tsx` pregunta el estado público de cada ciudad (`useCiudadesEnVivo`, el interruptor del superadmin en `/datos/web/ciudades`). Solo dice «Live» la ciudad encendida; las demás dicen «Coming soon». Las zonas fuera de Florida (Novi, pruebas) no se dibujan en ese mapa.
- **Prueba:** `apps/panel/src/sitio/MapaCobertura.test.tsx` (comprobada en rojo).
- **No tocar:** el día del lanzamiento, Miami se enciende desde el superadmin (Ciudades de la web), no cambiando este código.
