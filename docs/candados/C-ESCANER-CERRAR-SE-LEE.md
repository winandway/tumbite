## C-ESCANER-CERRAR-SE-LEE · el botón de salir del escáner se lee sobre fondo negro (24 dic 2026, visto al hacer las capturas de Driver) — todos los países · Driver, Comida y Flex

- **Qué se rompió:** al escanear un código, «Cerrar» salía con letra casi negra sobre negro.
- **Causa real:** el botón secundario usa letra oscura; sobre fondo oscuro necesita la variante `oscuro` de `Boton`.
- **Qué se hizo:** `oscuro` en los tres escáneres: el de Comida (`Inicio.tsx`) y los dos de Flex (`MiRuta.tsx`).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/repartidor/src/avisoLlegada.test.ts`; recorre cada cámara que lee códigos en esos dos archivos.
- **Qué NO tocar:** un botón secundario sobre fondo negro lleva siempre `oscuro`.
