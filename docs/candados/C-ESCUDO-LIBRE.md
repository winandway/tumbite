## C-ESCUDO-LIBRE · En el viaje, los − y + del mapa nunca tapan el escudo de «Seguridad» (27 dic 2026) — todos los países · app Driver · necesita app nueva de Driver

- **Qué pasaba:** en el viaje, en 320 × 568 con la letra al máximo, los − y + del mapa tapaban el 77 % del escudo, que es la entrada al número de emergencias (medido en el emulador). En 360 × 640 quedaba libre.
- **Causa real:** los − y + cuelgan del letrero y el escudo sube desde la hoja, en la misma columna. Con la letra grande la hoja crece y se encuentran; los − y + van encima.
- **Qué se hizo:** `cabeElZoom` (`apps/repartidor/src/viajes/escudoLibre.ts`) compara las medidas reales de la pantalla, el letrero y la hoja. Si no caben los dos, los − y + no salen; el mapa se acerca con dos dedos y sigue al conductor igual. Donde caben, no se mueve ni un punto.
- **Las otras pantallas, leídas en el código:** en el inicio en espera los − y + van debajo de la fila del escudo, nunca encima. Entre «Llegué» e «Iniciar» no hay − y +. Con la hoja del viaje abierta no salen ni ellos ni el escudo.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/repartidor/src/viajes/escudoLibre.test.ts`. En el emulador: viaje en 320 × 568 con la letra al máximo (escudo entero) y en 360 × 640 (los − y + siguen).
- **Qué NO tocar:** si algo no cabe junto al escudo, cede lo otro. Si cambia el lugar o el tamaño del escudo, de los − y + o del hueco del logo, se cambian también las medidas de `escudoLibre.ts`; la prueba lo exige.
