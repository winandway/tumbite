## C-DIRECCION-SOBRE-EL-TECLADO · Se puede deslizar hasta la última dirección sugerida (27 dic 2026) — todos los países · Android · Divoox, Driver y Merchant

- **Qué se rompió:** al escribir una dirección en un teléfono pequeño (360 × 640) se veían dos de cinco sugerencias, y al arrastrar con el teclado abierto la lista no se movía. Con letra grande se veía una. Visto en el emulador, en «¿A dónde te lo llevamos?».
- **Causa:** `automaticallyAdjustKeyboardInsets` solo actúa en iPhone. En Android la ventana sube hasta la casilla (C-TECLADO-NO-TAPA), pero la lista no tenía sitio de más por donde deslizar.
- **Arreglo:** `CampoDireccion` (`packages/movil/src/CampoDireccion.tsx`), la pieza única de todas las pantallas, deja al final de la pieza, debajo de las sugerencias y de «Fijar en el mapa», un hueco del alto del teclado (`huecoDelTeclado.ts`), solo en Android, con el teclado abierto y sugerencias a la vista. «Buscar destino» de Moto y Carro no la usa: ahí arrastrar cierra el teclado.
- **Paradas:** el botón de quitar iba alineado abajo y se hundía con la lista; ahora queda junto a la casilla.
- **Cómo comprobar:** `npx vitest run packages/movil/src/huecoDelTeclado.test.ts`; y en un Android de 360 × 640, escribir una dirección y deslizar hasta la quinta sin cerrar el teclado.
- **Qué NO tocar:** no quitar el hueco ni ponerlo encima de la lista.
