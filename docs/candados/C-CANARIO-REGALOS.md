## C-CANARIO-REGALOS · El robot diario de los 5 $ (29 nov 2026) — todos los países · servidor

- **Qué es.** `canarioRegalos.ts`, tarea del reloj `canario_regalos` (la primera vuelta de cada día, en pruebas y en producción): en cada ciudad con un regalo encendido crea una cuenta de PRUEBA por papel (cliente, conductor, negocio; `es_prueba = 1`, correo `@prueba.invalid`, celular imposible 0400, sin avisos), pide su regalo por la MISMA pieza de las cuentas reales y anota el resultado en `canario_regalos`. Si no llegó: alerta `canario_regalo_fallo`. La cuenta queda apagada.
- **Límite.** El conductor prueba el regalo en sí, no la puerta de la aprobación (esa la cuida C-REGALO-ARRANQUE-SIN-SALDO).
- **Gerencia.** La tarea programada local «canario-regalos-divoox» lee cada mañana `canario_regalos` de producción y avisa en la carpeta de Gerencia si algo no es «ok».
- **Candado.** `regaloComercio.test.ts`, bloque «C-CANARIO-REGALOS».
