## C-RESENAS-SUGERIDAS (29 oct 2026) — todos los países

- **Qué faltaba:** cada respuesta a una reseña se escribía desde cero (Uber Eats Manager ofrece respuestas rápidas).
- **Arreglo:** `respuestasSugeridas(estrellas, cliente, idioma)` (`packages/compartido/src/respuestasResena.ts`): dos textos para buenas (4 y 5) y dos para malas, con el primer nombre y SIN prometer dinero, descuentos ni regalos. En `apps/panel/src/panel/Resenas.tsx` aparecen como botones que llenan la respuesta, editable antes de publicar. Docs: guía de reseñas.
- **Pruebas:** `compartido/respuestasResena.test.ts`, `panel/Resenas.test.tsx`.
