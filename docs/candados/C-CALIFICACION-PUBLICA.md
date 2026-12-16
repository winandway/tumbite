## C-CALIFICACION-PUBLICA (30 oct 2026) — todos los países

- **Qué faltaba:** el cliente no veía la calificación de ningún restaurante real (solo estrellas inventadas en las tarjetas de ejemplo, que ni se pintaban).
- **Cómo funciona:** `conCalificaciones` en `apps/servidor/src/rutas/catalogo.ts` suma promedio y cuenta de `calificaciones` (pedidos verificados) a la lista, la ficha y el buscador; `GET /datos/restaurantes/:id/resenas` da las 20 reseñas más nuevas con comentario y la respuesta del restaurante, solo con el nombre de pila. La regla de 10 opiniones vive en `packages/compartido/src/calificacionPublica.ts`. En la app: `apps/cliente/src/comida/Calificacion.tsx`.
- **Candados:** las tres pruebas de la ficha `docs/investigaciones-rea/2026-10-30-calificacion-publica.md`. Captura: `docs/capturas/calificacion-ficha-es.png`.
- **No tocar:** nunca mostrar el apellido ni el número de pedido en lo público; nunca bajar el mínimo de 10 sin decisión escrita.
