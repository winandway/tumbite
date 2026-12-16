## C-CAMILA-CIERRE-TRAS-EQUIPO — el caso que el equipo contestó se cierra solo tras un día sin noticias, y se reabre si la persona vuelve (12 dic 2026, Richard por Gerencia: «que la bandeja baje y que lo repetitivo no quede a mano») — todos los países · servidor

- **Qué pasaba:** en «Camila · Soporte», los casos que el equipo ya había contestado seguían abiertos hasta el cierre por el robot (4 días, aviso y 5 días) o hasta que alguien los cerraba a mano. La primera pasada en vivo dejó seis así.
- **Qué se hizo:** tarea del reloj `cierre_casos_tras_equipo` (cada hora, de a 25, `camila/cierreCasos.ts`, `cerrarTrasRespuestaDelEquipo`). Cierra sin mandar nada, con `cerrado_por = 'robot_tras_equipo'` (por qué y quién), el caso abierto cuya última respuesta del equipo tiene más de 24 horas y que no tiene ningún mensaje de la persona después. Los contestadores automáticos y los stickers no cuentan como mensaje. Si la persona vuelve a escribir, `reabrirSiVuelve` (en `recibirMensaje`, al guardar su mensaje) reabre ESE mismo caso, con su historial, salvo que ya tenga otro abierto.
- **Nunca se cierran así:**
  - los motivos fuera de `MOTIVOS_TRAS_EQUIPO` (dinero, molesta, regalo, pánico, seguridad…);
  - los casos donde algo de lo que escribió la persona suena a dinero (`esCasoDeDinero`), enojo (`estaMolesta`), emergencia o queja («no llegó», «no lo publiquen», «estafa»…);
  - los de una persona con un retiro, un viaje, un pedido o una recarga todavía abiertos.
- **Hoy en producción (solo lectura, 12 dic):** seis casos cumplían el tiempo. Se cierran tres. Quedan abiertos los otros tres, una queja, un reclamo y una emergencia.
- **Cómo comprobar:** `camila/cierreCasos.test.ts` (C-CAMILA-CIERRE-TRAS-EQUIPO, 3 pruebas) y `whatsappEntrante.test.ts` (la reapertura). Rojo comprobado: sin el filtro de motivos y de palabras, sin la condición de tiempo o sin la reapertura, caen las cuatro.
- **Qué NO tocar:**
  - No cerrar por esta regla un caso de dinero, queja, pánico o seguridad, ni el de una persona con algo abierto.
  - No mandarle a la persona un mensaje de cierre por esta regla (la última palabra fue del equipo).
  - No acortar las 24 horas sin orden de Richard.
  - El cierre por el robot de 4 y 5 días (C-CAMILA-CIERRE-ROBOT) sigue igual para lo demás.
