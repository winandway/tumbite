## C-PRIVACIDAD-REGALO-LINEAS (19 nov 2026) — todos los países

- **Qué pasaba:** el auditor de tiendas dio NO APTO a la candidata de Android (cliente 54 y Driver 58) porque la política de privacidad pública no contaba dos usos nuevos de datos personales.
- **Cuáles:** (1) en un viaje con regalo de Divoox, la app del cliente envía la ubicación del pasajero una vez por minuto para comprobar que viaja con su conductor (antifraude); el servidor no guarda el punto, solo si estaba cerca o lejos. (2) Las líneas de taxi y mototaxi: el líder ve nombre y teléfono de quien pide entrar, y la emergencia de un conductor de la línea avisa al líder y al segundo contacto con nombre, teléfono y lugar.
- **Arreglo:** `apps/panel/src/sitio/legales.ts`, sección «4. Ubicación» de Privacidad, en español e inglés, con fecha propia (`FECHA_PRIVACIDAD`, 19 nov 2026).
- **Prueba:** `apps/panel/src/sitio/legales.test.tsx`, bloque C-PRIVACIDAD-REGALO-LINEAS, comprobado en rojo sin los párrafos.
- **No tocar:** si cambia lo que hace el código con la ubicación del pasajero o con los datos de una línea, cambia este texto en el mismo trabajo. Falta fuera del código: en la consola de Play, en Seguridad de los datos, sumar a la ubicación la finalidad de prevención de fraude (lo hace Richard).
