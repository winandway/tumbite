## C-CASOS-DE-DINERO-VIAJAN · el seguimiento de un caso de dinero viaja con su caso al mudar un estado (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). Los casos de la bandeja de dinero salen de los datos (un pedido, una incidencia, una disputa, una recarga) y lo que el equipo hizo con cada uno (resuelto, en revisión, responsable, notas) se guarda aparte. Al mudar un estado viajaba el dato y no el seguimiento: un caso ya resuelto habría vuelto a salir abierto en la bandeja de ese estado.
- **Causa real:** `casos_dinero` y su historial no tienen camino a un estado y se quedaban en la central.
- **Qué se hizo:** en el paso «directorio» de la ida, `copiarCasosDeDinero` lleva al estado el seguimiento de las filas mudadas. Las notas quedan como reflejo (no se duplican en la reversión); el estado del caso vuelve solo con la reversión.
- **Cómo comprobar (vista en ROJO sin la copia: «expected [] to deeply equal ['incidencia:inc-car resuelto']»):** `apps/servidor/src/casosDeDineroViajan.test.ts`.
- **Qué NO tocar:** un tipo de caso nuevo cuya clave nombre otra tabla entra en `TABLAS_CON_CASO_DE_DINERO`.
