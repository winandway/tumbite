## C-ESTADO-MAC · semáforo de memoria e intercambio de la Mac al empezar cada sesión (16 dic 2026, sesión DevEx por orden de Gerencia: contrapropuesta CI/CD, fase 1 punto b) — todos los países · Mac del equipo

- **Qué se rompió:** con decenas de sesiones abiertas la Mac entraba en intercambio y las compuertas tardaban o se caían; nadie lo veía hasta que algo se colgaba.
- **Qué se hizo:** `scripts/devex/estado-mac.mjs` mide la presión de memoria, el porcentaje libre, el intercambio, las sesiones de Claude y los procesos MCP, y da un semáforo (rojo: presión crítica o menos del 10 % libre; amarillo: presión en aviso, menos del 25 % libre, intercambio sobre el 85 % o más sesiones que el tope, 6 por defecto, `DIVOOX_TOPE_SESIONES`). Solo informa: nunca cierra ni mata procesos. Lo dice cada sesión al empezar (C-ARRANQUE-SESION) y queda como evento «mac».
- **Cómo comprobar (vista en ROJO):** `npx vitest run --coverage=false scripts/devex/herramientas.test.mjs`. En rojo: el conteo daba cero sesiones porque el binario vive en una ruta con espacios.
- **Qué NO tocar:** nunca `pkill` ni cerrar procesos de otra sesión desde este guion; archivar sesiones es decisión de Gerencia.
