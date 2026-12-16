## C-VISUAL-DATOS-FIJOS · el candado visual no cambia cuando una ciudad abre en producción (9 dic 2026) — todos los países · pruebas

- **Qué se rompió:** main 99f3824 quedó sin publicar. Maracay sumó en producción sus precios de Moto, y la página /docs ganó el enlace «Moto taxi fares in Maracay». El candado visual compilaba la web con los datos de producción, así que su captura de /docs cambió en los seis tamaños.
- **Causa real:** `scripts/recorrido/preparar.mjs` compilaba el panel con red, y `estado-paises.mjs` traía de producción los países, las ciudades y los precios. Cada apertura de ciudad cambiaba las capturas de referencia sin que nadie tocara el código.
- **Qué se hizo:** el recorrido y el candado visual compilan con `DIVOOX_ESTADO_SIN_RED=1`, o sea con los datos FIJOS del repositorio (`apps/panel/src/sitio/paisesAbiertos.json` y `tarifasCiudades.json`). Las referencias se rehicieron en la nube con esos datos. La publicación de verdad sigue leyendo producción.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/panel/src/sitio/visualDatosFijos.test.ts`.
- **Qué NO tocar:** no quitar el interruptor de la compilación del recorrido. Si una captura debe mostrar una ciudad nueva, se agrega a los datos fijos del repositorio, no se lee de producción.
