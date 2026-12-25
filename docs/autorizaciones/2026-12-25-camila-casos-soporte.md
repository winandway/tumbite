# La respuesta al correo de un caso de soporte cae en su caso

Módulo: camila
Tipo: normal
Autor: sesión de casos de soporte para gerencias
Ordenó: Richard
Cita: «ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad»
Commit: 1a64080113c

## Qué se cambia

Todos los países; arranca en Venezuela. Cuatro commits: 229524e6628 (el flujo de casos), aa25ca5dfd4 (lo que el dueño devolvió en su primera revisión) y c3a88b6a65d (lo de la segunda) y 1a64080113c (lo de la tercera). Del módulo se tocan dos archivos, unas treinta líneas.

En `apps/servidor/src/camila/correoEntrante.ts`, un gancho de veinte líneas: si el correo que entra es la respuesta de una gerencia a su caso de soporte (la dirección `support+s…` o su número entre corchetes en el asunto), lo recibe `casosSoporte/entrada.ts`, cae en ese caso y se contesta con la capa pública del caso. Va DESPUÉS del filtro de rebotes y automáticos, del correo repetido y del tope diario del correo de Camila, y suma en sus cuentas del día. Le pasa los adjuntos. Si no es de un caso, el correo sigue por el camino de siempre, sin ningún cambio.

En `apps/servidor/src/correo.ts`, una letra: la dirección de respuesta `support+s…@divoox.com` pasa a estar entre las que el dominio recibe, junto a las de conversación de Camila y las de candidatos.

Lo que el dueño devolvió, ya corregido en aa25ca5dfd4 (fuera del módulo, en `casosSoporte/entrada.ts`, `casos.ts` y `adjuntos.ts`), cada pieza con su prueba vista en rojo:

- Freno propio por caso. Quien no es la persona del caso (otra dirección, o un correo sin autenticar) solo deja su texto anotado: no mueve el caso, no lo reabre, no abre uno nuevo y nadie recibe respuesta; tres al día. La persona del caso: diez correos por hora y treinta al día; pasado eso el correo se desvía al buzón del equipo. Camila contesta como mucho tres veces en diez minutos por caso.
- Una fila de correos a un caso cerrado hace más de siete días abre un solo caso nuevo, no uno por correo.
- Las capturas se guardan con el caso (hasta dos imágenes de verdad por correo, que es lo que reenvía el Worker de correo; con el tope diario de capturas de soporte). Se ven solo con sesión.
- El número se lee en cualquier corchete del asunto.

Lo que el dueño devolvió en su segunda revisión, corregido en el commit de arriba, cada pieza con su prueba vista en rojo:

1. La dirección de quien no es la persona del caso va en una columna aparte (`casos_soporte_publico.desde_otra`), no al final del texto: un texto largo ya no la tapa, y el tope de tres al día cuenta por esa columna. El texto del correo se recorta antes de sumarle cualquier aviso. Las notas ajenas no gastan el tope de la gerencia.
2. Las capturas se guardan antes de armar la respuesta. Camila solo dice «quedó guardada» de lo que quedó; si no quedó (tope del día agotado, fallo del almacén), dice que no quedó y el correo se desvía al buzón del equipo.
3. Un correo desde otra dirección queda anotado en el caso y además se desvía siempre al buzón del equipo (`atendido: false`, motivo `caso_soporte_equipo`): si era la gerencia desde otro correo suyo, una persona lo ve.
4. El Worker de correo sigue reenviando dos imágenes, y ahora cuenta lo que no reenvía (`adjuntosOmitidos`: un PDF, una tercera imagen). Con ese dato el servidor le dice a la gerencia que ese archivo no quedó y desvía el correo al equipo, que lo recibe completo. Papel y guías dicen dos imágenes.

Menores: la cadena de casos se sigue hasta el último (un correo al caso viejo reabre el caso nuevo si también se cerró, no abre otro); las capturas de los casos se borran cuando la cuenta afectada se borra; los topes se leen y después se escribe (dos entregas a la vez pueden pasarse por una: es freno de gasto, queda escrito en `entrada.ts`).

Lo de la tercera revisión, corregido en el commit de arriba:

