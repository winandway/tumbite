## C-LETRERO-EN-MILLAS · El letrero y la hoja del viaje de Driver hablan en millas en Estados Unidos (20 dic 2026) — Estados Unidos y Puerto Rico · app Driver (Android, iPhone y web) · necesita compilación

- **Qué pasaba:** en la pantalla nueva del viaje (mapa a pantalla completa), el letrero de arriba y la hoja de abajo decían «1.8 km» a un conductor de Detroit, mientras la oferta ya le hablaba en millas (C-DISTANCIA-POR-PAIS). Se vio el 20 dic 2026 al tomar las capturas en inglés para la ficha de Google Play.
- **Causa real:** `textoDistanciaNav` (la distancia que se lee manejando) nació solo con metros y kilómetros; no miraba el país de la zona ni la unidad que elige el conductor.
- **Qué se hizo:**
  - `apps/repartidor/src/viajes/navegacionLogica.ts`: `textoDistanciaNav(metros, idioma, millas)`. Con millas: «400 ft» de 50 en 50 y, desde una décima de milla, «1.1 mi».
  - `apps/repartidor/src/viajes/ViajeActivo.tsx`: `enMillas = usaMillas(pais, idioma)` (respeta C-UNIDAD-ELEGIDA) y los cuatro usos del letrero y de la hoja la reciben.
  - `apps/repartidor/src/Inicio.tsx`: le pasa a la pantalla del viaje el país de la zona del conductor (`paisDelCodigoZona(estado?.zonaId)`).
- **Cómo se comprueba:** `npx vitest run apps/repartidor/src/viajes/navegacionLogica.test.ts` (visto en ROJO antes del arreglo: dos pruebas). En el emulador, con la cuenta de pruebas de Detroit, el letrero dice millas.
- **Qué NO tocar:** Venezuela y el resto siguen en metros y kilómetros. La unidad la decide el país de la zona, nunca el idioma.
- **Pendiente de tienda:** la versión 0.1.139 que Google tiene en revisión salió antes de este arreglo; va en la compilación siguiente de Driver.
