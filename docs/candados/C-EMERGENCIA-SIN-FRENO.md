## C-EMERGENCIA-SIN-FRENO — ningún fallo deja una emergencia sin avisar (27 dic 2026, hallado en la revisión) — todos los países · servidor

- **Qué estaba mal (ya en main, leído en el código, sin medir en la calle):** si fallaba la lectura de la persona, la zona o el caso anterior, o el guardado, la emergencia respondía error y nadie se enteraba. Los correos iban primero y en fila, hasta unos veinte segundos cada uno antes del primer SMS. Un correo que lanzaba dejaba sin él a los siguientes. Y si la petición moría después de guardar, el segundo toque solo sumaba un toque: nadie recibía nada.
- **Qué se hizo** (`apps/servidor/src/panicoSalida.ts`):
  - Cada lectura lleva tope y respaldo (`sinFrenar`): sin zona sigue, y sin saber si había caso es uno nuevo. Si no se puede guardar, los avisos salen igual, sin número de caso, y el correo lo dice.
  - Todo sale en paralelo (`sacarAvisos`): primero SMS y aviso al celular; los correos arrancan detrás, a lo más un segundo y medio después. Cada destinatario lleva su propio respaldo.
  - Con `waitUntil`: la respuesta no espera los envíos, y si la app corta la conexión no se pierde ninguno.
  - Viajes: cada canal que salió deja su marca en `flex_avisos` (`panico:<caso>:salio:<canal>`). Otro toque completa solo los que no constan, desde los veinte segundos (antes se da por hecho que siguen saliendo).
  - El reloj de cada minuto (`completarAvisosPanico`) completa solo los avisos que no constan de una emergencia reciente, de viaje o de repartidor suelto: a los 1, 2, 4 y 8 minutos, y nunca más. Con todo en regla no escribe nada. Si la marca no se pudo guardar, el aviso se repite: mejor dos que ninguno.
  - Las alertas de la ciudad cuentan como salidas solo si salió algo de verdad, y su SMS a Venezuela lleva el enlace del caso entero (antes se cortaba a 155 letras).
  - Viaje terminado y pasajero sin ubicación: va el destino del viaje, dicho como tal, nunca la posición del conductor, que ya no está con esa persona. Si se canceló, «sin ubicación».
  - Quien lleva el viaje, o lo llevó hasta hace media hora (`EMERGENCIA_EN_CURSO_MIN`), abre el caso en él aunque ya no sea suyo. Fuera de eso, la emergencia del conductor se guarda y avisa como suelta, sin ligarla al viaje ni nombrarlo: nunca un 409.
  - El enlace de la persona sirve para pedir ayuda hasta media hora después de cerrarse el viaje; después, o si nunca existió, 404. Nadie ajeno abre un caso en un viaje.
  - Viaje para otra persona: todo aviso nombra a quien va en el viaje, con su teléfono, y aparte dice quién lo pidió. Nunca se presenta al dueño de la cuenta como quien está en peligro (`SQL_QUIEN_VA`).
  - El reloj y el segundo toque comparten UN turno por caso (`tomarTurno`), y lo que ya salió se lee después de tomarlo: nunca salen dos veces. El reintento de las alertas de la ciudad pone al día sus filas, no agrega otras.
  - Los intentos de un mismo toque (`idempotency-key`) son UN caso en la emergencia del repartidor: el número del caso sale de la persona y la clave, así la base impide el segundo sin una columna nueva. El reintento solo completa avisos que no constan.
  - «Fue sin querer» nunca apaga un «Necesito ayuda»: el caso sigue abierto y en rojo, y queda anotado (`bien_despues_en`) para que lo cierre una persona del equipo. Con la hora del toque (`tocadoEn`, reloj del teléfono, opcional) el que se tocó antes de la ayuda se ignora. Las apps sin ese dato quedan protegidas igual. Pieza: `panicoRespuesta.ts`.
- **Decisión (Gerencia, 27 dic 2026): no hay emergencia suelta del pasajero.** Sin viaje, la persona llama al número de emergencias y queda el soporte normal. No construir.
- **Cómo comprobar:** `apps/servidor/src/emergenciaSinFreno.test.ts`, en la nube.
- **Qué NO tocar:** no poner una lectura, un guardado ni un envío delante de los avisos sin tope y sin respaldo; no volver a mandarlos en fila. Los topes de SMS no cambian. La falta de sesión y el enlace inexistente o vencido sí siguen frenando.
