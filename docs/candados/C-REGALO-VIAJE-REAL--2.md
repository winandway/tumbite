## C-REGALO-VIAJE-REAL en el cierre de Driver (19 nov 2026) — todos los países

- **Qué pasaba:** cuando el servidor dejaba el regalo de un viaje en revisión del equipo, el cierre «Viaje terminado» de Driver seguía diciendo en verde «Divoox te paga X · va a tus ganancias al terminar». En ese momento no era cierto: el regalo todavía no se acredita.
- **Causa:** el servidor ya respondía `regaloEnRevision` al terminar, pero la pantalla del cierre no lo miraba.
- **Arreglo:** `apps/repartidor/src/viajes/ViajeActivo.tsx` lee `regaloEnRevision` de la respuesta del cierre y, cuando viene en verdadero, pinta en color de aviso «Divoox está revisando este regalo» con su línea de ayuda (textos en español e inglés en `textos.ts`), en vez de la línea verde.
- **Prueba:** `apps/repartidor/src/viajes/regaloEnRevisionCierre.test.ts`, comprobada en rojo antes del cambio.
- **No tocar:** el verde es solo para un regalo que sí se acredita; lo que está en revisión nunca promete dinero.
