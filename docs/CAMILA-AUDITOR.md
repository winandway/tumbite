# El auditor de Camila: etapa uno

Todos los países. Diseño de la primera etapa del encargo de Richard del 26 dic 2026: señales de resultado, el asunto con sus siete estados y un auditor que solo lee. Camila no decide si su propio trabajo sirvió; lo decide el auditor con registros que Camila no escribe.

## Qué es un asunto

- Los mensajes seguidos de una misma persona, de Camila o del equipo, con menos de 24 horas entre uno y otro.
- Existe si la persona escribió al menos un mensaje. Los avisos que salen solos no abren ni alargan un asunto.
- Su identificador sale del primer mensaje de la persona: repasar el mismo tramo dos veces no crea otro.
- No se agrega ninguna columna a las tablas de Camila.

## Los siete estados

Se miran en este orden. Gana el primero que se cumpla.

| Estado                   | Cuándo                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Fallido                  | Hay una señal contraria posterior a la respuesta, o la persona dice después que sigue igual                  |
| Reabierto                | Estaba resuelto y la misma persona vuelve con el mismo tema en 14 días. Se marca el primero                  |
| Pendiente                | Hay un caso o un ticket abierto, o el plazo de su señal todavía corre. La razón dice cuál                    |
| Resuelto por una persona | Hay señal nueva y en el asunto contestó alguien del equipo                                                   |
| Resuelto y confirmado    | Hay señal nueva de todos sus temas y solo contestó Camila, o la persona lo dice con sus palabras («ya pude») |
| Parcialmente resuelto    | Se confirmó uno de varios temas y de otro no se sabe, o la persona dio el paso y falta la aprobación         |
| Sin evidencia suficiente | Todo lo demás. Aquí termina el silencio, siempre                                                             |

- «Ya quedó» vale solo si el mensaje entero es una frase clara de una lista corta. Una pregunta, una duda, un «pero» o algo más en el mensaje no confirman. Se prefiere perder confirmaciones.
- «Gracias» no confirma. Dejar de escribir no confirma. Un caso cerrado por el robot no confirma.
- Una señal contraria anterior a una buena no la tapa: manda la última en el tiempo.

## La regla estricta

Una señal confirma solo si cumple las tres:

1. Es posterior a la última respuesta y está dentro del plazo.
2. Es nueva: en un tramo igual de largo antes del primer mensaje no había ninguna de la misma clase, o responde al reclamo concreto (el documento que faltaba, la recarga pedida). Si la misma señal ya ocurrió entre el primer mensaje y la última respuesta, no es nueva.
3. Es de la misma cuenta, con enlace firme entre la persona y su usuario. Sin cuenta enlazada no hay confirmación por señal.

Donde no hay historia, no se sabe: el registro de conexiones empieza el 26 dic 2026 a las 20:48 UTC. Un tramo anterior a esa hora no sirve para decir «no se conectaba». Donde una hora se puede reescribir, hace falta constancia de cómo estaba antes.

| Tema       | Señal buena                                                                                    | Señal contraria                        | Plazo |
| ---------- | ---------------------------------------------------------------------------------------------- | -------------------------------------- | ----- |
| conectarse | conexión lograda, con un rechazo antes o sin conexión en el tramo anterior                     | rechazo posterior sin conexión después | 48 h  |
| carreras   | oferta vista o contestada, a la hora en que la vio                                             | ninguna: puede no haber demanda        | 48 h  |
| documentos | documento o vehículo que consta que no estaba aprobado, o bloqueo levantado sin que quede otro | documento rechazado                    | 72 h  |
| saldo      | recarga aprobada o carga del equipo (solo lectura)                                             | recarga rechazada                      | 24 h  |
| acceso     | correo confirmado por primera vez                                                              | ninguna                                | 24 h  |
| actualizar | equipo visto con la versión mínima o más                                                       | ninguna                                | 48 h  |

