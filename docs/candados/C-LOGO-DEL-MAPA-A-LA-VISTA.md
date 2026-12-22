## C-LOGO-DEL-MAPA-A-LA-VISTA · En el viaje, el botón de seguridad no tapa el logo del mapa (21 dic 2026) — todos los países · app Driver · necesita app nueva de Driver

- **Qué pasaba:** en la pantalla del viaje (mapa a pantalla completa), el botón redondo de seguridad iba abajo a la izquierda, al ras de la hoja, justo encima del logo de Google que el mapa pinta en esa esquina. Visto en el emulador el 20 y el 21 dic 2026. Las condiciones del mapa de Google piden que su logo se vea; el auditor de tiendas lo puso como condición de la 0.1.149.
- **Qué se hizo:** `HUECO_LOGO_MAPA` (34) en `apps/repartidor/src/viajes/PantallaViajeMapa.tsx`; en `ViajeActivo.tsx` el botón de seguridad va subido ese hueco. «Centrar» y «Navegar», a la derecha, no cambian.
- **Prueba (en rojo antes):** `apps/repartidor/src/viajes/viajeMapaCompleto.test.ts`, bloque C-LOGO-DEL-MAPA-A-LA-VISTA (dos casos).
- **Qué NO tocar:** no volver a poner nada al ras de la hoja en la esquina de abajo a la izquierda del mapa del viaje.
- **Visto en el emulador (21 dic 2026, Driver PRUEBAS 0.1.150, sitio de pruebas):** en viajes de prueba en Novi, El Vigía y Detroit, en español y en inglés, el logo de Google queda libre abajo a la izquierda y el escudo va encima. En la tienda: Driver 0.1.151.
