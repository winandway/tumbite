## C-REPARTO-SIN-ESPERAS · la oferta vencida pasa enseguida, un viaje que falla no frena a los demás, no se cierra con una oferta viva y queda escrito por qué nadie lo recibió (28 dic 2026, orden de Gerencia por la emergencia del reparto) — todos los países · servidor

- **Qué se rompía:** viajes que esperaban de más, o se cerraban sin oferta, habiendo conductores conectados. Gerencia lo midió en producción; las cifras las tiene Gerencia (el repositorio es público).
- **Causa real:**
  1. Una oferta vencida solo pasaba al siguiente si preguntaba el pasajero, o un conductor libre que pudiera recibir ese viaje. Si no, esperaba al reloj, hasta un minuto.
  2. El bucle de `repartirOperaciones` no aislaba los errores: el viaje que fallaba dejaba sin turno a los de atrás, en cada vuelta.
  3. El cierre a los 10 minutos no miraba si había una oferta viva en la pantalla de un conductor.
  4. El motivo «nadie_en_el_radio» juntaba causas muy distintas, y la oferta que volvía al mismo conductor pisaba la anterior: del primer intento no quedaba ni la hora.
  5. Los filtros de candidatos (saldo, pago móvil, vehículo, menores, invitadas) llevaban un valor por conductor en cada consulta, y la base admite cien: con más de unos cien conductores libres en el radio, el viaje fallaba en cada vuelta y no se repartía. Lo vio el dueño del módulo al revisar.
  6. Si a los cinco más cercanos no se les podía guardar la oferta, cada vuelta probaba con los mismos cinco.
  7. A quien pide un viaje y también conduce se le contaba como «conductor cerca» al cotizar y en «Avísame», y podía recibir el aviso de «mucha demanda» por su propio viaje.
- **Qué se hizo** (`apps/servidor/src/operaciones.ts` salvo que diga otra cosa):
  - `preguntaCorta.ts`: cualquier Driver de la ciudad que pregunta mueve la vuelta si hay un viaje con la oferta vencida sin pasar (`viaje_vencido`). La vuelta la marca «vencida», así que las preguntas siguientes ya no la ven.
  - `repartirConElReloj` y `repartirAlVencer`: después de su vuelta, el reloj espera (con `ESPERAR_DESPUES`, hasta 28 segundos) a la oferta que vence dentro de ese margen y la pasa.
  - Cada viaje va con su propio control de error (`cadaUno`): reparto, cierre sin conductor, cierre sin pago y aviso «¿sigues en camino?». El fallo queda en el registro y, si era del reparto, en el rastro del viaje como `fallo_del_reparto`. Las tareas del reloj (el reparto y los viajes programados) siguen quedando en rojo: el fallo no se esconde (`repartirSinEsconderFallos`).
  - Con una oferta viva el viaje no se cierra. Al vencer, la vuelta siguiente lo cierra antes de ofrecerlo otra vez.
  - `motivosDeLosCercanos` cuenta por qué no sirvió cada conductor conectado del radio: `otra_zona`, `sin_papeles`, `ocupado`, `con_otra_oferta`, `ubicacion_vieja`, `ya_la_tuvo` u `otro_motivo`. Una vez por minuto y por viaje en cada servidor, y solo si no hubo ningún candidato.
  - `OFERTA_ANTERIOR_SQL`: antes de pisar la oferta vencida de un conductor con la nueva, la anterior se copia al rastro del viaje (`oferta_anterior`: intento, cuándo salió, cuándo venció, si la app la mostró). Una vez por intento.
  - Los filtros se miran por tandas de `CANDIDATOS_POR_TANDA`, en el orden del reparto.
  - A quien no se le pudo guardar la oferta de un viaje le toca después de los que faltan por probar (memoria del servidor, cinco minutos).
  - `sinConductoresCerca.ts` y `llamadoConectarse.ts`: quien cotiza o pide «Avísame» no cuenta como su propio conductor, y a quien espera su propio viaje no se le manda «mucha demanda».
  - `ofertasSinRespuesta.ts` (decisión de Gerencia): para la racha que desconecta al conductor ya no cuenta la oferta vencida cuyo aviso falló por nuestro lado (`no_enviado`) y que la app nunca mostró, ni la de un viaje que le quedaba más lejos que el tope normal de ese viaje (`ofertaLejana`: el tope que sale del largo del viaje con las reglas de fábrica, aunque el panel tenga el radio más abierto). La de `sin_telefono` (sin permiso de avisos o sin aparato) sí cuenta: C-OFERTAS-SIN-RESPUESTA queda entero.
- **Dos ofertas vivas del mismo viaje:** ya lo impide la inserción desde C-REPARTO-SIN-QUIEN-PIDE.
- **Lo que NO entró (decisión de Gerencia, 28 dic 2026):** ampliar el radio en la misma vuelta. Se resolvió desde el panel para Venezuela y se mide primero. El código quedó apartado fuera del repositorio. C-DESPACHO-POR-RONDAS y C-RADIO-OFERTA-PRECIO no cambian.
- **Cómo comprobar (vistas en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/repartoSinEsperas.test.ts apps/servidor/src/repartoSinQuienPide.test.ts apps/servidor/src/llamadoConectarse.test.ts apps/servidor/src/cuentasTrabadas.test.ts`.
- **Qué NO tocar:**
  - No volver a lanzar un error desde un viaje hacia el bucle, ni tragarse el fallo: la tarea del reloj tiene que quedar en rojo.
  - No volver a pasar la lista entera de candidatos a una consulta con un valor por conductor.
  - `viaje_vencido` solo mira ofertas YA vencidas. Con cualquier viaje que busca, cada conductor ocupado movería una vuelta entera cada pocos segundos.
- **Límites conocidos (28 dic 2026):** con todas las apps cerradas, la oferta que vence después del margen del reloj espera a la vuelta siguiente (calculado: unos 30 segundos como mucho, no medido; la oferta que crea la propia vuelta del reloj dura más que el margen). La pasada depende de que la plataforma respete el trabajo después de responder: sin medir en producción. Las Driver viejas que no usan la pregunta corta mueven el reparto solo si pueden recibir el viaje, como antes. En las carreras invitadas, el orden por «cuántas le faltan» vale dentro de cada tanda.
