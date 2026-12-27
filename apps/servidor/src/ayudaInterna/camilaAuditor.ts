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
      'Qué es: un auditor aparte de Camila. Una vez por hora mira las conversaciones y busca en la cuenta de la persona si pasó lo que necesitaba: se conectó, recibió una oferta, le aprobaron el documento, le entró la recarga. Solo lee. Camila no puede cambiar lo que dice aquí ni apagarlo.',
      'Qué es un asunto: los mensajes seguidos de una misma persona, de Camila y del equipo, con menos de 24 horas entre uno y otro. Si vuelve a escribir después de un día, es otro asunto. Los avisos que salen solos no cuentan.',
      '«Resuelto y confirmado»: después de la respuesta, y a tiempo, pasó algo nuevo en su cuenta que lo comprueba, o la persona dijo claramente que ya quedó. Si el asunto trae varios temas, tienen que comprobarse todos. «Resuelto por una persona» es lo mismo, pero contestó alguien del equipo.',
      '«Pendiente»: tiene un caso o un ticket abierto, o todavía está a tiempo de verse el resultado. «Parcialmente resuelto»: se confirmó uno de varios temas y de los otros no se sabe, o la persona ya subió lo que faltaba y espera aprobación.',
      '«Fallido»: después de la respuesta pasó lo contrario (la app no le permitió conectarse, le rechazaron el documento o la recarga) o la persona dijo que sigue igual. «Reabierto»: estaba resuelto y volvió con el mismo tema en 14 días.',
      '«Sin evidencia suficiente»: no se sabe. Aquí termina el silencio, siempre. Que alguien deje de escribir, diga «gracias» o que su caso se cierre solo no prueba que se resolvió. No es una falla ni un éxito.',
      'Una señal cuenta solo si es nueva. Si el conductor ya se conectaba todos los días antes de escribir, que se conecte después no prueba nada, y la tarjeta lo dice: «ya venía de antes». Tampoco cuenta lo que pasó antes de la última respuesta, ni un documento o un vehículo que ya estaba aprobado, ni un bloqueo levantado si le queda otro puesto.',
      'Lo que no puede saber: precios, requisitos, ciudades, quejas de trato, entrar con un código o una contraseña, actualizar la app y lo que escribe alguien sin cuenta enlazada no dejan un registro que lo compruebe. El tema y el «sigue igual» se reconocen por palabras y su acierto todavía no se midió a mano. Y «Confirmado» quiere decir que el resultado llegó después de la respuesta, no que Camila lo causó.',
      'Cada número abre exactamente los asuntos que cuenta: los que empezaron o cambiaron de estado en los últimos 7 días, de todas las ciudades que te tocan. En cada uno ves el tema, quién contestó, la razón de su estado y la hora de cada señal. Tócalo y se abre su conversación. Las cuentas de prueba quedan fuera.',
      'Abajo dice hasta cuándo ha revisado y cuántos mensajes le faltan. La primera vez repasa los últimos 30 días por partes, así que los números suben durante esas primeras vueltas. Si sale el aviso de que está detenido, avísale al equipo técnico.',
    ],
    capturas: [
      cap(
        'camila-auditor-estados',
        'es',
        'Pestaña «Auditor» con lo que se puede comprobar hoy, los siete estados de la semana con su número y hasta cuándo ha revisado.',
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
      'Lee primero cuántos asuntos se pueden comprobar: los demás no dicen si salió bien o mal.',
      'Toca «Fallido» y «Reabierto»: son personas a las que la respuesta no les sirvió.',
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
      'What it is: an auditor separate from Camila. Once an hour it looks at the conversations and checks the person’s account for what they needed: they went online, got an offer, had the document approved, received the top-up. It only reads. Camila cannot change what it says here or turn it off.',
      'What a matter is: the messages in a row from one person, Camila and the team, with less than 24 hours between them. If the person writes again a day later, that is another matter. Notices that go out on their own do not count.',
      '“Solved and confirmed”: after the answer, and in time, something new happened in their account that proves it, or the person clearly said it is solved. If the matter has several topics, all of them must be verified. “Solved by a person” is the same, but someone on the team answered.',
      '“Pending”: they have an open case or ticket, or there is still time for the result to show. “Partly solved”: one of several topics was confirmed and the others are not known, or the person already uploaded what was missing and is waiting for approval.',
      '“Failed”: the opposite happened after the answer (the app did not let them go online, the document or the top-up was rejected) or the person said it is still the same. “Reopened”: it was solved and they came back with the same topic within 14 days.',
      '“Not enough evidence”: it is not known. Silence always ends here. Someone who stops writing, says “thanks” or has a case that closes on its own does not prove it was solved. It is neither a failure nor a success.',
      'A signal only counts if it is new. If the driver was already going online every day before writing, going online afterwards proves nothing, and the card says so: “already there before.” What happened before the last answer does not count either, nor a document or vehicle that was already approved, nor a lifted block if another one is still in place.',
      'What it cannot know: prices, requirements, cities, complaints about treatment, signing in with a code or password, updating the app and anything from someone without a linked account leave no record to check. The topic and “still the same” are recognized by words, and how often that is right has not been measured by hand yet. And “Confirmed” means the result came after the answer, not that Camila caused it.',
      'Each number opens exactly the matters it counts: those that started or changed state in the last 7 days, from every city you cover. In each one you see the topic, who answered, the reason for its state and the time of every signal. Tap it to open the conversation. Test accounts are left out.',
      'Below, it says how far it has reviewed and how many messages are left. The first time it goes through the last 30 days in parts, so the numbers grow during those first runs. If the notice that it is stuck shows up, tell the technical team.',
    ],
    capturas: [
      cap(
        'camila-auditor-estados',
        'en',
        'The “Auditor” tab with what can be checked today, the seven states of the week with their number and how far it has reviewed.',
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
      'Read first how many matters can be checked: the others do not say whether it went well or badly.',
      'Tap “Failed” and “Reopened”: those are people the answer did not help.',
      'Tap a matter to open its conversation and answer from there.',
      'To turn it off, tap “Turn the auditor off” below. What was already measured stays.',
    ],
  },
};
