# Camila: un auditor independiente que mide si la respuesta sirvió

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-auditor-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila para el auditor independiente, el asunto con sus siete estados y las señales de resultado» (Richard, chat de Gerencia, 26 dic 2026, 17:12 UTC).
Commit: 926fe910131e02674c49d0e9817ca0a99c95bd63, 9a15bb105b538b046d1aeb0ce886221beecc3792, 2eca81fbdffb0f2a141fe9b364accd1e00c8d181, 16b0901e75235d645177cd57359f5c9e0806fddb, 2c249d18dbdf8e98511dc67df6b7e6ed1687f549, 6b8f8a73f4da780c45411389bcaf80ad01db0204, 600158c526b7aeb6d9e851dc38681eacafb3b6b0, 1639137fdc33bdf08f7ad6ff1cb06bcb409fdf54, 97e4e66eda72ebff741422009940b209d927d174, 0557ce2ceb283114f9d77be7fa1614f5684bed2b, 4d6dcf26f59ba6eec433f34150f3aaf0088eacce, 758b7b7ca8ec51f3ac65bcc0fcac7dbdf30f69a7, e26a3784dc7dc70c63f0b36b8420bb5753f189f9, b8b68258abf3daeb9a81c97fe888f8e650b2d6a4, 9711bb2b54e73677207e9af70c953828878ca0d1, ea2379e3fb214c4116f9608653140c9724612967, d6e4dc0ad04ec1c78572a9562cee5246e5033802

Riesgo: alto. Agrega tres tablas y una tarea de cada hora que lee las conversaciones de soporte.

## Qué se cambia

Todos los países. Candado C-CAMILA-AUDITOR. Diseño: `docs/CAMILA-AUDITOR.md`.

- Dentro del módulo, solo el panel: una pestaña nueva, «Auditor», en `SuperCamila.tsx`, con su componente `SuperCamilaAuditor.tsx` y su prueba.
- Fuera del módulo: la carpeta `apps/servidor/src/auditor/`, las tablas `auditor_asuntos`, `auditor_historial` y `auditor_avance` (hasta dónde leyó), un disparador que impide cambiar el historial, la tarea del reloj `auditor_camila` (cada hora, minuto 36), tres rutas en `rutas/auditor.ts`, el borrado con la cuenta, la mudanza de base y la guía de la ayuda interna. Al mudar un estado, `mudanza.ts` lleva los asuntos del auditor con la ficha de su persona; los mensajes y los casos de Camila no se tocan aquí. Un guion que mide en seco, `scripts/camila/auditor-en-seco.mjs`, solo lee. Al decidir un papel del conductor, `conductorPapeles.ts` anota también cómo estaba antes.
- Una sola puerta: los dos «resuelto» exigen seis condiciones juntas, con constancia del antes y del después en una lista cerrada de fuentes. Lo que no se sabe no confirma.
- La pantalla y la ruta dan tres números juntos que suman el total, y dicen que están en observación hasta que se revise una muestra a mano. Debajo de cada número dice de dónde sale, y cada no resuelto dice de quién depende: del equipo o de la persona si un registro lo dice, y si no, sin saber.
- Un papel que se vuelve a subir sigue la historia del anterior: no borra un «Fallido». Un «no» o un «todavía no» sueltos no son queja, los tramos de solo saludos o gracias van aparte y fuera del total, y el error de una persona se cuenta en el estado de la tarea sin detener la vuelta.
- Después de que algo quedó bien, solo un acuse o un tema claramente distinto dejan en pie la confirmación.
- Camila no puede leer al auditor: lo cuida una prueba.
- No cambia ningún archivo de `apps/servidor/src/camila/`, ninguna tabla de Camila ni nada de lo que ella contesta. No hay llamadas al modelo ni datos nuevos hacia el proveedor.

## Por qué

Hoy no hay forma de saber si una respuesta de soporte resolvió algo. Camila no puede juzgar su propio trabajo: lo mide un módulo aparte, con registros que ella no escribe.

## Riesgo y consecuencias

- Lecturas: cada hora mira los mensajes nuevos y hasta doscientos asuntos vivos, en tandas de cincuenta personas y por índice. Los documentos, los bloqueos y los pedidos se leen por la cuenta de cada persona. La primera vuelta de cada base busca su punto de partida desde el principio de los mensajes.
- Escrituras: hasta 1.500 filas por vuelta declaradas al reloj, y cero si nada cambió. Al principio escribe más, mientras repasa los últimos treinta días por partes.
- Privacidad: guarda la ficha, el tema, el estado y las horas de las señales. No guarda textos, nombres ni contactos, y se borra con la cuenta.
- Una cifra mal entendida: «Confirmado» no prueba que Camila lo causó, y el tema se reconoce por palabras sin medir todavía su acierto. La pantalla lo dice.
- No toca dinero: de las recargas y cargas solo lee su estado y su hora.

## Cómo se vuelve atrás

En «Camila · Soporte», pestaña «Auditor», se toca «Apagar el auditor»: la tarea deja de leer y de escribir sin publicar nada. Para quitar el código se revierte el cambio en un tren; las tres tablas pueden quedar sin uso.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: por primera vez hay un módulo aparte que mide, con registros que Camila no escribe, si una respuesta de soporte sirvió; separa lo comprobado, lo no resuelto y lo que no se sabe, dice de quién depende solo cuando un registro lo prueba, y no toca nada de lo que Camila contesta.
Qué puede romper: una cifra mal leída, porque el tema y las quejas se reconocen por palabras y su acierto no está medido, así que puede marcar «Fallido» o dejar sin saber un caso que una persona juzgaría distinto; agrega tres tablas y una tarea de cada hora con lecturas y escrituras acotadas, y se apaga desde la pestaña «Auditor» sin publicar.
¿Puede esperar a la 1.0?: No. Richard autorizó romper el congelamiento para esto, y sin medirlo no se sabe si el soporte resuelve.
