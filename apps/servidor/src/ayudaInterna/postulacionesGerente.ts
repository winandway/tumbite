import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-POSTULACION-GERENTE (30 nov 2026, orden de Richard por Gerencia) — todos los países. Cómo revisar
 * en el panel las postulaciones que llegan desde divoox.com/zone-managers. Solo ayuda interna: nunca
 * va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `postulaciones-gerente-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const postulacionesGerente: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-manager-applications',
    titulo: 'Revisar las postulaciones de Gerente de Zona',
    resumen:
      'Quien se postula como Gerente de Zona en divoox.com aparece en Personas → «Postulaciones de Gerente de Zona». Ahí lees su ficha completa, la pasas por sus estados y la marcas como prueba si no es real.',
    explicacion: [
      'Cada postulación nueva suma uno al número del menú y te llega un correo con todos sus datos y el enlace a su ficha. Las marcadas como prueba no cuentan en el número.',
      'La lista se abre en «Nueva». Arriba cambias a «En revisión», «Aprobada», «Rechazada» o «Todas».',
      'La ficha muestra la cédula o RIF, el celular, el correo, la zona, si tiene local y su dirección, a qué se dedica, las horas al día, si conoce líneas de taxi o mototaxi, sus redes, y sus tres respuestas largas: experiencia, cómo conseguiría gente y por qué quiere el cargo. El celular y el correo salen enmascarados si tu acceso no incluye ver datos de contacto.',
      'Pásala a «En revisión» cuando la estés conversando; el número del menú baja. «Aprobada» o «Rechazada» la cierran. La nota interna sirve para dejar lo que se habló.',
      'Aprobar NO nombra a nadie Gerente de Zona. El cargo lo da Richard, o quien él autorice, en Personas → «Equipos de zona» → «Crear el equipo de un Gerente de Zona». Si la persona todavía no tiene cuenta de Driver, queda invitada y su equipo se crea cuando la abre. Hay un solo Gerente de Zona por zona.',
      'Si la postulación la hizo el equipo para probar, toca «Marcar como prueba»: deja de contar en el número y queda marcada en la lista.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La lista Postulaciones de Gerente de Zona con los filtros Nueva, En revisión, Aprobada, Rechazada y Todas, y una postulación nueva.',
        'La lista abre en «Nueva»: lo que espera una respuesta.',
      ),
      cap(
        'ficha',
        'es',
        'La ficha de una postulación con sus datos, sus respuestas, los botones para cambiar el estado, la nota interna y Marcar como prueba.',
        'La ficha completa, con los estados y la nota interna.',
      ),
    ],
    preguntas: [
      '¿Dónde veo quién se postuló como Gerente de Zona?',
      '¿Aprobar una postulación nombra al Gerente de Zona?',
      '¿Cómo saco del número una postulación de prueba?',
    ],
    pasos: [
      'Abre Personas → «Postulaciones de Gerente de Zona».',
      'Toca una postulación nueva y lee su ficha completa.',
      'Pásala a «En revisión» y contacta a la persona por teléfono o WhatsApp.',
      'Cuando decidas, márcala «Aprobada» o «Rechazada» y deja la nota de lo que se habló.',
      'Para darle el cargo, ve a «Equipos de zona» y crea el equipo de un Gerente de Zona con su celular o correo.',
    ],
    nota: 'Los porcentajes y las condiciones del cargo se conversan con la persona: no se escriben en la web ni en la postulación.',
  },
  en: {
    id: 'zone-manager-applications',
    titulo: 'Reviewing Zone Manager applications',
    resumen:
      'Anyone who applies to be a Zone Manager on divoox.com shows up in People → “Zone Manager applications.” There you read their full file, move it through its statuses and mark it as a test if it isn’t real.',
    explicacion: [
      'Every new application adds one to the menu number and you get an email with all its details and the link to its file. Applications marked as tests don’t count in the number.',
      'The list opens on “New.” At the top you switch to “Under review,” “Approved,” “Rejected” or “All.”',
      'The file shows the national ID or tax ID, mobile number, email, area, whether they have a shop and its address, what they do today, hours a day, whether they know taxi or moto-taxi lines, their social media, and their three long answers: experience, how they would bring people in and why they want the role. The mobile number and email are masked if your access doesn’t include contact details.',
      'Move it to “Under review” while you talk to them; the menu number goes down. “Approved” or “Rejected” close it. The internal note keeps what was discussed.',
      'Approving does NOT appoint anyone as Zone Manager. Richard, or someone he authorizes, gives the role in People → “Zone teams” → “Create a Zone Manager’s team.” If the person doesn’t have a Driver account yet, they get an invitation and their team is created when they open it. There is one Zone Manager per area.',
      'If the team sent the application as a test, tap “Mark as test”: it stops counting in the number and is labeled in the list.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The Zone Manager applications list with the New, Under review, Approved, Rejected and All filters, and one new application.',
        'The list opens on “New”: what is waiting for an answer.',
      ),
      cap(
        'ficha',
        'en',
        'An application file with its details, answers, the buttons to change the status, the internal note and Mark as test.',
        'The full file, with the statuses and the internal note.',
      ),
    ],
    preguntas: [
      'Where do I see who applied to be a Zone Manager?',
      'Does approving an application appoint the Zone Manager?',
      'How do I take a test application out of the count?',
    ],
    pasos: [
      'Open People → “Zone Manager applications.”',
      'Tap a new application and read its full file.',
      'Move it to “Under review” and contact the person by phone or WhatsApp.',
      'When you decide, mark it “Approved” or “Rejected” and leave a note of what was discussed.',
      'To give them the role, go to “Zone teams” and create a Zone Manager’s team with their mobile number or email.',
    ],
    nota: 'The role’s percentages and terms are discussed with the person: they are never written on the website or in the application.',
  },
};
