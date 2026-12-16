## C-REZAGADOS-IA-VACIA · una foto sin lectura de la IA ya no rompe los recordatorios de todos (12 dic 2026) — todos los países · servidor

- **Qué se rompió:** la tarea «rezagados» (Camila recuerda el paso a quien se quedó a medio registro) fallaba cada media hora en producción con «D1_ERROR: malformed JSON» desde el 11 dic 22:31 UTC: nadie recibía su recordatorio.
- **Causa real:** una foto sin lectura de la IA guarda `verificacion_fotos.ia_json = ''` a propósito (cinco filas en producción), y `json_extract('')` lanza error en SQLite. Una sola foto así tumbaba la consulta de TODOS los candidatos.
- **Qué se hizo:** en `rezagados.ts` las cinco lecturas de `ia_json` van por `json_extract(CASE WHEN json_valid(x.ia_json) THEN x.ia_json END, …)`. Es la única consulta SQL que lee `ia_json`.
- **Cómo comprobar:** `apps/servidor/src/rezagados.test.ts`, prueba C-REZAGADOS-IA-VACIA (en rojo sin el arreglo con «malformed JSON»). En vivo: `reloj_tareas` deja de tener filas de «rezagados» con error.
- **No tocar:** no leer `ia_json` con `json_extract` sin `json_valid`; no cambiar el '' de las fotos sin IA sin revisar sus lectores.
