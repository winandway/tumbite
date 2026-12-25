## C-TANDA-LLEGA-AL-ESTADO · la tanda de «confirma tu celular» lanzada en la central corre también en cada estado (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). El equipo lanza la tanda en la central y cada base corre la suya con el reloj. La base de un estado no veía ninguna tanda: sus cuentas nunca habrían recibido el mensaje, y parar la tanda no la habría parado allí. El interruptor de la herramienta tampoco viajaba al estado.
- **Causa real:** la tanda y sus ajustes viven solo en la base donde se lanzó.
- **Qué se hizo:** en cada vuelta del reloj, la base de un estado mira la última tanda de la central (`seguirTandaDeLaCentral`): si corre, la crea aquí con el mismo id y su propio cursor; si el equipo la paró o se frenó, la para aquí. Los ajustes (`verificar_celular_masivo`) entran en la configuración que la réplica lleva a los estados. El tope del día ya contaba todos los estados (C-TOPES-DE-ENVIO-GLOBALES).
- **Cómo comprobar (vista en ROJO sin el seguimiento):** `apps/servidor/src/tandaLlegaAlEstado.test.ts`.
- **Qué NO tocar:** que la central termine su parte no para a los estados; solo «parada» o «frenada».
