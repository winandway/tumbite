## C-TE-PUEDE-GUSTAR (29 oct 2026) — todos los países

- **Qué faltaba:** el inicio no recomendaba restaurantes nuevos según lo que la persona ya pidió (DoorDash «You might like»).
- **Arreglo:** `recomendarRestaurantes` (`packages/compartido/src/recomendados.ts`): mismo tipo de comida que sus pedidos entregados, abiertos, sin los ya probados, el más cercano primero; sin historial no muestra nada. En `apps/cliente/src/Inicio.tsx` la fila «Te puede gustar» usa la misma tarjeta de `Restaurantes` con `titulo` y `testID="te-puede-gustar"` (la lista normal sigue siendo `lista-restaurantes`, la que usa el recorrido). Docs: guía «you-might-like».
- **Prueba:** `compartido/recomendados.test.ts`.
