# Camila: contestar en Divoox Driver para Android sin pedir permiso de IA

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-android-sin-permiso-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (26 dic 2026, hacia las 04:29 UTC); y «autorizo romper el congelamiento de web y de camila para quitar el país y la tecnología de la línea del chat de ayuda» (26 dic 2026, hacia las 15:17 UTC). Escritas por Richard; las transmitió Gerencia textuales.
Commit: 3c6f8f82e52bab61a0a95e3416dd9430f9c4b19c, 4a3ba0ced65e23ce4fe49e93d7f0f462fb75b6e0, 833893766573478dfce1550b30bfc471d289cfc6

## Qué se cambia

Todos los países. Candados C-CAMILA-ANDROID-SIN-PERMISO y C-IA-SIN-PAIS-NI-PROVEEDOR.

- Un mensaje de Driver para Android que llega con la marca de la línea de hoy se contesta con el modelo y con la cuenta delante. La marca se guarda con ese mensaje, en una columna que ya existía (`camila_mensajes.herramienta`). Sin marca, con otra versión, desde un iPhone o con un «no» guardado, no cambia nada: corte antes del modelo y una persona.
- De lo escrito en la app sin permiso sale solo lo que lleva la marca, mensaje por mensaje. La misma regla en el historial, los reportes, la retoma, la segunda revisión, las puertas con llave y el análisis de fondo (`memoria.ts`, `escritoEnLaApp.ts`, `fallos.ts`, `problemas.ts`, `inteligencia.ts`, `retomarCasos.ts`; fuera del módulo, `consultaRevision.ts` y `segundaRevision.ts`).
- «Prefiero que me atienda una persona» activa la marca «solo personas» en la web y en Driver. Antes abría un caso y Camila seguía contestando. Abre siempre su propio caso con número, que suena en la campana, y quien espera sale en el correo diario del equipo hasta que le contesten.
- Botón del equipo en la conversación del panel para quitar el «no» de la app cuando la persona lo pide: con confirmación, solo de su ciudad y con bitácora. No guarda un «sí».
- El permiso de las fotos de los papeles y el del chat van aparte en Android (`rutas/verificacionConductor.ts`, fuera del módulo). El «no» de antes se conserva para el chat.
- Arreglo aparte, de antes: un caso abierto por algo escrito en la app que Camila no puede leer ya no se cierra porque ella conteste otra cosa.
- El 409 de «Devolver a Camila» dice «pidió que la atiendan personas», porque la marca ya no la pone solo quien habló de la IA.
- Sin tabla, columna ni índice nuevo, sin llamadas nuevas al modelo por mensaje y sin escrituras nuevas por mensaje.

## Por qué

En Android la persona escribía a la ayuda y no le contestaba nadie hasta que el equipo abría el panel. Google no exige aceptar o rechazar para este uso si ve antes de enviar qué sale, a quién y para qué.

La segunda parte la decidió Gerencia el 26 dic 2026 (no es cita de Richard): pedir una persona no puede depender de que alguien mire el panel, y quien dijo «no» necesita una forma de cambiarlo.

## Riesgo y consecuencias

- **Tiendas:** falta el dictamen final del auditor, con la app compilada y sus capturas, y la ficha de Seguridad de los datos de Google Play. La línea no cambia una palabra sin su visto bueno.
- **Quien toca «Prefiero que me atienda una persona» queda solo con personas en todos sus canales** hasta que el equipo quite la marca. Va a haber más casos para el equipo. Suenan en la campana y salen en el correo diario, pero los tiene que contestar una persona.
- Quien dijo «no» al chat en Android no lo cambia en la app nueva: se lo pide a soporte. Si el equipo lo quita sin que lo pida, sus mensajes nuevos de Android salen al proveedor: por eso confirma y queda anotado quién fue.
- Una persona puede tener dos casos abiertos a la vez: el de su tema y el del botón.
- La cabecera que dice la plataforma la manda la app y se puede inventar: quien lo haga solo abre sus propios mensajes.
- Más gasto de modelo, dentro del mismo tope diario. No toca dinero, saldos ni cobros.

## Cómo se vuelve atrás

Se revierte en un tren y vuelve el corte de antes: los mensajes marcados dejan de salir. No hay nada que deshacer en la base. La versión de la app que manda la marca sigue funcionando; la atendería una persona, así que la línea diría algo que ya no pasa: habría que quitarla en la versión siguiente.

## Respuesta del dueño

PENDIENTE_DUENO
