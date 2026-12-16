## C-MAPA-DEMANDA (29 oct 2026) — todos los países

- **Qué faltaba:** el repartidor no sabía hacia dónde moverse para tener más ofertas (DoorDash tiene «Dash Now» y Uber Driver sus zonas).
- **Arreglo:** `GET /datos/repartidor/demanda?lat&lng` (`apps/servidor/src/rutas/demanda.ts`): pedidos de la última hora de la ciudad del repartidor, agrupados por geohash de 6 letras desde el LOCAL (nunca la casa del cliente); celdas con un solo pedido no salen; cinco o más es «alta». Solo devuelve centro, cantidad y nivel: nada de nombres, direcciones, pedidos ni dinero. App Driver: círculos rojos translúcidos en el mapa del inicio (`zonasDemanda` en `piezas/Mapa.tsx` y `Mapa.web.tsx`), se lee cada minuto. Docs: guía «busy-areas».
- **Prueba:** `apps/servidor/src/mapaDemanda.test.ts`.