- El Worker ya no cuenta el logo de una firma (una imagen chica) como archivo omitido: solo lo que alguien mandó de verdad y no viajó.
- La consola de las sesiones (`scripts/casos/caso.mjs ver`) marca la nota que vino de otra dirección.
- Las notas ajenas no gastan el tope de la gerencia (cada quien cuenta por su lado). Con prueba: tres ajenas y después diez correos de la gerencia, los diez entran.
- La reentrega de un mismo correo responde lo mismo que la primera vez: si había que desviarlo al equipo, se desvía.
- Si el desvío al buzón del equipo falla en un correo de caso, el Worker rechaza el correo (el remitente se entera), igual que con los demás fallos nuestros.

Del módulo se tocan ahora, además: en `camila/correoEntrante.ts`, el dato `adjuntosOmitidos` y el motivo `caso_soporte_equipo`.

No cambia lo que Camila dice en sus conversaciones, ni a quién le escribe, ni sus topes, ni el modelo. El módulo nuevo vive fuera, en `apps/servidor/src/casosSoporte/`, y de Camila solo importa funciones ya existentes, sin tocarlas. Candado C-CASOS-SOPORTE.

## Por qué

Se perdió el hilo de dos casos de Valencia que trajo una Gerente de Operaciones: una recarga con monto distinto y un retiro con la cédula mal guardada. Richard ordenó un flujo completo de casos para las gerencias. Sin este gancho, la respuesta de un Gerente al correo de su caso abriría una conversación suelta de Camila, sin número y sin su historia: justo el hilo perdido que se quiere acabar.

## Riesgo y consecuencias

Si el gancho lanzara un error, ese correo no se atendería y el Worker de correo lo desviaría al buzón del equipo. Un correo que no es de un caso cuesta, como mucho, una lectura por índice único cuando trae un número de caso entre corchetes en el asunto, y ninguna si no lo trae. Por el asunto solo entra quien pidió el caso y con el correo autenticado. Un extraño que consiga la dirección del caso puede dejar hasta tres notas al día, marcadas como escritas desde otra dirección; no lee nada, no mueve nada y no hace salir ningún correo. Estos correos sí pasan por el tope diario del correo de Camila, pero no por sus topes por persona: llevan los suyos por caso. No toca dinero.

## Cómo se vuelve atrás

Revertir los cuatro commits, o quitar solo el gancho de `correoEntrante.ts`: las respuestas volverían a entrar como conversación normal de Camila. Un minuto. Las tablas nuevas pueden quedarse: nada más las lee.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la respuesta de la gerencia cae en su caso; los cuatro fallos anteriores quedaron cerrados (ajeno marcado y frenado, captura sin falso «quedó guardada», otra dirección al equipo, PDF avisado).
Qué puede romper: Camila le dice a la gerencia que un archivo no quedó cuando solo era el logo de su firma, y la consola de las sesiones muestra lo de un extraño como dicho por la gerencia.
¿Puede esperar a la 1.0?: No, pero DEVUELTO y sin firma: faltan los dos arreglos de abajo.

Tercera devolución, 25 de diciembre, sobre c3a88b6a65d. Pasan 90 pruebas del servidor y 8 del Worker, en serie. Sondas ya borradas.

1. El logo de una firma cuenta como archivo perdido (`apps/tiempo-real/src/correoEntrante.ts`, `omitidos`, línea 130). El Worker descarta las imágenes pequeñas porque son logos, pero las suma en `adjuntosOmitidos`. Comprobado: un correo con un logo de firma sale con cero adjuntos y uno omitido. La gerencia recibe «no quedó guardado» sin haber mandado nada y el correo se desvía al equipo.
2. `scripts/casos/caso.mjs`, función `nota` (líneas 163 a 173), no muestra `desde_otra`. Las sesiones leen los casos con ese guion: lo que escribe un extraño sale rotulado «gerente», sin marca. Antes la marca iba dentro del texto. Por lectura del código.

Menores, no frenan:

- Las notas ajenas todavía gastan el tope de la gerencia: tras tres ajenas, de diez correos suyos entraron siete. Este papel y el candado dicen que no (`casosSoporte/entrada.ts`, líneas 100 y 101).
- La reentrega de un mismo correo responde «atendido» aunque la primera pidiera desviarlo (`entrada.ts`, línea 96). Si el Worker reintenta por demora, el equipo no lo recibe.
- Si falla el envío al buzón del equipo, `caso_soporte_equipo` no rechaza el correo (`correoEntrante.ts` del Worker, línea 226).

Cada arreglo necesita su prueba vista en rojo.
