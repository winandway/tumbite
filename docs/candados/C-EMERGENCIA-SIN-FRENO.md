## C-EMERGENCIA-SIN-FRENO — ningún fallo deja una emergencia sin avisar (27 dic 2026, hallado en la revisión) — todos los países · servidor

- **Qué estaba mal (ya en main, leído en el código, sin medir en la calle):** si fallaba la lectura de la persona, la zona o el caso anterior, o el guardado, la emergencia respondía error y nadie se enteraba. Los correos iban primero y en fila, hasta unos veinte segundos cada uno antes del primer SMS. Un correo que lanzaba dejaba sin él a los siguientes. Y si la petición moría después de guardar, el segundo toque solo sumaba un toque: nadie recibía nada.
- **Qué se hizo** (`apps/servidor/src/panicoSalida.ts`):
  - Cada lectura lleva tope y respaldo (`sinFrenar`): sin zona sigue, y sin saber si había caso es uno nuevo. Si no se puede guardar, los avisos salen igual, sin número de caso, y el correo lo dice.
  - Todo sale en paralelo (`sacarAvisos`): primero SMS y aviso al celular; los correos arrancan detrás, a lo más un segundo y medio después. Cada destinatario lleva su propio respaldo.
  - Con `waitUntil`: la respuesta no espera los envíos, y si la app corta la conexión no se pierde ninguno.
  - Viajes: cada canal que salió deja su marca en `flex_avisos` (`panico:<caso>:salio:<canal>`). Otro toque completa solo los que no constan, desde los veinte segundos (antes se da por hecho que siguen saliendo).
- **Cómo comprobar:** `apps/servidor/src/emergenciaSinFreno.test.ts`, en la nube.
- **Qué NO tocar:** no poner una lectura, un guardado ni un envío delante de los avisos sin tope y sin respaldo; no volver a mandarlos en fila. Los topes de SMS no cambian. La sesión, el dueño del viaje y el enlace vencido sí siguen frenando.
