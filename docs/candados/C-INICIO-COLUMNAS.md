## C-INICIO-COLUMNAS (BRF-4b, 2 nov 2026). Todos los países.

- **Qué se rompía y cómo se veía:** en el celular (y en la app web del restaurante a ancho de celular), con un pedido en cocina, el título «En cocina y por salir» se dibujaba encima de las tarjetas del inicio («Cocina ocupada» y los contadores).
- **Causa real:** las dos columnas del inicio (`columnaNuevos` y `columnaCocina`) llevaban `flex: 1` siempre. En la tableta van lado a lado y está bien; en el celular van una debajo de otra dentro del scroll, y en la web `flex: 1` les aplasta la altura y se enciman.
- **Arreglo:** `const columna = ancha ? { flex: 1 } : null;` (ancha = 768 px o más) y las dos columnas usan `style={columna}`.
- **Commit:** 531f4c61a.
- **Pruebas (comprobadas en rojo el 2 nov):** `apps/servidor/src/restauranteInicioBrf4.test.ts`, «BRF-4b…» (agregada el 2 nov; con `flex: 1` fijo falla), y en el recorrido del sitio de pruebas (`e2e/recorrido/recorrido.spec.ts`) el título de la cocina tiene que quedar DEBAJO de «Cocina ocupada»; captura `restapp-inicio-cocina-es/en`.
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/restauranteInicioBrf4.test.ts` y `npm run recorrido`.
- **Qué NO tocar:** no volver a poner `flex: 1` fijo en columnas que en el celular van apiladas dentro de un ScrollView.
