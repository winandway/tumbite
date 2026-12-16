## C-MAPA-SIEMPRE-CLARO · El mapa sigue el tema de la app, nunca el modo oscuro del teléfono (18 nov 2026) — todos los países

- **Qué se rompió y cómo se veía:** en un Android real con el teléfono en modo oscuro, el mapa del punto exacto salía OSCURO dentro de una app clara.
- **Causa real:** `temaMapa` (pieza única de `packages/compartido/src/temaMapa.ts`, la usan todos los mapas de las apps y de la web) en «automático» oscurecía el mapa con el modo oscuro del sistema y al ponerse el sol (C-MAPA-DIA-NOCHE del 14 nov).
- **Arreglo:** en «automático» el mapa va SIEMPRE claro («Divoox día»), como la app (las tres apps son `userInterfaceStyle: light`). Solo el interruptor propio de la app («Colores del mapa» → «Oscuro») lo oscurece. Sin reloj que revise la hora cada minuto (menos consumo). Texto de ayuda del ajuste cambiado (es/en). Vale para punto exacto, pedir viaje, seguimiento, oferta y viaje de Driver, direcciones y la web.
- **Pruebas (en rojo antes):** `packages/compartido/src/temaMapa.test.ts` (sistema oscuro y de noche → «dia») y `apps/panel/src/sitio/temaMapaVivo.test.tsx` (sigue claro al ponerse el sol, «Oscuro» lo cambia al momento, sin relojes).
- **Robots:** toda vuelta de capturas con mapa se toma también con el emulador en modo oscuro y pasa `scripts/robot/mapa-con-mosaicos.mjs` (C-ROBOT-MAPA-CON-MOSAICOS).
- **Qué NO tocar:** no volver a leer `useColorScheme` ni `prefers-color-scheme` para el tema del mapa mientras la app no tenga tema oscuro propio.
