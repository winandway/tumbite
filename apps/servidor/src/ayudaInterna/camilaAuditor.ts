import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Cómo lee el equipo la pestaña «Auditor» de
 * «Camila · Soporte»: qué mide, qué no puede saber y qué hacer con cada estado. Ayuda INTERNA (nunca
 * va a Docs públicos).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), con datos inventados. Las
 * saca e2e/recorrido/camila-auditor.spec.ts con CAPTURAS=1.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const camilaAuditorAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'camila-auditor',
    titulo: 'Camila: el auditor que mira si la respuesta sirvió',
    resumen:
      'Cómo leer los siete estados de la semana, abrir los asuntos de cada uno y distinguir lo que está comprobado de lo que todavía no se puede saber.',
    explicacion: [
      'Qué es: un auditor aparte de Camila. Una vez por hora mira las conversaciones y busca en la cuenta de la persona si lo que estaba mal quedó bien: no podía conectarse y se conectó, le aprobaron el documento, le entró la recarga que pidió. Solo lee. Camila no puede cambiar lo que dice aquí ni apagarlo.',
      'Arriba van tres números, siempre juntos, y suman todos los asuntos. «Resuelto con prueba»: consta que estaba mal y quedó bien. «No resuelto»: falló, volvió con lo mismo o tiene un caso o un ticket abierto. «No se puede saber»: no cuenta a favor ni en contra. Mira los tres; uno solo engaña.',
      'Debajo de «No resuelto» dice cuántos constan en un registro y cuántos son porque la persona lo dijo. También de quién depende cada uno. Del equipo: una recarga o un documento sin atender o atendido tarde, un caso abierto, o un servicio que espera aprobación. De la persona: un documento rechazado que no volvió a subir, una versión vieja de la app o una foto que no subió. Si no consta en un registro, dice que no se sabe. No dice si Camila contestó mal: eso lo ve quien revisa la conversación.',
      'Debajo de «No se puede saber» dice por qué: el tema no deja registro, no consta que antes estuviera mal, el plazo, no sabemos cuál es su cuenta, o no se pudo medir por un error. Más abajo dice desde qué fecha hay registros de cada tema.',
      'Las cifras dicen que están en observación mientras el equipo no revise una muestra a mano. No se usan para decidir nada. Ese aviso no se quita desde la pantalla.',
      'Qué es un asunto: los mensajes seguidos de una misma persona, de Camila y del equipo, con menos de 24 horas entre uno y otro. Si vuelve a escribir después de un día, es otro asunto. Los avisos que salen solos no cuentan. Si solo escribió saludos, gracias o emojis no es un asunto: va aparte, en «Sin asunto», fuera del total.',
      '«Resuelto y confirmado»: consta en su cuenta que eso mismo estaba mal antes y que quedó bien después de la respuesta, a tiempo, y hoy no tiene nada en contra. Si el asunto trae varios temas, tienen que comprobarse todos. «Resuelto por una persona» es lo mismo, pero contestó alguien del equipo.',
      '«Pendiente»: tiene un caso o un ticket abierto, todavía está a tiempo de verse el resultado, o nadie le contestó y lo que pidió espera al equipo. «Parcialmente resuelto»: la persona dijo que ya quedó (también si antes se había quejado) y no consta en su cuenta, se arregló uno de varios temas, todavía queda algo en contra, o ya subió lo que faltaba y espera aprobación.',
      '«Fallido»: después de la respuesta pasó lo contrario (la app no le permitió conectarse, le rechazaron el documento o la recarga) o la persona dijo que sigue igual o volvió a reclamar de lo mismo. También si su recarga o su documento sigue sin atender o rechazado pasado el plazo, o se atendió tarde: 24 horas para una recarga y 72 para un documento. Volver a subir el documento después del plazo no lo quita de aquí. Sale cuando pasó un día sin mensajes y se cumplió el plazo; antes dice «Pendiente». «Reabierto»: estaba resuelto y en 14 días volvió con el mismo tema o dijo que sigue.',
      '«Sin evidencia suficiente»: no se sabe. Aquí termina el silencio, siempre. Que alguien deje de escribir, diga «gracias» o que su caso se cierre solo no prueba que se resolvió. No es una falla ni un éxito. Aquí queda también lo que se arregló si después la persona escribió algo que no se reconoce, como un audio.',
      'Tiene que constar el antes. Si el conductor se conectó después pero no hay un rechazo anotado de antes, no prueba nada, y la tarjeta lo dice: «No consta que antes estuviera mal». Tampoco cuenta que aprueben otro documento u otra recarga distinta de la que reclamó, ni lo que pasó antes de la respuesta.',
      'Estos números no son una nota de Camila. «No resuelto» se queda corto: quien cuenta un problema una sola vez y no vuelve a escribir casi siempre queda en «No se puede saber».',
      'Lo que no puede saber: precios, requisitos, ciudades, quejas de trato, recibir carreras, entrar a la cuenta, confirmar el correo, actualizar la app y lo que escribe alguien sin cuenta enlazada no dejan un registro que lo compruebe. El tema y el «sigue igual» se reconocen por palabras y el acierto de estas reglas todavía no se midió a mano. Un «no» o un «todavía no» sueltos solo cuentan si le acababan de preguntar si se resolvió. Y «Confirmado» quiere decir que el resultado llegó después de la respuesta, no que Camila lo causó.',
      'Cada número abre exactamente los asuntos que cuenta: los que empezaron o cambiaron de estado en los últimos 7 días, de todas las ciudades que te tocan. En cada uno ves el tema, quién contestó, la razón de su estado y la hora de cada señal, con el nombre del documento si es uno: así sabes cuál falta. Tócalo y se abre su conversación. Las cuentas de prueba quedan fuera.',
      'Abajo dice hasta cuándo ha revisado y cuántos mensajes le faltan. La primera vez repasa los últimos 30 días por partes, así que los números suben durante esas primeras vueltas. Si sale el aviso de que está detenido, o de asuntos que no se pudieron medir, avísale al equipo técnico.',
    ],
    capturas: [
      cap(
        'camila-auditor-estados',
        'es',
        'Pestaña «Auditor» con los tres números, lo que se puede comprobar hoy, los siete estados de la semana con su número y hasta cuándo ha revisado.',
        'Los siete estados de la semana. Cada número abre sus asuntos.',
      ),
      cap(
        'camila-auditor-asuntos',
        'es',
        'Lista de asuntos de un estado: el tema, el canal, la razón, quién contestó y la hora de cada señal.',
        'En cada asunto, la razón de su estado y sus señales con la hora.',
      ),
    ],
    preguntas: [
      '¿Cómo sé si lo que contesta Camila sirve?',
      '¿Por qué tantos asuntos dicen «Sin evidencia suficiente»?',
      '¿Qué diferencia hay entre «Resuelto y confirmado» y «Resuelto por una persona»?',
      '¿Cómo apago el auditor?',
    ],
    pasos: [
      'Abre «Camila · Soporte» en el menú de Operación y toca la pestaña «Auditor».',
      'Lee primero los tres números juntos: el de «No se puede saber» no dice si salió bien o mal.',
      'Toca «Fallido» y «Reabierto»: son personas que siguen con su problema. Cada una dice de quién depende.',
      'Toca un asunto para abrir su conversación y contéstale desde ahí.',
      'Para apagarlo, toca «Apagar el auditor» abajo. Lo ya medido se queda.',
    ],
  },
  en: {
    id: 'camila-auditor',
    titulo: 'Camila: the auditor that checks whether the answer helped',
    resumen:
      'How to read the seven states of the week, open the matters in each one and tell what is verified from what cannot be known yet.',
    explicacion: [
      'What it is: an auditor separate from Camila. Once an hour it looks at the conversations and checks the person’s account to see whether what was wrong is now right: they could not go online and then did, the document was approved, the top-up they requested came in. It only reads. Camila cannot change what it says here or turn it off.',
      'At the top there are three numbers, always together, and they add up to every matter. “Solved, with proof”: the account shows it was wrong and then right. “Not solved”: it failed, they came back with the same thing, or a case or ticket is open. “Cannot be known”: it counts neither for nor against. Look at all three; one alone is misleading.',
      'Under “Not solved” it says how many are on record and how many are there because the person said so. It also says who each one is up to. The team: a top-up or a document nobody handled or handled late, an open case, or a service waiting for approval. The person: a rejected document they have not uploaded again, an old version of the app or a photo they have not uploaded. If it is not on record, it says it is not known. It does not say whether Camila answered badly: whoever reviews the conversation sees that.',
      'Under “Cannot be known” it says why: the topic leaves no record, there is no record that it was wrong before, the time limit, we do not know which account is theirs, or it could not be measured because of an error. Further down it says since when there are records for each topic.',
      'The figures say they are under observation until the team reviews a sample by hand. They are not used to decide anything. That notice cannot be removed from the screen.',
      'What a matter is: the messages in a row from one person, Camila and the team, with less than 24 hours between them. If the person writes again a day later, that is another matter. Notices that go out on their own do not count. If they only wrote greetings, thanks or emojis it is not a matter: it goes apart, under “No matter,” outside the total.',
      '“Solved and confirmed”: their account shows that this very thing was wrong before and right after the answer, in time, and today nothing stands against it. If the matter has several topics, all of them must be verified. “Solved by a person” is the same, but someone on the team answered.',
      '“Pending”: they have an open case or ticket, there is still time for the result to show, or nobody answered and what they requested is waiting for the team. “Partly solved”: the person said it is solved (also if they had complained before) but the account does not show it, one of several topics was fixed, something still stands against it, or they already uploaded what was missing and are waiting for approval.',
      '“Failed”: the opposite happened after the answer (the app did not let them go online, the document or the top-up was rejected) or the person said it is still the same or complained about it again. Also if their top-up or document is still not handled or still rejected after the time limit, or was handled late: 24 hours for a top-up and 72 for a document. Uploading the document again after the time limit does not take it out of here. It shows once a day went by with no messages and the time limit passed; before that it says “Pending.” “Reopened”: it was solved and within 14 days they came back with the same topic or said it is still the same.',
      '“Not enough evidence”: it is not known. Silence always ends here. Someone who stops writing, says “thanks” or has a case that closes on its own does not prove it was solved. It is neither a failure nor a success. Something that was fixed also lands here if the person then wrote something that is not recognized, such as an audio.',
      'The “before” has to be on record. If the driver went online afterwards but there is no earlier refusal on record, it proves nothing, and the card says so: “There is no record that it was wrong before.” Approving a different document or a different top-up from the one they asked about does not count either, nor does anything that happened before the answer.',
      'These numbers are not a grade for Camila. “Not solved” falls short: someone who reports a problem only once and does not write again almost always stays in “Cannot be known.”',
      'What it cannot know: prices, requirements, cities, complaints about treatment, getting rides, signing in, confirming the email, updating the app and anything from someone without a linked account leave no record to check. The topic and “still the same” are recognized by words, and how often these rules are right has not been measured by hand yet. A “no” or a “not yet” on its own only counts if they had just been asked whether it was solved. And “Confirmed” means the result came after the answer, not that Camila caused it.',
      'Each number opens exactly the matters it counts: those that started or changed state in the last 7 days, from every city you cover. In each one you see the topic, who answered, the reason for its state and the time of every signal, with the name of the document if it is one, so you know which is missing. Tap it to open the conversation. Test accounts are left out.',
      'Below, it says how far it has reviewed and how many messages are left. The first time it goes through the last 30 days in parts, so the numbers grow during those first runs. If the notice that it is stuck shows up, or the one about matters that could not be measured, tell the technical team.',
    ],
    capturas: [
      cap(
        'camila-auditor-estados',
        'en',
        'The “Auditor” tab with the three numbers, what can be checked today, the seven states of the week with their number and how far it has reviewed.',
        'The seven states of the week. Each number opens its matters.',
      ),
      cap(
        'camila-auditor-asuntos',
        'en',
        'List of matters in one state: the topic, the channel, the reason, who answered and the time of every signal.',
        'In each matter, the reason for its state and its signals with the time.',
      ),
    ],
    preguntas: [
      'How do I know if what Camila answers helps?',
      'Why do so many matters say “Not enough evidence”?',
      'What is the difference between “Solved and confirmed” and “Solved by a person”?',
      'How do I turn the auditor off?',
    ],
    pasos: [
      'Open “Camila · Support” in the Operations menu and tap the “Auditor” tab.',
      'Read the three numbers together first: “Cannot be known” does not say whether it went well or badly.',
      'Tap “Failed” and “Reopened”: those are people who still have their problem. Each one says who it is up to.',
      'Tap a matter to open its conversation and answer from there.',
      'To turn it off, tap “Turn the auditor off” below. What was already measured stays.',
    ],
  },
};
