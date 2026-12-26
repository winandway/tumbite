# Camila: atender con la cuenta delante por WhatsApp, correo y web, sin pedir permiso de IA

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-sin-permiso-26dic)
Ordenó: Richard
Cita: «Elimina esa … de firma, de acepta, no acepta… Esto no es un permiso que se le pide a la gente. Esto es obligatorio… quita esa … de regla. Pensé que ya lo habías hecho.» y «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (escritas por Richard en el chat de control de Gerencia el 26 dic 2026, la segunda hacia las 04:29 UTC; las transmitió Gerencia textuales). Este papel cubre solo la parte de quitar el permiso de IA.
Commit:

## Qué se cambia

Todos los países. Candado C-CAMILA-SOPORTE-SIN-PERMISO.

- Por WhatsApp, por correo y en el chat de la web, Camila contesta con el modelo y con la cuenta de quien está identificado, haya contestado lo que haya contestado sobre la IA. Identificado quiere decir: celular de WhatsApp confirmado, correo confirmado, sesión abierta, o correo confirmado en el chat de la web con el código de seis números. Ese código llega al buzón de la persona, así que prueba que lo controla, aunque la cuenta no lo hubiera confirmado antes. El correo que una cuenta tenía antes ya no la abre (hueco que se cerró aquí).
- Dentro de las apps no cambia nada: el permiso explícito sigue, y lo escrito ahí sin permiso no sale al proveedor desde ningún canal. No hay que compilar apps.
- Se cierra un fallo de privacidad: el WhatsApp se unía a la cuenta por un celular sin confirmar. Ahora se comprueba en cada mensaje; con dos cuentas confirmadas gana la confirmación más reciente, y a la otra se llega pidiéndola (lo escribe el código, no el modelo).
- A quien escribe por WhatsApp sin celular confirmado se le dice una vez cómo confirmarlo, con el mismo texto haya o no una cuenta con ese número.
- Quien POR SU CUENTA pide que no se usen sus datos con IA: caso con número, lo atiende el equipo y su cuenta queda marcada hasta que el equipo la quite en el panel. No se ofrece ni se pregunta (decisión de control, 26 dic 2026). Usa la columna `camila_personas.humano_hasta`, que ya existía. Archivo nuevo `camila/atencionPersonas.ts`.
- El pedido vale por cualquier camino (chat, WhatsApp, correo, ticket nuevo, respuesta en un ticket ya contestado, formularios sin sesión) y para la persona entera: sus otras cuentas con el mismo celular confirmado, su correo y lo que pidió en la web antes de entrar. El equipo también puede poner la marca a mano: ruta nueva `POST /datos/admin/camila/hilos/:persona/solo-personas`, con el permiso de responder y el alcance por ciudad de las demás. Archivo nuevo `camila/pedidoSinIa.ts`. Tocan archivos de fuera del módulo: `rutas/tickets.ts`, `whatsappEntrante.ts` y `packages/compartido/src/rutasAdmin.ts`.
- Ninguna lectura automática entrega lo de quien pidió que no se usen sus datos con IA (decisión de control): las cuatro puertas con llave y la segunda revisión lo apartan, y una prueba recorre todas las rutas y los guiones. Toca `rutas/gerente.ts`, `rutas/camilaFallos.ts` y `consultaRevision.ts`.
- La puerta de los casos de las gerencias (`rutas/casosSoporte.ts`, que llegó con main y no es de un módulo congelado) sigue la misma regla: aparta los casos de quien tiene la marca y no le escribe. De este módulo toca `camila/correoEntrante.ts` (el pedido vale también si el correo cae en un caso de gerencia) y `camila/atencionPersonas.ts` (el aviso del 409, ahora compartido).
- Lo escrito DENTRO de una app sin el permiso de la app no sale por ninguna puerta con llave ni se contesta desde ellas (condición del auditor de tiendas, Apple 5.1.2(i)). Archivo nuevo `camila/escritoEnLaApp.ts`, con la regla de cada cosa: mensajes, tickets, casos de Flex, reportes de fallo y casos de gerencia. Se usa en `rutas/gerente.ts`, `rutas/camilaFallos.ts`, `casosSoporte/soloPersonas.ts` y `rutas/casosSoporte.ts`; en este módulo, además, `memoria.ts` exporta una lista que ya tenía. El formulario de contacto anota ahora si se abrió dentro de una app (`rutas/tickets.ts`). El equipo lo sigue viendo todo en el panel.
- Octava vuelta, fuera del módulo (`casosSoporte/`, `rutas/casosSoporte.ts`, la pantalla «Casos»): la marca de la app va en el caso donde cae el texto, y el equipo puede ponerla a mano en los casos de antes. De este módulo solo cambia una prueba (`camila/lecturasConLlave.test.ts`, con el reloj fijo).
- La consulta que busca todas las fichas de una persona (`consultaRevision.ts`, la usa `camila/atencionPersonas.ts`) se reescribió sin cambiar lo que da: el SQLite de la nube la rechazaba por abrir más de cien mesas (C-MESAS-CTE).
- Tampoco se le contesta por una puerta con llave: `/datos/gerente/tickets/:id/responder` y `/datos/gerente/camila/hilos/:persona/responder` responden 409 antes de guardar o mandar nada.
- Aparte, un hueco de permisos de antes: `POST /datos/admin/camila/casos/:id/cerrar` no miraba la ciudad de quien cierra. Ahora da 404 fuera de su alcance.
- El pedido vale también si el mensaje pasa el tope del día, por WhatsApp y por correo. Al quitar la marca se cierra el caso de ese pedido y se limpia la ficha del navegador donde lo pidió.
- **Quién procesa qué** (solo en este papel; los textos públicos no llevan marcas): Camila contesta con el proveedor que tiene configurado el servidor, DeepSeek (`MODELOS_CAMILA`, `deepseek-flash`, llave `DEEPSEEK_API_KEY`). La segunda revisión de Gerencia (`scripts/camila/segunda-revision.mjs`) la hace el asistente de Gerencia, que es Claude, de Anthropic; el guion no llama a ningún modelo, solo le muestra los casos.
- Los análisis de fondo (`problemas.ts`, `inteligencia.ts`) dejan de mirar el «no» guardado; quedan fuera esa marca y lo escrito en las apps sin su permiso (decisión de control). No se toca la verificación de documentos.
- Un comercio que pregunta por su cuenta recibe el estado de su tienda. Una pausa por papeles sin pedido abierto abre un caso.
- Tres datos los escribe el código y no van al proveedor (condición del dueño del módulo, adoptada por Gerencia): dónde va su viaje en curso, qué documento le falta o se le pidió de nuevo, y si su cuenta está activa o en pausa. Archivo nuevo `camila/datoDeSuCuenta.ts`.
- También dejan de mirar el permiso: la retoma de casos, la respuesta del equipo, la categoría de los casos abiertos en la web y la segunda revisión de Gerencia (`consultaRevision.ts` y `segundaRevision.ts`, fuera del módulo). `whatsappEntrante.ts` (fuera del módulo): la palabra BAJA vale para toda cuenta con ese número, esté o no confirmado.
- `POST /datos/camila/permiso-ia` desde la web contesta bien y no guarda nada; desde la app, igual que antes.
- No hay tabla, columna ni índice nuevo, ni llamadas nuevas al modelo.
- Pruebas: de las 99 de `sinPermisoWhatsappCorreo.test.ts` (casos contados uno por uno), 28 se conservan iguales, 71 se reescriben (afirmaban la regla que Richard revocó, o su comprobación dependía de ella) y ninguna se retira; hoy son 105. Fuera de ese archivo se reescriben 2 de `chatWebSinMuro`, 2 de `permisoIaChat`, 1 de `correoEntrante`, 1 de `ticketsCamila` y 1 de `whatsappEntrante`, y en `segundaRevision` los 2 casos «con un “no” no sale» pasan a afirmar que sí sale. Dos juegos de datos de prueba (`whatsappEntrante`, `gerenteContacto`) ahora confirman el celular. Prueba nueva: `soporteSinPermiso.test.ts`, 53 casos, y `atencionPersonas.test.ts`, 152 casos, y `lecturasConLlave.test.ts`, 12 casos, vistas en rojo freno por freno (detalle en el candado). En la segunda vuelta se reescriben además 4 de `inteligencia` y 1 de `problemas`, que afirmaban que un «no» guardado sacaba a la persona del análisis o usaban un permiso de la app sin versión. Ninguna se saltó.

