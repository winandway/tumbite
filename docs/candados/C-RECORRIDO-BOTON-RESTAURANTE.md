## C-RECORRIDO-BOTON-RESTAURANTE (29 oct 2026) — pruebas

- **Qué se rompió:** al llegar la fila «Pedir otra vez» al inicio, el nombre del restaurante aparece dos veces y el recorrido (`getByText(restaurante, { exact: true })`) fallaba por ambigüedad: la verificación de GitHub se puso en rojo y no se publicó.
- **Arreglo:** el recorrido toca la tarjeta DENTRO de la lista de restaurantes (`getByTestId('lista-restaurantes')`, en `apps/cliente/src/inicio/Restaurantes.tsx`). Con `.last()` fallaba a veces en GitHub: si la lista todavía no había cargado, la última tarjeta era la de «Tus regalos» y la prueba se quedaba esperando hasta los 10 minutos y las comprobaciones de que se ve usan `.first()`. La fila no cambia.
