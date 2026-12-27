## C-EMERGENCIA-CONDUCTOR-SE-ATIENDE · la emergencia de un conductor se atiende y se cierra (26 dic 2026, orden de Gerencia) — todos los países · servidor, panel y Gerente de Zona

- **Qué se rompió:** cuando un conductor tocaba «emergencia» en Driver salían los avisos, pero no quedaba quién lo atendió, cuándo ni cómo terminó. El panel no la mostraba en ninguna parte. Medido por Gerencia en producción: 14 emergencias de 9 conductores desde el 30 oct, ninguna con cierre.
- **Causa real:** incidentes_repartidor no tenía columnas de atención, y la alarma del panel la olvidaba a los 30 minutos o en cuanto alguien abría el aviso. Las repeticiones paran después de tres a propósito (C-PANICO-INSISTE: a los 2, 4 y 6 minutos); lo malo era que con ellas se perdía el caso de vista.
- **Qué se hizo:**
  - Siete columnas en incidentes_repartidor (atendida_en, atendida_por, cierre, nota, toques, ultimo_toque_en, seguimiento), en schema.sql y en COLUMNAS.
  - apps/servidor/src/emergenciaConductor.ts y rutas/emergenciasConductor.ts: ver, escribir y cerrar, con las MISMAS piezas del pánico de un viaje (validarCierre, chatDePersona, escribirAPersona en panicoCaso.ts).
  - Permisos: viajes.ver para mirar y viajes.emergencias para atender, con la ciudad del conductor; el Gerente, con panico.zona y solo su ciudad (404 fuera).
  - Dos toques de la misma persona en 5 minutos sobre un caso ABIERTO son uno («Tocó 2 veces») y no repiten avisos. Con el caso cerrado nace otro y avisa.
  - La alarma suena hasta que se atiende, durante el primer día, como la del pasajero. No hay SMS nuevos.
  - Las de antes (seguimiento = 0) salen en «Anteriores sin cerrar», sin rojo y con su fecha. Se cierran a mano. No suenan, no avisan y no cuentan.
  - La tarjeta dice de hace cuánto es cada ubicación, «hora desconocida» sin el dato, y «El conductor ahora» solo con menos de 3 minutos. Lee ubicacion_en si la fila la trae.
  - Guía «Un pánico: qué hacer, paso a paso» de la ayuda interna y su «?» junto a «Emergencias abiertas».
- **Cómo comprobar:** npx vitest run --project servidor apps/servidor/src/rutas/emergenciasConductor.test.ts y npx vitest run --project panel apps/panel/src/panel/EmergenciasConductores apps/panel/src/panel/CasoPanico.
- **Qué NO tocar:**
  - Una emergencia nunca se pierde: si falla la unión de toques o la marca de seguimiento, igual se guarda y avisa.
  - Nunca se une un toque a un caso cerrado ni a uno de antes.
  - No poner seguimiento = 1 en las filas viejas: haría sonar la alarma por algo que pasó hace semanas.
  - «Fue sin querer» no se ofrece para un conductor: nadie se lo preguntó.