## Por qué

En una semana, de 211 personas con cuenta que escribieron por WhatsApp o correo, a 121 se les contestó sin ver su cuenta. Quien pregunta por su viaje o por su documento recibía una respuesta general. Richard ya lo había ordenado el 23 dic y quedó a medias.

## Riesgo y consecuencias

- **Tiendas:** el dictamen del auditor de tiendas del 23 dic puso como condición que los datos de la cuenta fueran al proveedor por WhatsApp y correo solo con el permiso vigente dado en la app (Apple 5.1.2(i)). Este cambio la retira por orden de Richard. Son canales de fuera de la app, pero la cuenta se crea en la app: si Apple lo mira así, puede pedir explicaciones. La política de privacidad lo dice con todas las letras.
- También alcanza a quien ya había dicho que no, y a quien la política anterior le decía otra cosa. No se le avisa aparte.
- Quien no tiene su celular confirmado deja de ver su cuenta por WhatsApp hasta confirmarlo en la app, tampoco manda documentos por ahí, y no se le escribe a ese número (la bienvenida le llega por la app o por correo). En la última semana fueron 12 de 210 personas con cuenta. Hay 7 números confirmados en dos cuentas: abren la más reciente. Si una línea cambió de dueño y la cuenta del dueño anterior sigue con ese número confirmado, el dueño nuevo que pida «la otra cuenta» solo se entera de que existe, de si está activa o en pausa y de qué papel le falta, por su nombre genérico (decisión de control): nunca una dirección, un viaje ni un motivo.
- La decisión de control decía pedirle «confirmar el celular en esa cuenta». Ese paso no existe para una cuenta que ya lo tiene confirmado, así que Camila le pide lo que sí prueba que es suya: entrar con esa cuenta y escribir desde el chat.
- Quien escriba el correo de otra persona en un formulario puede dejarla atendida solo por personas. No revela nada y el equipo lo quita, pero deja de contestarle Camila.
- Quitar la marca la quita de todas las fichas de esa persona, también si el celular que comparten es una línea que cambió de dueño.
- El asistente de Gerencia deja de ver y de contestar lo que se escribe dentro de las apps sin permiso: si nadie mira el panel a diario, esas personas se quedan sin respuesta. Los tickets de antes que no dicen de dónde vinieron también quedan para el panel.
- Gerencia ya no puede contestarle por sus puertas a quien tiene la marca (409, «pidió ser atendida por el equipo»): lo suyo espera a una persona en el panel. Cerrar un caso sin escribirle sí se puede.
- **Regla del equipo** (decisión de control, 26 dic 2026): el código no puede impedir una consulta escrita a mano sobre la base. Por eso nadie, ni una persona ni un asistente, le pasa a una IA conversaciones, casos o tickets de alguien con la marca sacados así. Está también en la ayuda interna del panel.
- **Antes de mandar cualquier app a Apple** (pendiente, del auditor): en el iPhone, la página de la web abierta dentro de la app muestra la línea «Al enviar, la inteligencia artificial… procesa», pero sin permiso el servidor no manda nada, y ahí no hay cómo darlo. No se arregla en este cambio.
- La petición de no usar IA se reconoce en español y en inglés; en chino y en audios no: la marca la pone el equipo.
- El dato que escribe el código contesta solo ese tema: si un correo trae además otra pregunta y el modelo pidió el dato, la otra no va en esa respuesta.
- Más gasto de modelo por mensaje (ahora lleva la ficha), dentro del mismo tope diario. No toca dinero, saldos ni cobros.

## Cómo se vuelve atrás

Se revierte el cambio en un tren. No hay nada que deshacer en la base: los permisos guardados no se tocaron. Al revertir vuelve también la política anterior, que está en el papel del módulo web.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: por WhatsApp, correo y web se atiende a cada persona con su cuenta delante, solo si el canal prueba que es ella; quien pide que no se usen sus datos con IA queda con el equipo, con caso y número; y se cierra la unión de un WhatsApp a una cuenta por un celular sin confirmar.
Qué puede romper: quien no confirmó su celular deja de ver su cuenta por WhatsApp; el pedido de no usar IA se reconoce por frases en español e inglés y puede escaparse una o marcar de más, que el equipo corrige en el panel; en chino y audios no se detecta; lo escrito dentro de las apps sin permiso ya no sale por las puertas con llave, así que si nadie mira el panel queda sin contestar, también los tickets que no dicen de dónde vinieron; lo escrito en «Mis casos» desde la app antes de este cambio sigue saliendo hasta que el equipo lo marque; y queda el riesgo de tiendas anotado en este papel.
¿Puede esperar a la 1.0?: No. Es orden de Richard y corrige un fallo de privacidad que está en producción.
