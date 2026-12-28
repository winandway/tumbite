## C-DESPACHO-DIEZ-MINUTOS · el primer intento del despacho toma ubicaciones de hasta 10 minutos, el aviso al celular suena en todas las vueltas y queda escrito por qué un pedido no tiene oferta (18 dic 2026, Richard por Gerencia, lanzamiento de Valencia) — todos los países · servidor

- **Qué se rompió:** el día del lanzamiento en Valencia, de 17 viajes 12 los canceló el pasajero con una mediana de 30 segundos de espera, y 5 pedidos de Moto no recibieron ni una oferta. Medido en producción (solo lectura): (1) en el primer minuto solo contaban los conductores con ubicación de menos de 3 minutos y 24 de 50 motos tenían una más vieja; las rondas de 10 minutos corrían recién desde el minuto 1, y el pasajero ya se había ido; (2) desde la tercera vuelta del mismo conductor no se mandaba aviso al celular: hubo ofertas que nadie vio y 11 conductores se desconectaron por tres ofertas vencidas seguidas; (3) nadie sabía POR QUÉ un pedido quedaba sin oferta (sin conductores cerca, sin saldo, app vieja, bloqueo).
- **Causa real:** `RONDAS_UBICACION` empezaba en 3 minutos (la ronda de 10 salía del minuto 1) y `AVISOS_POR_CONDUCTOR` era 2 de 3 ofertas posibles. El motivo de «sin oferta» no se guardaba en ninguna parte.
- **Qué se hizo:**
  - `apps/servidor/src/operaciones.ts`: la ronda de 10 minutos empieza en el minuto 0 (la de 20, en el 3). Los de ubicación fresca siguen yendo primero por el orden de la lista (`fresca`), los de 3 a 10 minutos después. Más allá de la última ronda sigue siendo un fantasma (C-CONECTADO-REAL).
  - `AVISOS_POR_CONDUCTOR = OFERTAS_POR_CONDUCTOR` (3): el aviso al celular suena en cada una de las tres ofertas. El tope de tres ofertas por viaje y conductor sigue (C-REOFERTA-TOPE).
  - `guardarMotivoSinOferta`: cuando una vuelta del reparto no le ofrece el viaje a nadie, escribe en `eventos_operacion` un evento `sin_oferta` con `datos_json` `{motivo, candidatos, fueraDelRadio, descartes, radioKm, topeKm, minutos, ubicacionMin}`. Solo escribe CUANDO EL MOTIVO CAMBIA (una sentencia que compara con el último), nunca una fila por minuto. Motivos: `nadie_en_el_radio`, `sin_saldo`, `app_vieja`, `bloqueado`, `ya_ofrecido`, `vehiculo`, `sin_pago_movil`, `no_apuntado`, `modo_destino`.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `apps/servidor/src/despachoPorRondas.test.ts`: el de 8 minutos de ubicación recibe la oferta al empezar y el de 15 espera a los 3 minutos; los cuatro de «C-SIN-OFERTA-MOTIVO» (sin nadie, uno más lejos que el radio, un solo evento aunque el reloj pase dos veces, bloqueado con su cuenta).
  - `apps/servidor/src/rutas/reofertaVencida.test.ts`: tres avisos al celular en las tres ofertas.
  - En producción (solo lectura): `SELECT json_extract(datos_json,'$.motivo') m, COUNT(*) FROM eventos_operacion WHERE tipo = 'sin_oferta' GROUP BY m` dice por qué los pedidos se quedan sin oferta.
- **Qué NO tocar:**
  - Volver a empezar en 3 minutos: el pasajero espera segundos, no minutos.
  - Quitar el tope de tres ofertas por conductor (solo se quitó el tope de AVISOS).
  - Escribir una fila por vuelta del reloj: el motivo se guarda solo al cambiar (presupuesto de escrituras).
  - Los 35 segundos de la oferta, el bono del conductor y el conductor de confianza.
  - Las ofertas en paralelo a varios conductores NO se hacen aquí (función nueva y congelada).
- **Actualización (28 dic 2026, C-REPARTO-SIN-ESPERAS):** «nadie_en_el_radio» quedó solo para cuando no hay ningún conductor conectado de ese servicio en el radio. Si los hay pero ninguno sirve, el motivo es `otra_zona`, `sin_papeles`, `ocupado`, `con_otra_oferta`, `ubicacion_vieja`, `ya_la_tuvo` u `otro_motivo`; y `fallo_del_reparto` si el reparto de ese viaje dio error. Con una oferta viva el viaje no se cierra a los diez minutos: se cierra al vencer.
