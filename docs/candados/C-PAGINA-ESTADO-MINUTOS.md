## C-PAGINA-ESTADO-MINUTOS · la página de estado no corre en los minutos de la base saturada (16 dic 2026) — todos los países · servidor

- **Qué pasó:** la tarea del reloj `estado_publico` (C-PAGINA-ESTADO) corría cada minuto. Gerencia reservó los minutos 20, 30 y 40 de cada hora para las tareas pesadas de la parte dos de C-BASE-SATURADA.
- **Qué se hizo:** `estadoPublicoToca()` en `apps/servidor/src/estadoPublico.ts` (lista `MINUTOS_SIN_ESTADO_PUBLICO`); en esos minutos la tarea devuelve `{ saltada: 'minuto_reservado' }` sin tocar la base. Sigue con `fondo: true` y lee solo cinco minutos de `errores_servidor` (diez solo para calmar un incidente automático abierto).
- **Cómo comprobar:** `apps/servidor/src/estadoPublico.test.ts`, bloque C-PAGINA-ESTADO-MINUTOS (visto en ROJO quitando el salto: falla «no toca la base en un minuto reservado»).
- **Qué NO tocar:** los minutos reservados mientras existan las tareas de la parte dos de la base saturada; si esas se mueven, se mueve esta lista con ellas.
