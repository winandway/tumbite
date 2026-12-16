## C-CAMILA-FALLOS · las dos columnas nuevas de `camila_gasto` van en la lista de migraciones (18 nov 2026) — todos los países

- **Qué pasó:** al subir los reportes de fallo, el semáforo frenó la publicación: en el sitio de pruebas la salud daba 503 con `esquema: error`. Producción no llegó a cambiar.
- **Causa real:** `camila_gasto` ya existía y la rama le agregó `capturas` y `resumen_fallos` solo en `schema.sql`, que no agrega columnas a tablas existentes. Las pruebas locales nacen con la base nueva y no lo vieron.
- **Arreglo:** las dos columnas están en `COLUMNAS` de `apps/servidor/src/esquema.ts`.
- **Candado:** `apps/servidor/src/esquemaCompleto.test.ts`, prueba C-CAMILA-FALLOS (vista en rojo el 18 nov quitando las dos líneas).
- **Regla de siempre:** columna nueva en tabla que ya existe = una línea en `COLUMNAS`, en el mismo commit.
