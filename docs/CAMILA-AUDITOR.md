# El auditor de Camila: etapa uno

Todos los países. Primera etapa del encargo de Richard del 26 dic 2026: señales de resultado, el asunto con sus siete estados y un auditor que solo lee. Camila no decide si su propio trabajo sirvió; lo decide el auditor con registros que Camila no escribe.

Este documento es el de las reglas 3. La versión anterior confirmaba por defecto y después restaba excepciones: siempre faltaba una. Ahora es al revés. Nada se confirma si no cumple todo.

## Qué es un asunto

- Los mensajes seguidos de una misma persona, de Camila o del equipo, con menos de 24 horas entre uno y otro.
- Existe si la persona escribió al menos un mensaje. Los avisos que salen solos no abren ni alargan un asunto.
- Su nombre es el primer mensaje de la persona y no cambia: repasar el mismo tramo no crea otro. Si llega un mensaje con fecha más vieja, se suma al asunto que le toca, también si ya estaba cerrado.
- Solo se mide a quien tiene su ficha en esa base.
- La respuesta que cuenta es la de fondo: la última que contesta al último mensaje con contenido. Contestar «con gusto» a un «gracias» no la corre.

## Una sola puerta

«Resuelto y confirmado» y «Resuelto por una persona» solo salen de `puedeConfirmar` (`puerta.ts`), que exige las seis. Si una falta o no se sabe, no confirma.

| Condición       | Qué exige                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `reclamo`       | Un reclamo concreto reconocido, de un tema con fuente en la lista                                                               |
| `antes`         | Una fila con su hora que dice que estaba mal. Que falte una señal no es constancia                                              |
| `despues`       | Un hecho posterior a la respuesta de fondo y dentro del plazo                                                                   |
| `contrario`     | Ese hecho es lo contrario exacto de lo que constaba, sobre la misma cosa: el mismo documento, la misma recarga, la misma cuenta |
| `nadaEnContra`  | Al mirar no hay bloqueo, papel pedido de nuevo, caso, ticket, otra cosa del mismo tema sin arreglar ni un reclamo posterior     |
| `todosLosTemas` | Todos los temas del asunto cumplen las cinco de arriba                                                                          |

## La lista cerrada de fuentes

Vive en `fuentes.ts`. Una fuente entra solo si guarda con su hora el antes y el después, y nadie reescribe ni borra esas filas al usarlas. Una prueba recorre la carpeta y falla si se lee otra tabla.

| Tema       | Antes                                                          | Después                        | Plazo | Por qué sirve                                                                      |
| ---------- | -------------------------------------------------------------- | ------------------------------ | ----- | ---------------------------------------------------------------------------------- |
| conectarse | un rechazo en `conexion_intentos`                              | una conexión lograda           | 48 h  | Cada una es una fila nueva                                                         |
| documentos | se subió, o la bitácora del equipo dice que no estaba aprobado | la bitácora lo pasa a aprobado | 72 h  | `auditoria_admin` solo agrega, con el estado de antes y el de después de ese papel |
| saldo      | la recarga pedida y sin atender                                | esa misma recarga, aprobada    | 24 h  | La hora del pedido no cambia y la de atención se pone una vez                      |

Dudas que esas fuentes sí tienen, y que se resuelven sin confirmar:

- Los rechazos iguales de los diez minutos siguientes solo suman en su fila, sin su hora. Una conexión dentro de ese rato no confirma.
- Si al responsable le anulan la venta de una recarga, su hora de atención se reescribe. Esa recarga ya no sirve de constancia.
- Los papeles decididos antes de este cambio no guardaron cómo estaban. No se sabe.

## Lo que ya no se puede comprobar

- **Carreras.** El antes sería que no le llegaban ofertas, y una ausencia no es constancia.
- **Entrar a la cuenta y confirmar el correo.** La hora de confirmación se reescribe con cada enlace, se vacía al cambiar el correo y hay caminos que la ponen sin dejar rastro. Las sesiones cerradas se borran.
- **Vehículos y bloqueos.** Que aprueben un vehículo o levanten un bloqueo no dice que se arregló lo que la persona reclamó.
- **Cargas de saldo del equipo sin pedido previo.** No dicen qué reclamo atienden.
- **Actualizar la app**, precios, requisitos, ciudades y quejas de trato. No dejan registro.
- **Quien escribe sin cuenta enlazada.**

## Las palabras no confirman solas

- «Ya pude» sin constancia queda en «Parcialmente resuelto», con la razón «la persona dijo que ya quedó». Vale solo si el mensaje entero es una frase clara de una lista corta.
- «Sigue igual» sí puede dar «Fallido». También volver a reclamar de lo mismo después de decir que ya quedó.
- «Gracias» y el silencio no dicen nada.

## Los siete estados

Se miran en este orden. Gana el primero que se cumpla. «Reabierto» se mira aparte, porque depende de lo que vino después.

| Estado                   | Cuándo                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Fallido                  | Después de la respuesta consta lo contrario, la persona dice que sigue igual o vuelve a reclamar de lo mismo |
| Pendiente                | Hay un caso o un ticket abierto                                                                              |
| Resuelto por una persona | Cumple las seis condiciones y contestó alguien del equipo                                                    |
| Resuelto y confirmado    | Cumple las seis condiciones y solo contestó Camila                                                           |
| Parcialmente resuelto    | Lo dijo la persona, se arregló uno de varios temas, queda algo en contra o falta la aprobación               |
| Pendiente                | Consta que estaba mal y su plazo todavía corre                                                               |
| Sin evidencia suficiente | Todo lo demás. Aquí termina el silencio, siempre                                                             |
| Reabierto                | Estaba resuelto y la misma persona vuelve con el mismo tema en 14 días. Se marca el primero                  |

