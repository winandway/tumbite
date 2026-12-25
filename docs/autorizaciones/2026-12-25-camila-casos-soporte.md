# La respuesta al correo de un caso de soporte cae en su caso

Módulo: camila
Tipo: normal
Autor: sesión de casos de soporte para gerencias
Ordenó: Richard
Cita: «ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad»
Commit: 90e0bc440e8

## Qué se cambia

Todos los países; arranca en Venezuela. Dos archivos del módulo, diecisiete líneas en total.

En `apps/servidor/src/camila/correoEntrante.ts`, un gancho de catorce líneas justo después del de los candidatos a Gerente: si el correo que entra es la respuesta de una gerencia a su caso de soporte (la dirección `support+s…` o su número entre corchetes en el asunto), lo recibe `casosSoporte/entrada.ts`, cae en ese caso y se contesta con la capa pública del caso. Si no es de un caso, devuelve falso y el correo sigue por el camino de siempre, sin ningún cambio.

En `apps/servidor/src/correo.ts`, una letra: la dirección de respuesta `support+s…@divoox.com` pasa a estar entre las que el dominio recibe, junto a las de conversación de Camila y las de candidatos.

No cambia lo que Camila dice, ni a quién le escribe, ni sus topes, ni el modelo. El módulo nuevo vive fuera, en `apps/servidor/src/casosSoporte/`, y de Camila solo importa funciones puras de `camila/problemas.ts` y `camila/conocimiento.ts`, sin tocarlas. Candado C-CASOS-SOPORTE.

## Por qué

Se perdió el hilo de dos casos de Valencia que trajo una Gerente de Operaciones: una recarga con monto distinto y un retiro con la cédula mal guardada. Richard ordenó un flujo completo de casos para las gerencias. Sin este gancho, la respuesta de un Gerente al correo de su caso abriría una conversación suelta de Camila, sin número y sin su historia: justo el hilo perdido que se quiere acabar.

## Riesgo y consecuencias

El gancho corre antes de que Camila tome el correo. Si tuviera un fallo que lanzara un error, ese correo no se atendería y el Worker de correo lo desviaría al buzón del equipo. Un correo que no es de un caso cuesta, como mucho, una lectura por índice único cuando trae algo entre corchetes en el asunto, y ninguna si no trae nada. Por el asunto solo entra quien pidió el caso y con el correo autenticado; a un extraño que copie el número no se le contesta nada del caso. No toca dinero. Las pruebas de la entrada de correo de Camila siguen en verde.

## Cómo se vuelve atrás

Revertir el commit 90e0bc440e8, o quitar solo el gancho de `correoEntrante.ts`: las respuestas volverían a entrar como conversación normal de Camila. Un minuto. Las tablas nuevas pueden quedarse: nada más las lee.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
