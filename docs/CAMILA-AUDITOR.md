# El auditor de Camila: etapa uno

Todos los países. Primera etapa del encargo de Richard del 26 dic 2026: señales de resultado, el asunto con sus siete estados y un auditor que solo lee. Camila no decide si su propio trabajo sirvió; lo decide el auditor con registros que Camila no escribe.

Este documento es el de las reglas 8. Las primeras versiones confirmaban por defecto y después restaban excepciones: siempre faltaba una. Ahora es al revés. Nada se confirma si no cumple todo.

## Qué es un asunto

- Los mensajes seguidos de una misma persona, de Camila o del equipo, con menos de 24 horas entre uno y otro.
- Existe si la persona escribió al menos un mensaje. Los avisos que salen solos no abren ni alargan un asunto.
- Su nombre es el primer mensaje de la persona y no cambia: repasar el mismo tramo no crea otro. Si llega un mensaje con fecha más vieja, se suma al asunto que le toca, también si ya estaba cerrado.
- Solo se mide a quien tiene su ficha en esa base.
- Si la persona solo escribió saludos, gracias o emojis, no es un asunto: no entra en ningún número ni en ninguna lista, y se cuenta aparte, a la vista («Sin asunto: N»). Es una lista cerrada de palabras (`esCortesia` en `temas.ts`). Un audio, un «no», una pregunta o «ayuda» sí son asuntos: «ayuda» solo es cortesía junto a un «gracias». Un «👎» o un «😡» solos, sin palabras, quedan aparte.
- La respuesta que cuenta es la de fondo: la última que contesta al último mensaje con contenido. Contestar «con gusto» a un «gracias» no la corre.

## Una sola puerta

«Resuelto y confirmado» y «Resuelto por una persona» solo salen de `puedeConfirmar` (`puerta.ts`), que exige las seis. Si una falta o no se sabe, no confirma.