## Los tres números

Van arriba, siempre juntos, en la pantalla y en la respuesta de la ruta. Suman exactamente el total.

| Número                 | Qué suma                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Resuelto con prueba    | Resuelto y confirmado + Resuelto por una persona                                           |
| No resuelto con prueba | Fallido + Reabierto + Pendiente por caso o ticket abierto                                  |
| No se puede saber      | Sin evidencia suficiente + Parcialmente resuelto + Pendiente porque su plazo todavía corre |

Lo que no se puede saber no cuenta a favor ni en contra. No hay porcentajes.

## En observación

La pantalla dice que las cifras están en observación hasta que el equipo revise una muestra a mano. No hay botón: se quita con un cambio de código que llena `MUESTRA_REVISADA` en `reglas.ts` con la muestra revisada. Vale solo para las reglas con las que se sacó. Con un solo «resuelto» que estaba mal, se queda.

## Medir en seco, y la muestra

`scripts/camila/auditor-en-seco.mjs` mide los últimos 30 días con las mismas funciones de la vuelta (`medir.ts`), sin guardar nada.

- El comando que lee se le da con `--leer`. Recibe una consulta de texto, ya con los valores puestos. La base que usa el guion (`soloLeer.ts`) no sabe escribir.
- En la pantalla salen solo totales: los tres números, los siete estados, por tema y en qué condición cayó cada uno que no confirmó. También dice qué bases no cubre: lee una sola.
- El detalle, con identificadores, va al archivo de `--salida`. Si cae dentro de un repositorio, el guion se niega.
- `--muestra 20` escribe además veinte asuntos al azar, con semilla fija: siete, siete y seis de los tres grupos. Si a un grupo le faltan, se completa con los otros y se dice. Los textos salen tapados: nombres, teléfonos, correos, placas, cédulas, direcciones y enlaces. Puede escaparse un nombre de tercero escrito en minúsculas, así que ese archivo no se reparte.

## Dónde vive y qué puede tocar

- Carpeta propia: `apps/servidor/src/auditor/`. No importa nada de fuera ni llama a ningún modelo.
- Lee solo las tablas de la lista. Escribe en tres suyas, desde un único archivo: `auditor_asuntos` (el estado de hoy), `auditor_historial` (cada cambio, de solo agregar) y `auditor_avance` (hasta qué mensaje leyó y en qué lugar de la tabla estaba).
- **Camila no lo lee.** Nada de `camila/`, de sus rutas ni de lo que ellas importan puede nombrar la carpeta, las tablas ni las rutas del auditor. Lo cuida una prueba que recorre el código. La pantalla del equipo sí lo lee.
- La evidencia se guarda como clase de señal, tabla y hora. Nunca el texto de la persona, su nombre ni su contacto.
- Un asunto y su historial se borran con la cuenta, o si el asunto quedó dentro de otro de la misma persona. Que falten sus mensajes en esa base no lo borra: se queda como estaba.
- Si cambia una regla, sube `VERSION_REGLAS` y queda en cada fila: dos cifras de reglas distintas no se comparan.

## Cuánto trabaja

- Una vuelta por hora en el reloj, con un tope de asuntos por vuelta. El avance sube solo cuando la vuelta terminó entera; si se corta, se relee el mismo tramo.
- Si el último mensaje leído ya no está, o cambió de lugar en la tabla, se releen los últimos 30 días. Releer no crea ni cambia nada.
- Solo escribe si algo cambió. Sin cambios, cero escrituras.
- Cada base (la central y la de cada estado) tiene su vuelta y su avance. Al mudar un estado, los asuntos van con la ficha de su persona. Que viajen también sus mensajes y sus casos es de otro cambio, y los dos funcionan por separado.
- La primera vez repasa 30 días, por partes.
- Se apaga con un ajuste del equipo. Camila no tiene herramienta para cambiarlo.

## Límites conocidos

- El tema, el reclamo y el «sigue igual» se reconocen por palabras. Su acierto no se midió a mano todavía.
- «No puedo conectarme» puede dar también el tema «Fallo de la app», que no tiene fuente: queda en «Parcialmente resuelto». Se prefiere perder confirmaciones.
- Cuando un chat anónimo se une a la ficha de su correo, los asuntos ya cerrados del chat anónimo dejan de contarse hasta que se vuelvan a leer sus mensajes.
- «Confirmado» quiere decir que el resultado ocurrió después de la respuesta. No prueba que Camila lo causó, y la pantalla lo dice.

## La pantalla

Una pestaña dentro de «Camila» en el superadmin, sin tocar el menú. Los tres números, el aviso de que están en observación, qué se puede comprobar y qué no, y los siete estados de la semana sumados en todas las bases. Cada número de los siete abre sus asuntos, y cada asunto su conversación y su evidencia. Las cuentas de prueba quedan fuera.

## Pruebas

En `apps/servidor/src/auditor/`:

1. `puerta.test.ts`: las 729 combinaciones de las seis condiciones, y que nadie más escriba esos dos estados ni lea otra tabla. También los tres números.
2. `auditor.test.ts`: las doce de aceptación, numeradas.
3. `devueltos.test.ts`: todo lo que devolvió el revisor, con sus frases.
4. `todasLasBases.test.ts`: varias bases y la mudanza de un estado.
5. `enSeco.test.ts`: en seco da lo mismo que la vuelta real, no escribe, se niega dentro del repositorio y tapa los datos.

## Lo que esta etapa no hace

No decide si una respuesta estuvo bien escrita, no aprueba lecciones y no cambia nada de lo que Camila contesta. La señal de clave cambiada queda anotada en `FILA.md`.