Los demás temas (precios, requisitos, cobertura, quejas de trato, actualizar la app) no tienen señal. Entrar con un código o una contraseña tampoco: las sesiones cerradas se borran, y la tabla de equipos solo dice la versión de hoy. Terminan en «Sin evidencia suficiente», salvo que la persona lo diga.

«Confirmado» quiere decir que el resultado ocurrió después de la respuesta. No prueba que Camila lo causó, y la pantalla lo dice.

## Dónde vive y qué puede tocar

- Carpeta propia: `apps/servidor/src/auditor/`. No importa nada que escriba en la base ni llama a ningún modelo.
- Solo lee las tablas de origen. Escribe en tres suyas, desde un único archivo: `auditor_asuntos` (el estado de hoy), `auditor_historial` (cada cambio, de solo agregar) y `auditor_avance` (hasta qué mensaje leyó).
- `camila/` no puede escribir en esas tablas ni importar la carpeta para escribir. Lo cuida una prueba que recorre el código.
- La evidencia se guarda como clase de señal, tabla y hora. Nunca el texto de la persona, su nombre ni su contacto.
- Al borrar una cuenta se borran sus asuntos y su historial.
- Si cambia una regla, sube `VERSION_REGLAS` y queda en cada fila: dos cifras de reglas distintas no se comparan.

## Cuánto trabaja

- Una vuelta por hora en el reloj, con un tope de asuntos por vuelta. Retoma donde quedó: el avance sube solo cuando la vuelta terminó entera, y si se corta se relee el mismo tramo.
- Solo escribe si algo cambió. Sin cambios, cero escrituras.
- La vuelta devuelve qué leyó, qué cambió y qué falta. Si corre y no avanza con trabajo pendiente, queda a la vista.
- Cada base (la central y la de cada estado) tiene su vuelta y su avance. Al mudar un estado, la conversación, los casos y los asuntos van con su persona; si el último mensaje leído ya no está, se releen los últimos 30 días, y releer no crea ni cambia nada.
- La primera vez repasa 30 días, por partes: ese es el «antes» oficial.
- Se apaga con un ajuste del equipo. Camila no tiene herramienta para cambiarlo.

## La pantalla

Una pestaña dentro de «Camila» en el superadmin, sin tocar el menú. Sirve en el celular.

- Los siete estados de la semana (lo que empezó o cambió de estado en los últimos siete días, sumado en todas las bases), con cuántos asuntos tiene cada uno. Cada número abre sus asuntos, y cada asunto su conversación y su evidencia.
- Arriba, qué parte se puede comprobar hoy y cuál no.
- Avisa que el tema y el «sigue igual» se reconocen por palabras y que su acierto todavía no se midió a mano.
- Las cuentas de prueba quedan fuera.

## Pruebas de aceptación

Se suben primero sin el arreglo, para verlas en rojo en la nube.

1. El silencio nunca termina en «Resuelto y confirmado», tampoco con el caso cerrado por el robot.
2. Una señal fuera de plazo no confirma.
3. Una señal que ya estaba antes no confirma.
4. Un tramo sin historia de conexiones no confirma.
5. Si contestó el equipo, el estado es «Resuelto por una persona».
6. Un segundo reclamo del mismo tema pasa el primero a «Reabierto».
7. «Gracias» no confirma y «ya pude» sí.
8. Ningún archivo de `camila/` escribe en las tablas del auditor, y el auditor no escribe en ninguna otra.
9. Una segunda vuelta sin cambios no escribe nada.
10. Una fila del historial no se puede cambiar.
11. Cada número de la pantalla es igual a las filas que abre.
12. Borrar la cuenta borra lo suyo.

## Lo que esta etapa no hace

No decide si una respuesta estuvo bien escrita, no aprueba lecciones y no cambia nada de lo que Camila contesta. Medir a mano el acierto del tema y del «sigue igual» va aparte, con una muestra que revisa el equipo fuera de este repositorio.
