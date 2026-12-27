# Camila: contestar en Divoox Driver para Android sin pedir permiso de IA

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-android-sin-permiso-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (26 dic 2026, hacia las 04:29 UTC); y «autorizo romper el congelamiento de web y de camila para quitar el país y la tecnología de la línea del chat de ayuda» (26 dic 2026, hacia las 15:17 UTC); y «ese botón nosotros tenemos que quitarlo porque simplemente la persona pide el soporte y ya. Quien le va a atender, le va a atender. Lo importante es darle la respuesta. Estamos enfocados en dar la respuesta, no quien le atiende» (26 dic 2026). Escritas por Richard; las transmitió Gerencia textuales.
Commit: 3c6f8f82e52bab61a0a95e3416dd9430f9c4b19c, 4a3ba0ced65e23ce4fe49e93d7f0f462fb75b6e0, 833893766573478dfce1550b30bfc471d289cfc6, 2344d2f1fa8c7410a06d454582b9efeacee06106, 733b5b90e23e1bd10ee30b4fe3bb1b24581b614e, 4925d7859ced07513dcd983a08f2ed74ed516025, e4eb74b261ab38b7302394a17d94e281d9156cb2, 45156f589702208d9b301660602bd6de52f3d3f1, 3bb66d9dcee45172568e1fa19a68568e67a1d5ac

## Qué se cambia

Todos los países. Candados C-CAMILA-ANDROID-SIN-PERMISO y C-IA-SIN-PAIS-NI-PROVEEDOR.

- Un mensaje de Driver para Android que llega con la marca de la línea de hoy se contesta con el modelo y con la cuenta delante. La marca se guarda con ese mensaje, en una columna que ya existía (`camila_mensajes.herramienta`). Sin marca, con otra versión o desde un iPhone, no cambia nada: corte antes del modelo y una persona.
- De lo escrito en la app sin permiso sale solo lo que lleva la marca, mensaje por mensaje. La misma regla en el historial, los reportes, la retoma, la segunda revisión, las puertas con llave y el análisis de fondo (`memoria.ts`, `escritoEnLaApp.ts`, `fallos.ts`, `problemas.ts`, `inteligencia.ts`, `retomarCasos.ts`; fuera del módulo, `consultaRevision.ts` y `segundaRevision.ts`).
- Un «no» guardado de antes (el del chat o el del aviso viejo del registro) ya no deja a la persona sin respuesta en Android: se le contesta lo que envíe con la línea a la vista. Es lógica de lectura; no se escribe en la base. Lo escrito sin la línea sigue sin salir. En el iPhone el «no» corta como siempre, y el de las fotos no se toca.
- Fuera el botón «Prefiero que me atienda una persona» de Driver, y con él todo lo que `4a3ba0ced65` había agregado: marca, caso propio, correo diario y el botón del panel para quitar el «no». `2344d2f1fa8` devuelve esos archivos a como están en main. Pedir una persona con palabras, contestar la verdad a quien pregunta si habla con una máquina y la marca de quien pide que no se usen sus datos con IA quedan igual que en main.
- Quien tiene un «no» de la app ve en Android una línea de aviso arriba del chat hasta su primer envío, sin nada que tocar. Ese envío lleva una marca propia; sin ella sigue con personas. La constancia es esa marca en el mensaje. Al cargar el chat, el servidor hace una lectura más, solo para esas personas.
- «No usen mis datos» y «Don’t use my data», las frases que propone ese aviso, valen solas como pedido de que no se usen sus datos con IA, por cualquier canal (`atencionPersonas.ts`). También las que dicen lo mismo («No quiero que usen mis datos», “Stop using my data”); no, lo que la persona cuenta de sí misma (“I don’t use my data”).
- Fuera del módulo: en Driver para Android, una línea junto al botón que envía cada foto de verificación dice que la revisa un proveedor externo (C-LINEA-FOTO-PROVEEDOR). No toca a Camila.
- El permiso de las fotos de los papeles y el del chat van aparte en Android (`rutas/verificacionConductor.ts`, fuera del módulo). El «no» de antes se conserva para el iPhone.
- Arreglo aparte, de antes: un caso abierto por algo escrito en la app que Camila no puede leer ya no se cierra porque ella conteste otra cosa.
- Sin tabla, columna ni índice nuevo, sin llamadas nuevas al modelo por mensaje y sin escrituras nuevas por mensaje.

## Por qué

En Android la persona escribía a la ayuda y no le contestaba nadie hasta que el equipo abría el panel.

Quitar el botón y contestar también a quien había dicho «no» es la orden de Richard de arriba: lo importante es dar la respuesta.

## Riesgo y consecuencias

- Quien dijo «no» en Android pasa a tener procesados por el proveedor los mensajes que envíe con el aviso y la línea a la vista, sin contestar otra pregunta.
- La línea no cambia una palabra sin subir su versión.
- En Driver ya no hay un botón para apagar a Camila. Quien no quiere que se usen sus datos con IA lo pide con sus palabras, y se reconoce solo en español y en inglés escritos.
- La cabecera que dice la plataforma la manda la app y se puede inventar: quien lo haga solo abre sus propios mensajes.
- Más gasto de modelo, dentro del mismo tope diario. No toca dinero, saldos ni cobros.

## Cómo se vuelve atrás

Se revierte en un tren y vuelve el corte de antes: los mensajes marcados dejan de salir. No hay nada que deshacer en la base. La versión de la app que manda la marca sigue funcionando; la atendería una persona, así que la línea diría algo que ya no pasa: habría que quitarla en la versión siguiente.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: en Driver para Android la persona recibe respuesta sin aceptar nada antes; quien había dicho «no» ve primero un aviso de una línea y puede negarse con «No usen mis datos» o frases parecidas, que se reconocen antes de llamar al proveedor.
Qué puede romper: a quien había dicho «no» se le procesa lo que envíe con el aviso a la vista; la frase con otras palabras detrás no se reconoce; contar que no usó los datos del celular puede dejar a alguien solo con personas; más gasto de modelo dentro del tope diario; la versión publicada de Driver sigue pidiendo permiso hasta que salga la nueva; y la punta todavía no tiene pruebas en verde en la nube ni prueba en un Android real.
¿Puede esperar a la 1.0?: No. Es orden de Richard.
