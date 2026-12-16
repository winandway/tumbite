## C-VIAJES-SIN-TEXTO-VIEJO · Viajes · Emergencias ya no dice que Moto vive solo en pruebas (25 nov 2026) — todos los países · panel

- **Qué se veía:** el panel de operaciones, en Viajes · Emergencias, decía «Moto existe solo en el sitio de pruebas hasta que Richard lo encienda… Las tarifas son de prueba», cuando Moto y Carro ya trabajan en producción.
- **Qué se hizo:** `apps/panel/src/panel/SuperViajes.tsx` dice qué llega a esa pantalla (emergencias de Moto, Carro y Envíos, y las tarifas de cada ciudad), en español e inglés.
- **Cómo se comprueba:** `apps/panel/src/panel/superViajesTextos.test.ts`, vista en ROJO con el texto viejo.