| Condición       | Qué exige                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reclamo`       | Un reclamo concreto reconocido, de un tema con fuente en la lista                                                                                                |
| `antes`         | Una fila con su hora que dice que estaba mal. Que falte una señal no es constancia                                                                               |
| `despues`       | Un hecho posterior a la respuesta de fondo y dentro del plazo                                                                                                    |
| `contrario`     | Ese hecho es lo contrario exacto de lo que constaba, sobre la misma cosa: el mismo documento, la misma recarga, la misma cuenta                                  |
| `nadaEnContra`  | Al mirar no hay bloqueo, papel pedido de nuevo, caso, ticket ni otra cosa del mismo tema sin arreglar, y después del hecho solo escribió un acuse o de otro tema |
| `todosLosTemas` | Todos los temas del asunto cumplen las cinco de arriba                                                                                                           |

## La lista cerrada de fuentes

Vive en `fuentes.ts`. Una fuente entra solo si guarda con su hora el antes y el después, y nadie reescribe ni borra esas filas al usarlas. Una prueba recorre la carpeta y falla si se lee otra tabla.

| Tema       | Antes                                                          | Después                        | Plazo | Por qué sirve                                                                      |
| ---------- | -------------------------------------------------------------- | ------------------------------ | ----- | ---------------------------------------------------------------------------------- |
| conectarse | un rechazo en `conexion_intentos`                              | una conexión lograda           | 48 h  | Cada una es una fila nueva                                                         |
| documentos | se subió, o la bitácora del equipo dice que no estaba aprobado | la bitácora lo pasa a aprobado | 72 h  | `auditoria_admin` solo agrega, con el estado de antes y el de después de ese papel |
| saldo      | la recarga pedida y sin atender                                | esa misma recarga, aprobada    | 24 h  | La hora del pedido no cambia y la de atención se pone una vez                      |

El plazo es fijo por tema, está escrito en `fuentes.ts` y se cuenta desde la respuesta de fondo.

El reclamo tiene que ser el que esa fuente comprueba:

- **conectarse**: dice que no puede conectarse. «Se me desconecta sola» es otra cosa.
- **saldo**: dice que una recarga suya, o un pago hecho para recargar, no llegó, no aparece, no se la aprueban o sigue pendiente. Es una lista cerrada en positivo (`NO_LLEGO` en `temas.ts`). No vale si en algún mensaje dice que no la hizo, que no la reconoce o que es de otra persona, ni si habla de una comisión, un descuento o un cobro.
- **documentos**: dice que no se lo aprueban, que se lo rechazaron o que sigue en revisión. Si nombra un papel, el que se aprobó tiene que ser ese, y tiene que constar que estaba mal desde antes de que reclamara.

Los demás temas no tienen fuente, pero el reclamo se reconoce igual: un dinero prometido que no llegó, o un mapa que no carga y carreras que no entran. Quedan en «no se puede saber» porque el tema no deja registro, no porque no se reconozca que reclama.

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
- Un «no», un «aún» o un «todavía» sueltos no son queja. Cuentan solo si la frase nombra el problema, o si lo último que le dijo Camila o el equipo fue preguntarle si se resolvió («¿Te funcionó?»). Las dos cosas son listas cerradas en `temas.ts`: los problemas que una frase puede nombrar (`PROBLEMAS`) y las preguntas (`SI_SE_RESOLVIO`).
- Una pregunta, una suposición («si no me aprueban…») o una deducción («entonces mi vehículo aún no…») no son queja. La evidencia es la línea donde de verdad se queja.
- Al revés vale lo mismo: si después de su última queja dice que ya pudo, y eso nombra lo mismo («no me deja cargar el pago», «ya lo cargué») o contesta a si se resolvió, deja de ser «No resuelto» y queda en «Parcialmente resuelto». Si vuelve a quejarse de lo mismo, otra vez «No resuelto».
- «Gracias» y el silencio no dicen nada.

## Lo que escribe después de que algo quedó bien

Vale en el mismo asunto y en uno nuevo, durante 14 días desde el hecho. Por defecto, lo que escriba quita la confirmación.

| Qué escribió                                                                                               | Mismo asunto             | Asunto nuevo             |
| ---------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------ |
| Un acuse: el mensaje entero está en la lista corta `ACUSES`                                                | Se conserva              | Se conserva              |
| Un tema claramente distinto, sin negación, sin «sigue», «otra vez» ni «todavía», y sin nombrar el de antes | Se conserva              | Se conserva              |
| «Sigue igual», o el problema de antes nombrado otra vez como queja                                         | Fallido                  | Reabierto                |
| Cualquier otra cosa: un «no» suelto, una pregunta de lo mismo, un audio, una frase que no se reconoce      | Sin evidencia suficiente | Sin evidencia suficiente |

## Lo que sigue mal, pasado su plazo

- Una recarga pedida que nadie atendió, o un papel subido que nadie revisó: Fallido, con la razón «no se atendió dentro del plazo».
- Un papel rechazado que la persona no volvió a subir: Fallido, con la razón «se lo rechazaron».
- Se atendió, pero después del plazo: Fallido, con la razón «se atendió tarde». Da lo mismo en la vuelta de cada hora que al medir semanas después: por eso lo que sigue esperando o rechazado no se deja de mirar, y lo que pasa después del plazo no cambia nada más.
- El plazo se cuenta desde lo último que pasó: la respuesta, o el día en que se pidió o se subió.
- Insistir no corre el plazo. Cada reclamo tiene el suyo, contado desde lo que se le contestó a él (o 24 horas, si nadie contestó), y se decide con lo que constaba y lo que ella había dicho hasta ese momento. Quien escribe cada veinte horas sale «Fallido» igual que quien escribió una vez. Si a tiempo dice que ya quedó, o que esa recarga no es suya, también cuenta; después del plazo, ya no. Repetir la queja tampoco adelanta el plazo de la primera (`reclamos` en `asuntos.ts`, `alVencer` en `medir.ts`).
- Contar un problema por primera vez no es decir que sigue. «No me deja» o «todavía no» cuentan solo si ya había preguntado o se había quejado de lo mismo antes de esa respuesta; «no pude», si ya había contado algo; «sigue igual», y cualquiera de ellas si le acaban de preguntar si se resolvió y empieza por el «no», siempre (`comoSigue` en `temas.ts`, `sigueDeVerdad` en `asuntos.ts`). Lo demás queda en «no se puede saber».
- Un «Fallido» se dice una sola vez: cuando venció el plazo de un reclamo suyo, aunque siga escribiendo. Antes de eso es «Pendiente», porque todavía puede cambiar. Después solo podría pasar a «Reabierto»; un registro que cambie o que un día no se pueda leer no lo quita.
- Tiene que ser el registro de SU reclamo: la única recarga que ya había pedido y no estaba aprobada al reclamar, o el papel que nombró. Si hay varios y no se sabe cuál es, no se puede saber.

## Un papel que se vuelve a subir

Volver a subir un papel no borra lo que pasó con el anterior: es un hecho más de la misma historia. Los papeles del mismo tipo y del mismo dueño (el conductor, o cada vehículo) se leen uno detrás del otro.

- El que se reemplazó cuenta con el estado que tuvo hasta que se subió el siguiente. Ese estado sale de la bitácora del equipo o, si no hay ninguna decisión anotada, de su fecha de revisión y su motivo.
- Rechazado, vuelto a subir y aprobado dentro del plazo cumple el antes y el después, y puede confirmar si cumple las otras cuatro condiciones.
- Si el plazo ya se había vencido, volver a subirlo no cambia nada: sigue «Fallido» y de quien dependía.
- Lo que no consta no se deduce. Un papel reemplazado sin motivo ni decisión, o sin otro detrás, es «sin saber»: ni confirma ni acusa.
- La evidencia dice qué papel es (su tipo) y muestra también los otros que siguen mal, para que se vea cuál falta.

## Si nadie contestó

Sin respuesta no hay plazo (`respuesta` es nula, nunca un número inventado). Si lo que reclama espera al equipo, «Pendiente». Si no, «Sin evidencia suficiente».

## Si un asunto no se puede medir

Un error en uno no detiene la vuelta, tampoco si es al armar los asuntos de una persona o al leer los registros de su cuenta. Queda en «Sin evidencia suficiente» con la razón «no se pudo medir», se cuenta aparte en la pantalla, en la vuelta y en el guion, y se vuelve a mirar cada hora. Cuántos fueron llega también al estado de la tarea de cada hora, que queda con error después de guardar lo demás. Si ya tenía un asunto guardado, se queda como estaba. Si lo que falla es la base, la vuelta sí se detiene y el avance no sube.

## De quién depende

Cada asunto no resuelto lo anota, solo si un registro de su reclamo lo dice. Nunca por descarte. Si fue una falla de Camila lo decide quien revisa la muestra a mano, no el código.

| De quién  | Cuándo                                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equipo    | Recarga o papel sin atender o atendido tarde, un caso o un ticket abierto, o la app no lo dejó conectarse porque el servicio espera aprobación              |
| Persona   | Un papel rechazado que no volvió a subir, o la app no lo dejó conectarse por una versión vieja o por una foto o un papel que no subió                       |
| Sin saber | Todo lo demás, también un motivo de rechazo que no está en la lista (`depende.ts`) o que puede ser de cualquiera de los dos, como «por subir o por aprobar» |

Los tres salen siempre juntos en la pantalla, en la ruta y en el guion.

## Los siete estados

Se miran en este orden. Gana el primero que se cumpla. «Reabierto» se mira aparte, porque depende de lo que vino después.

| Estado                   | Cuándo                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Fallido                  | Sigue mal pasado su plazo o se atendió tarde, consta lo contrario, dice que sigue igual o vuelve a reclamar de lo mismo |
| Pendiente                | Hay un caso o un ticket abierto                                                                                         |
| Resuelto por una persona | Cumple las seis condiciones y contestó alguien del equipo                                                               |
| Resuelto y confirmado    | Cumple las seis condiciones y solo contestó Camila                                                                      |
| Parcialmente resuelto    | Lo dijo la persona, se arregló uno de varios temas, queda algo en contra o falta la aprobación                          |
| Pendiente                | Consta que estaba mal y su plazo todavía corre, o nadie contestó y lo suyo espera al equipo                             |
| Sin evidencia suficiente | Todo lo demás. Aquí termina el silencio, siempre                                                                        |
| Reabierto                | Estaba resuelto y en 14 días vuelve con el mismo tema o dice que sigue. Se marca el primero                             |

## Los tres números

Van arriba, siempre juntos, en la pantalla y en la respuesta de la ruta. Suman exactamente el total.

| Número              | Qué suma                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Resuelto con prueba | Resuelto y confirmado + Resuelto por una persona                                           |
| No resuelto         | Fallido + Reabierto + Pendiente por caso o ticket abierto                                  |
| No se puede saber   | Sin evidencia suficiente + Parcialmente resuelto + Pendiente porque su plazo todavía corre |

Lo que no se puede saber no cuenta a favor ni en contra. Se dice cuántos de cuántos («X comprobados de N; Y sin forma de saberlo»), nunca un porcentaje.

Debajo de cada número va de dónde sale, y cada lista suma su número:

- **No resuelto:** cuántos constan en un registro y cuántos porque la persona lo dijo, y de quién dependen. «Con prueba» se dice solo de lo que consta.
- **No se puede saber:** el tema no tiene fuente, no consta el antes, el plazo, no hay cuenta enlazada, o no se pudo medir por un error.
- **Desde qué fecha hay historia de cada fuente.** De antes no hay con qué comprobar. Son fechas fijas, escritas en `fuentes.ts`. La de los papeles del conductor es la primera vuelta en esa base (`primera_en` en `auditor_avance`).

## En observación

La pantalla dice que las cifras están en observación hasta que el equipo revise una muestra a mano. No hay botón: se quita con un cambio de código que llena `MUESTRA_REVISADA` en `reglas.ts` con la muestra revisada. Vale solo para las reglas con las que se sacó. Con un solo «resuelto» que estaba mal, se queda.

## Medir en seco, y la muestra

`scripts/camila/auditor-en-seco.mjs` mide los últimos 30 días con las mismas funciones de la vuelta (`medir.ts`), sin guardar nada.

- El comando que lee se le da con `--leer`. Recibe una consulta de texto, ya con los valores puestos. La base que usa el guion (`soloLeer.ts`) no sabe escribir. Si un valor trae una de las palabras que el lector prohíbe, no se manda ni se disfraza: esa persona se cuenta aparte, como «no se pudo leer», y se sigue con las demás. Si falla el lector, el guion se detiene y dice en cuál consulta y con qué código, sin repetirla.
- Va una consulta detrás de otra, con un máximo por minuto: `--por-minuto`, cincuenta si no se dice.
- En la pantalla salen solo totales: los tres números con sus desgloses, desde cuándo hay historia, los siete estados, por tema y en qué condición cayó cada uno que no confirmó. También dice qué bases no cubre: lee una sola.
- El detalle, con identificadores, va al archivo de `--salida`. Si cae dentro de un repositorio, el guion se niega.
- `--muestra 20` escribe además veinte asuntos al azar, con semilla fija: siete, siete y seis de los tres grupos. Si a un grupo le faltan, se completa con los otros y se dice. También acepta cuántos de cada grupo, por ejemplo `--muestra no_resuelto=22,no_se_sabe=10`: salen esos y no se completa.
- El texto de la muestra se tapa por defecto. Una palabra se deja solo si está en la lista cerrada de vocabulario corriente (`vocabulario.ts`) y no es nombre ni apellido de ninguna cuenta de los mensajes leídos. Un número de tres cifras o más se tapa siempre. Esa lista se escribió a mano: no sale de ningún mensaje, y no se le agregan palabras copiadas de uno. El archivo no se reparte.

## Dónde vive y qué puede tocar

- Carpeta propia: `apps/servidor/src/auditor/`. No importa nada de fuera ni llama a ningún modelo.
- Lee solo las tablas de la lista. Escribe en tres suyas, desde un único archivo: `auditor_asuntos` (el estado de hoy), `auditor_historial` (cada cambio, de solo agregar) y `auditor_avance` (hasta qué mensaje leyó, en qué lugar de la tabla estaba y cuándo fue la primera vuelta).
- **Camila no lo lee.** Nada de `camila/`, de sus rutas ni de lo que ellas importan puede nombrar la carpeta, las tablas ni las rutas del auditor. Lo cuida una prueba que recorre el código. La pantalla del equipo sí lo lee.
- La evidencia se guarda como clase de señal, tabla y hora, y el tipo de papel si es uno. Nunca el texto de la persona, su nombre ni su contacto.
- Un asunto y su historial se borran con la cuenta, o si el asunto quedó dentro de otro de la misma persona. Que falten sus mensajes en esa base no lo borra: se queda como estaba.
- Si cambia una regla, sube `VERSION_REGLAS` y queda en cada fila: dos cifras de reglas distintas no se comparan.

## Cuánto trabaja

- Una vuelta por hora en el reloj, con un tope de asuntos por vuelta. El avance sube solo cuando la vuelta terminó entera; si se corta, se relee el mismo tramo.
- Si el último mensaje leído ya no está, o cambió de lugar en la tabla, se releen los últimos 30 días. Releer no crea ni cambia nada.
- Solo escribe si algo cambió. Sin cambios, cero escrituras.
- Cuánto lee una vuelta: ninguna consulta recorre una tabla entera; la única sin índice corta en la primera fila que sirve. Con los volúmenes del 27 de diciembre, el techo calculado de una vuelta llena está por debajo de 25.000 filas leídas y de 800 escritas. El repaso de 30 días se reparte en unas 7 vueltas de una hora. Es un cálculo con los planes de consulta: la cifra real se lee en el estado del reloj al servirse.
- Cada base (la central y la de cada estado) tiene su vuelta y su avance. Al mudar un estado, los asuntos van con la ficha de su persona. Que viajen también sus mensajes y sus casos es de otro cambio, y los dos funcionan por separado.
- La primera vez repasa 30 días, por partes.
- Se apaga con un ajuste del equipo. Camila no tiene herramienta para cambiarlo.

## Límites conocidos

- El tema, el reclamo y el «sigue igual» se reconocen por palabras. El acierto de estas reglas no se midió a mano todavía.
- «No puedo conectarme» puede dar también el tema «Fallo de la app», que no tiene fuente: queda en «Parcialmente resuelto». Se prefiere perder confirmaciones.
- La regla de lo que escribe después es estricta: «No, gracias» quita la confirmación por la negación, y un «Hola» suelto, porque no dice nada: los dos quedan en «Sin evidencia suficiente», sin acusar a nadie. Una frase nueva para dar las gracias no cuenta hasta que esté en la lista.
- Con dos recargas esperando a la vez no se sabe cuál reclamó, y no se acusa a nadie.
- «¿Por qué no me aprueban la licencia?» vale como reclamo para buscar el registro, pero no como queja: sin registro no da «Fallido».
- Repetir el problema sin «sigue», «aún» ni «otra vez» no cuenta como «dice que sigue igual».
- Un papel que alguien reemplazó sin que se subiera otro no dice cuándo: no se sabe.
- Lo que hoy está en contra (un bloqueo, un caso) se mira tal como está al medir.
- Una frase de saldo que no está en la lista no cuenta como reclamo, aunque lo sea.
- Un teléfono escrito en palabras («cero cuatro…») no se tapa en la muestra. Por eso el archivo no se reparte.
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
6. `despues.test.ts`: lo que escribe después de que algo quedó bien, el reclamo que toca a cada fuente, lo que sigue mal pasado su plazo y de quién depende.
7. `cuarta.test.ts`: sin respuesta, un asunto que falla, el motivo del rechazo, el reclamo de saldo, lo atendido tarde y las fechas de historia.
8. `conjunto.test.ts`: cientos de conversaciones al azar con semilla fija, con reaperturas, papeles vueltos a subir y rechazados con motivo, papeles de vehículo, tickets y casos. Medirlas nunca falla, siempre da uno de los siete estados, los tres números suman, da lo mismo medir cada hora que al final, y un «Fallido» guardado solo podría pasar a «Reabierto».
9. `sexta.test.ts`: el papel que se vuelve a subir, el error de una persona, los «no» sueltos, el «ya lo cargué», las cortesías, los dos reclamos que se escapaban y cuál papel falta.
10. `septima.test.ts`: quien insiste cada veinte horas, con y sin registro, lo que corrige a tiempo y «ayuda».
11. `octava.test.ts`: la primera vez que cuenta un problema no es un «sigue igual», y los cinco casos que decidió Gerencia.

## Lo que esta etapa no hace

No decide si una respuesta estuvo bien escrita, no aprueba lecciones y no cambia nada de lo que Camila contesta. La señal de clave cambiada queda anotada en `FILA.md`.
