## C-RELOJ-FILAS-PRIMERO · el resultado de cada vuelta del reloj conserva las filas leídas (16 dic 2026, Gerencia, emergencia por base saturada) — todos los países · reloj

- **Qué se rompió:** desde las 16:00 UTC del 16 dic, `tareas_programadas.resultado` de cada vuelta del reloj perdió el dato `filas` (leídas y escritas). La lista de tareas pasó de 2.000 caracteres, el límite con que se guarda la fila, y el dato iba después de la lista. Sin él no se podía medir cuánto lee cada vuelta, que es la medición de la emergencia por base saturada.
- **Causa real:** el orden de las claves del resumen de la vuelta: `filas` iba al final, detrás de `tareas`, que crece con cada tarea nueva.
- **Qué se hizo:** `filas` va justo después de `pesadas`, antes de la lista de tareas (`apps/servidor/src/rutas/operacion.ts`, el resumen de `correrReloj`).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/reloj.test.ts`, «C-RELOJ-FILAS-PRIMERO»: una vuelta con 120 tareas guarda un resultado de 2.000 caracteres que todavía trae `"filas":{"leidas":…,"escritas":…}`. En producción: `SELECT instr(resultado,'filas') FROM tareas_programadas WHERE tarea='reloj' ORDER BY empezada_en DESC LIMIT 5` da un número mayor que cero.
- **Qué NO tocar:** lo que necesite medirse va antes de `tareas`; no se sube el límite de 2.000 (cuesta espacio en cada fila).
