import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-TICKET-CUENTA, C-TICKET-ESPERA y C-MEJORAR-REDACCION (2 dic 2026, Richard por Gerencia) — todos
 * los países. Cómo leer un ticket de un vistazo: la cuenta de quien escribió, los de lista de espera
 * aparte y el botón «Mejorar redacción». Ayuda INTERNA (nunca va a Docs públicos).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `soporte-ticket-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const soporteTickets: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'support-ticket-account',
    titulo: 'Leer un ticket de un vistazo: su cuenta, la lista de espera y «Mejorar redacción»',
    resumen:
      'Arriba de cada ticket ves si la persona ya tiene cuenta y qué es. Los tickets de lista de espera van aparte. Y antes de mandar tu respuesta puedes mejorar su redacción.',
    explicacion: [
      'La cuenta de quien escribió: arriba de cada ticket hay una franja con la cuenta de Divoox que coincide. Primero se busca la cuenta enlazada al ticket, después la del mismo correo y después la del mismo celular. La franja dice qué es la persona (Cliente, Conductor, Comercio, Gerente de Zona o Equipo de Divoox), si está verificada, cuándo se registró, su ciudad y su saldo, y trae «Ver su ficha» para abrirla.',
      'Si no hay ninguna cuenta con ese correo ni con ese celular, la franja dice «Todavía no tiene cuenta». La franja se pone al día sola: si la persona se registra después de escribir, la próxima vez que abras el ticket ya sale su cuenta, con la nota en verde «Ya creó su cuenta el …». El ticket no se cierra solo: lo cierras tú cuando ya no haga falta nada.',
      'La lista de espera: cuando alguien de una ciudad donde todavía no hay servicio se anota para pedir comida, traer su negocio o repartir, se abre un ticket para que el equipo lo vea. Ese ticket lleva su etiqueta, por ejemplo: «Lista de espera: quiere pedir comida en Nueva Bolivia, ciudad aún sin servicio; ya recibió el correo de que le avisamos al abrir». No pide ayuda: no hace falta contestarle.',
      'En la bandeja, arriba, hay tres botones: «Piden ayuda», «Lista de espera» y «Todo», cada uno con su número de tickets abiertos. «Piden ayuda» es lo que hay que contestar. Tu elección se guarda con tu cuenta. En la lista, cada ticket de espera dice qué quiere y dónde («Quiere pedir comida en Caja Seca (aún sin servicio)»), y cada ticket dice «Tiene cuenta» o «Todavía no tiene cuenta».',
      'Consulta: un ticket que llega por «Reportar un problema» sin hablar de ningún pedido ni viaje sale como «Consulta», no como queja. Suelen ser preguntas como «¿Cómo trabajo con ustedes?».',
      '«Mejorar redacción»: debajo de tu respuesta está el botón «Mejorar redacción». Corrige la ortografía y la deja más profesional y cálida, en el idioma de la persona, sin cambiar lo que quisiste decir. El texto nuevo aparece en la misma casilla: léelo y, si te gusta, toca «Responder». Si prefieres el tuyo, toca «Volver a mi texto». Nunca manda nada solo.',
      'Si la mejora no está disponible en ese momento, el panel te lo dice y tu texto queda igual. Cuenta dentro del mismo tope diario de la inteligencia de Camila.',
    ],
    capturas: [
      cap(
        'cuenta',
        'es',
        'Un ticket de lista de espera con la franja de la cuenta: Cliente, verificada, fecha de registro, ciudad, saldo y «Ver su ficha», la nota «Ya creó su cuenta el …», la etiqueta de la lista de espera y el botón «Mejorar redacción» debajo de la respuesta.',
        'Arriba, la cuenta que coincide; debajo, la etiqueta de la lista de espera y el botón «Mejorar redacción».',
      ),
    ],
    preguntas: [
      '¿Esta persona ya tiene cuenta?',
      '¿Qué es un ticket de «Lista de espera»?',
      '¿Cómo mejoro la redacción de mi respuesta?',
    ],
    pasos: [
      'Abre Tickets y elige «Piden ayuda» para ver solo lo que hay que contestar.',
      'Abre un ticket y mira la franja de arriba: si tiene cuenta, toca «Ver su ficha».',
      'Escribe tu respuesta y toca «Mejorar redacción».',
      'Lee el texto nuevo y toca «Responder», o «Volver a mi texto».',
      'Cuando ya no haga falta nada, toca «Cerrar ticket».',
    ],
    nota: 'Los tickets de lista de espera ya recibieron su correo: no hace falta contestarlos. Se cierran cuando abramos en su ciudad o cuando decidas.',
  },
  en: {
    id: 'support-ticket-account',
    titulo: 'Reading a ticket at a glance: the account, the waitlist and “Improve writing”',
    resumen:
      'At the top of every ticket you see whether the person already has an account and what kind. Waitlist tickets are kept apart. And before sending your reply you can improve its writing.',
    explicacion: [
      'The account of whoever wrote in: at the top of every ticket there is a band with the matching Divoox account. It looks first for the account linked to the ticket, then for one with the same email, then for one with the same phone number. The band shows what the person is (Customer, Driver, Merchant, Zone Manager or Divoox team), whether they are verified, when they signed up, their city and their balance, plus “View their profile” to open it.',
      'If there is no account with that email or phone number, the band says “No account yet.” It updates on its own: if the person signs up after writing in, the next time you open the ticket their account shows up, with the green note “Created their account on …”. The ticket never closes on its own: you close it when nothing else is needed.',
      'The waitlist: when someone in a city with no service yet signs up to order food, bring their business or deliver, a ticket opens so the team sees it. That ticket has its own label, for example: “Waitlist: wants to order food in Nueva Bolivia, a city with no service yet; already got the email saying we’ll let them know when we open.” They are not asking for help: there’s no need to reply.',
      'At the top of the inbox there are three buttons: “Need help,” “Waitlist” and “All,” each with its number of open tickets. “Need help” is what needs an answer. Your choice is saved with your account. In the list, each waitlist ticket says what they want and where (“Wants to order food in Caja Seca (no service yet)”), and each ticket says “Has an account” or “No account yet.”',
      'Question: a ticket sent through “Report a problem” that is not about any order or ride shows as “Question,” not as a complaint. They are usually questions like “How do I work with you?”.',
      '“Improve writing”: below your reply there is the “Improve writing” button. It fixes spelling and makes the text more professional and warm, in the person’s language, without changing what you meant. The new text appears in the same box: read it and, if you like it, click “Reply.” If you prefer yours, click “Back to my text.” It never sends anything on its own.',
      'If writing help isn’t available at that moment, the panel tells you and your text stays the same. It counts toward the same daily limit as Camila’s AI.',
    ],
    capturas: [
      cap(
        'cuenta',
        'en',
        'A waitlist ticket with the account band: Customer, verified, sign-up date, city, balance and “View their profile,” the note “Created their account on …,” the waitlist label and the “Improve writing” button below the reply.',
        'On top, the matching account; below, the waitlist label and the “Improve writing” button.',
      ),
    ],
    preguntas: [
      'Does this person already have an account?',
      'What is a “Waitlist” ticket?',
      'How do I improve the writing of my reply?',
    ],
    pasos: [
      'Open Tickets and choose “Need help” to see only what needs an answer.',
      'Open a ticket and look at the band at the top: if they have an account, click “View their profile.”',
      'Write your reply and click “Improve writing.”',
      'Read the new text and click “Reply,” or “Back to my text.”',
      'When nothing else is needed, click “Close ticket.”',
    ],
    nota: 'Waitlist tickets already got their email: there’s no need to reply. Close them when we open in their city or when you decide.',
  },
};
