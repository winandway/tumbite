# La respuesta al correo de un caso de soporte cae en su caso

Módulo: camila
Tipo: normal
Autor: sesión de casos de soporte para gerencias
Ordenó: Richard
Cita: «ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad»
Commit: aa25ca5dfd4

## Qué se cambia

Todos los países; arranca en Venezuela. Dos commits: 229524e6628 (el flujo de casos) y aa25ca5dfd4 (lo que el dueño devolvió en su primera revisión). Del módulo se tocan dos archivos, veintitrés líneas.

En `apps/servidor/src/camila/correoEntrante.ts`, un gancho de veinte líneas: si el correo que entra es la respuesta de una gerencia a su caso de soporte (la dirección `support+s…` o su número entre corchetes en el asunto), lo recibe `casosSoporte/entrada.ts`, cae en ese caso y se contesta con la capa pública del caso. Va DESPUÉS del filtro de rebotes y automáticos, del correo repetido y del tope diario del correo de Camila, y suma en sus cuentas del día. Le pasa los adjuntos. Si no es de un caso, el correo sigue por el camino de siempre, sin ningún cambio.

En `apps/servidor/src/correo.ts`, una letra: la dirección de respuesta `support+s…@divoox.com` pasa a estar entre las que el dominio recibe, junto a las de conversación de Camila y las de candidatos.

Lo que el dueño devolvió, ya corregido en aa25ca5dfd4 (fuera del módulo, en `casosSoporte/entrada.ts`, `casos.ts` y `adjuntos.ts`), cada pieza con su prueba vista en rojo:

- Freno propio por caso. Quien no es la persona del caso (otra dirección, o un correo sin autenticar) solo deja su texto anotado: no mueve el caso, no lo reabre, no abre uno nuevo y nadie recibe respuesta; tres al día. La persona del caso: diez correos por hora y treinta al día; pasado eso el correo se desvía al buzón del equipo. Camila contesta como mucho tres veces en diez minutos por caso.
- Una fila de correos a un caso cerrado hace más de siete días abre un solo caso nuevo, no uno por correo.
- Las capturas se guardan con el caso (hasta tres imágenes de verdad por correo, con el tope diario de capturas de soporte). Camila le dice a la gerencia que quedaron, y si un archivo no se pudo guardar también se lo dice. Se ven solo con sesión.
- El número se lee en cualquier corchete del asunto.

No cambia lo que Camila dice en sus conversaciones, ni a quién le escribe, ni sus topes, ni el modelo. El módulo nuevo vive fuera, en `apps/servidor/src/casosSoporte/`, y de Camila solo importa funciones ya existentes, sin tocarlas. Candado C-CASOS-SOPORTE.

## Por qué

Se perdió el hilo de dos casos de Valencia que trajo una Gerente de Operaciones: una recarga con monto distinto y un retiro con la cédula mal guardada. Richard ordenó un flujo completo de casos para las gerencias. Sin este gancho, la respuesta de un Gerente al correo de su caso abriría una conversación suelta de Camila, sin número y sin su historia: justo el hilo perdido que se quiere acabar.

## Riesgo y consecuencias

Si el gancho lanzara un error, ese correo no se atendería y el Worker de correo lo desviaría al buzón del equipo. Un correo que no es de un caso cuesta, como mucho, una lectura por índice único cuando trae un número de caso entre corchetes en el asunto, y ninguna si no lo trae. Por el asunto solo entra quien pidió el caso y con el correo autenticado. Un extraño que consiga la dirección del caso puede dejar hasta tres notas al día, marcadas como escritas desde otra dirección; no lee nada, no mueve nada y no hace salir ningún correo. Estos correos sí pasan por el tope diario del correo de Camila, pero no por sus topes por persona: llevan los suyos por caso. No toca dinero.

## Cómo se vuelve atrás

Revertir los dos commits, o quitar solo el gancho de `correoEntrante.ts`: las respuestas volverían a entrar como conversación normal de Camila. Un minuto. Las tablas nuevas pueden quedarse: nada más las lee.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la respuesta de la gerencia cae en su caso y se contesta solo a ella; un extraño no lee nada y un correo normal con corchetes sigue a Camila.
Qué puede romper: el gancho sale antes de los topes de Camila y bota los adjuntos; en una sonda, 25 correos seguidos produjeron 25 respuestas y la captura no se guardó.
¿Puede esperar a la 1.0?: No, pero DEVUELTO y sin firma: no entra hasta corregir lo de abajo.

Devuelto el 25 de diciembre. Las 83 pruebas de correo, casos y candidatos pasan, pero no cubren estos fallos:

1. Sin freno en la entrada de casos (`casosSoporte/entrada.ts`, `recibirCorreoDeCaso`). No hay tope por caso, por persona, por día ni de ráfaga. Un autorespondedor sin cabeceras, o cualquiera que tenga la dirección `support+s…`, hace salir un correo a la gerencia por cada mensaje y gasta el cupo de correo. Además, por lectura del código (`casosSoporte/casos.ts`, `entradaDeGerente`), cada correo a un caso cerrado hace más de siete días abre otro caso nuevo.
2. Adjuntos perdidos en silencio (`camila/correoEntrante.ts`, el gancho). No pasa `d.adjuntos`; responde «atendido», así que el correo tampoco va al buzón del equipo. La captura que se le pide a la gerencia desaparece y Camila contesta que la anotó.

Cada arreglo necesita su prueba vista en rojo.
