import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-POSTULACION-GERENTE (30 nov 2026) y C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por
 * Gerencia) — todos los países. Cómo atender en el panel a los candidatos a Gerente de Zona: los que se
 * postulan en divoox.com/zone-managers. Los que entraron por el registro son de antes del 23 dic 2026
 * (C-GERENTE-SOLO-EN-LA-PAGINA): desde ese día ninguna app ni el registro invita a postularse.
 * C-CANDIDATO-CAPITAL v2 y C-CANDIDATO-ESCRIBIRLE (16 dic 2026): la prioridad, el estimado y la
 * conversación por el WhatsApp oficial o el correo de Divoox dentro de la ficha.
 * Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `candidatos-gerente-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const postulacionesGerente: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-manager-applications',
    titulo: 'Candidatos a Gerente de Zona y demanda por zona',
    resumen:
      'En Personas → «Candidatos a Gerente de Zona» llegan quienes quieren ser Gerente de Zona. La postulación se hace solo en la página divoox.com/zone-managers. Al lado, «Demanda por zona» dice dónde se registra gente y todavía no hay Gerente.',
    explicacion: [
      'El Gerente de Zona es un socio que aporta su capital, y se elige por medio de entrevistas. Por eso la postulación vive solo en la página de Gerentes de Zona, a la que la persona llega desde una campaña; esas dicen «Desde la web». Ninguna app ni el registro invita a postularse. Las que dicen «Desde el registro» entraron por las apps hasta el 23 de diciembre de 2026 y se atienden igual.',
      'Cada candidato nuevo suma uno al número del menú y te llega un correo con sus datos y el enlace a su ficha. Los marcados como prueba no cuentan.',
      'Arriba filtras por país y por ciudad o zona, y por estado: «Nuevo», «Llamado», «Entrevista», «Aprobado», «Descartado» o «Todos». Por orden, arriba va la prioridad más alta y, entre iguales, quien lleva más tiempo esperando una respuesta; lo ya aprobado o descartado va al final. «Orden: Lo más reciente» pone arriba lo último que llegó.',
      'Cada candidato muestra en la lista su marca de prioridad (alta, media o baja), su estimado del lanzamiento en dólares y cuándo podría lanzar. La prioridad solo la ve el equipo: la calcula el sistema con la gente que ha dirigido, la publicidad que ha pagado, los conductores y comercios que puede sumar, su estimado y lo completo de su plan. Los que llegaron con un formulario anterior dicen «Sin perfil».',
      'La ficha del que entró desde el registro trae su celular o correo, su ciudad, su experiencia, si conoce conductores o grupos de taxi o moto, las horas que puede dedicarle, cuánto invertiría en publicidad local (por rangos), por qué le interesa y el mejor horario para llamarlo. La del que llegó desde la web trae además su cédula o RIF, su local y sus redes.',
      'Arriba de la ficha va su estimado: con cuánto cree que se hace el lanzamiento de una app de reparto en su ciudad. En la entrevista, pregúntale si cuenta con ese monto para el lanzamiento, y marca «Cuenta con el monto: Sí, En parte o No». Sí y En parte suben su prioridad. Nunca se le pregunta en el formulario cuánto capital tiene ni de dónde sale.',
      'Debajo va su «Perfil de emprendedor»: su cargo más importante, cuántas personas tuvo a cargo y por cuántos años; si ha pagado publicidad y cuánto en un mes; cuántos conductores y comercios podría sumar el primer mes; si dirige o conoce una línea de taxi o moto (solo se invitan a unirse al equipo); si tiene empresa registrada y local; su Instagram, y su plan para los primeros tres meses. Marcó que el capital es suyo y lo invierte en su propia operación: Divoox no cobra nada para entrar, y eso nunca se le pide.',
      '«Correos al candidato» dice qué le llegó y cuándo. Al postularse le llega «Recibimos tu postulación». Al pasarlo a «Entrevista» le llega la invitación a una llamada, y al pasarlo a «Descartado» un agradecimiento amable, nunca «no calificas». Antes de cambiar el estado el panel te pregunta si seguimos, porque le escribe a la persona. Cada correo sale una sola vez aunque cambies el estado varias veces. Si no dejó correo, la ficha dice «no dejó correo: llámalo».',
      'Llámalo en el horario que pidió y pásalo a «Llamado»: el número del menú baja. Después «Entrevista», y al final «Aprobado» o «Descartado». La nota interna guarda lo que se habló.',
      '«Demanda por zona» cuenta, por ciudad, cuántas personas se registraron (clientes, conductores y negocios) donde no hay servicio o no hay Gerente, y cuántos candidatos hay ahí. Arriba sale la ciudad con más gente: es donde más conviene buscar Gerente primero. «Ver candidatos» abre la lista de esa ciudad.',
      'Aprobar NO nombra a nadie Gerente de Zona. El cargo lo da Richard, o quien él autorice, en su ficha de Verificaciones, Repartidores o Clientes → «Hacer Gerente de Zona», eligiendo la zona.',
      '«Escribirle» está dentro de la ficha: le escribes por el WhatsApp oficial de Divoox o por el correo de Divoox, nunca desde tu número. Si el candidato respondió en las últimas 24 horas, sale como mensaje normal; si no, sale con la plantilla oficial de Divoox, con tu mensaje dentro. Tienes plantillas que puedes editar antes de enviar: «Invitar a entrevista», «Proponer trabajar con el Gerente de la ciudad» y «Pedir más información».',
      'Su respuesta llega a la misma conversación de la ficha y a la campana («Un candidato a Gerente de Zona respondió»). La conversación guarda quién envió cada mensaje y cuándo. Si una vez hace falta su WhatsApp personal, está escondido en «Más»: ese mensaje sale de tu número y no queda en la ficha.',
      'Fuera de los correos de cada estado y de «Escribirle», desde aquí no se le escribe a nadie más: un aviso por correo o SMS a muchas personas lo decide Gerencia aparte.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La lista Candidatos a Gerente de Zona con los filtros de país y ciudad, los estados Nuevo, Llamado, Entrevista, Aprobado, Descartado y Todos, y tres candidatos que llegaron desde el registro.',
        'La lista con sus filtros. Los datos de la imagen son de ejemplo.',
      ),
      cap(
        'ficha',
        'es',
        'La ficha de un candidato: arriba su estimado del lanzamiento con la nota para la entrevista y «Cuenta con el monto», su perfil de emprendedor, su plan, los botones para cambiar el estado y «Escribirle» con sus plantillas.',
        'La ficha completa, con los estados y la nota interna.',
      ),
      cap(
        'demanda',
        'es',
        'Demanda por zona: una tabla con la ciudad, la situación, las personas registradas, clientes, conductores, negocios y los candidatos de cada ciudad, con Ver candidatos.',
        'Dónde se registra gente sin Gerente, de más a menos.',
      ),
    ],
    preguntas: [
      '¿Dónde veo quién quiere ser Gerente de Zona?',
      '¿Qué ciudades tienen más gente registrada sin servicio?',
      '¿Aprobar a un candidato lo nombra Gerente de Zona?',
      '¿Cómo saco del número un candidato de prueba?',
      '¿Cómo le escribo a un candidato por el WhatsApp de Divoox?',
      '¿Qué es la prioridad de un candidato?',
    ],
    pasos: [
      'Abre Personas → «Candidatos a Gerente de Zona».',
      'Mira «Demanda por zona» para saber qué ciudad va primero.',
      'Abre el primero de la lista: es el de más prioridad que más espera.',
      'Llámalo en el horario que pidió, o escríbele desde «Escribirle».',
      'Pásalo a «Llamado», luego a «Entrevista», y deja la nota de lo que se habló.',
      'Cuando decidas, márcalo «Aprobado» o «Descartado». Para darle el cargo, usa «Hacer Gerente de Zona» en su ficha.',
    ],
    nota: 'Los porcentajes y las condiciones del cargo se conversan con la persona: no se escriben en la web ni en el formulario.',
  },
  en: {
    id: 'zone-manager-applications',
    titulo: 'Zone Manager candidates and demand by area',
    resumen:
      'People → “Zone Manager candidates” collects everyone who wants to be a Zone Manager. Applications are made only on the divoox.com/zone-managers page. Next to it, “Demand by area” shows where people are signing up and there is no Zone Manager yet.',
    explicacion: [
      'A Zone Manager is a partner who puts in their own capital, and is chosen through interviews. That is why applications live only on the Zone Managers page, which people reach from a campaign; those say “From the website.” No app and no sign-up invites anyone to apply. The ones that say “From sign-up” came in through the apps until December 23, 2026, and are handled the same way.',
      'Every new candidate adds one to the menu number and you get an email with their details and the link to their file. Candidates marked as tests don’t count.',
      'At the top you filter by country and by city or area, and by status: “New,” “Called,” “Interview,” “Approved,” “Dismissed” or “All.” By default, the highest priority comes first and, among equals, whoever has been waiting longest for an answer; approved or dismissed candidates go last. “Order: Most recent” puts the latest one first.',
      'Each candidate shows their priority mark (high, medium or low), their launch estimate in US dollars and when they could launch. Only the team sees the priority: the system calculates it from the people they’ve led, the advertising they’ve paid for, the drivers and businesses they can bring, their estimate and how complete their plan is. Those who applied with an earlier form say “No profile.”',
      'The file of someone who came from sign-up has their mobile number or email, city, experience, whether they know drivers or taxi or motorcycle groups, the hours they can dedicate, how much they would invest in local advertising (by ranges), why they are interested and the best time to call them. Someone who came from the website also has their ID or tax ID, their shop and their social media.',
      'At the top of the file is their estimate: how much they think it takes to launch a delivery app in their city. In the interview, ask whether they have that amount for the launch, and mark “Has the amount: Yes, Partly or No.” Yes and Partly raise their priority. The form never asks how much capital they have or where it comes from.',
      'Below is their “Entrepreneur profile”: their most important role, how many people they managed and for how many years; whether they’ve paid for advertising and how much in a month; how many drivers and businesses they could bring in the first month; whether they run or know a taxi or motorcycle-taxi line (lines are only invited to join the team); whether they have a registered company and a shop; their Instagram, and their plan for the first three months. They checked that the capital is theirs and they invest it in their own operation: Divoox charges nothing to join, and that is never asked of them.',
      '“Emails to the candidate” shows what they received and when. When they apply they get “We received your application.” Moving them to “Interview” sends the invitation to a call, and moving them to “Dismissed” sends a kind thank-you, never “you don’t qualify.” Before changing the status the panel asks you to confirm, because it writes to the person. Each email goes out only once even if you change the status several times. If they left no email, the file says “no email left: call them.”',
      'Call them at the time they asked for and move them to “Called”: the menu number goes down. Then “Interview,” and finally “Approved” or “Dismissed.” The internal note keeps what was discussed.',
      '“Demand by area” counts, per city, how many people signed up (customers, drivers and businesses) where there is no service or no Zone Manager, and how many candidates there are. The city with the most people comes first: that is where to look for a Zone Manager first. “See candidates” opens that city’s list.',
      'Approving does NOT appoint anyone as Zone Manager. Richard, or someone he authorizes, gives the role in their file under Verifications, Drivers or Customers → “Make Zone Manager,” choosing the zone.',
      '“Message them” is inside the file: you write on the official Divoox WhatsApp or from the Divoox email, never from your own number. If the candidate replied in the last 24 hours, it goes out as a regular message; if not, it goes out with the official Divoox template, with your message inside. There are templates you can edit before sending: “Invite to an interview,” “Suggest joining the city’s Zone Manager” and “Ask for more information.”',
      'Their reply arrives in the same conversation in the file and in the bell (“A Zone Manager candidate replied”). The conversation keeps who sent each message and when. If you ever need their personal WhatsApp, it’s tucked under “More”: that message goes out from your number and isn’t saved in the file.',
      'Apart from the status emails and “Message them,” nothing is sent to anyone else from here: an email or text to many people is decided separately by Management.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The Zone Manager candidates list with the country and city filters, the New, Called, Interview, Approved, Dismissed and All statuses, and three candidates who came from sign-up.',
        'The list with its filters. The data in the image is sample data.',
      ),
      cap(
        'ficha',
        'en',
        'A candidate’s file: at the top their launch estimate with the interview note and “Has the amount,” their entrepreneur profile, their plan, the buttons to change the status and “Message them” with its templates.',
        'The full file, with the statuses and the internal note.',
      ),
      cap(
        'demanda',
        'en',
        'Demand by area: a table with the city, status, people signed up, customers, drivers, businesses and candidates in each city, with See candidates.',
        'Where people sign up without a Zone Manager, from most to least.',
      ),
    ],
    preguntas: [
      'Where do I see who wants to be a Zone Manager?',
      'Which cities have the most people signed up without service?',
      'Does approving a candidate appoint the Zone Manager?',
      'How do I take a test candidate out of the count?',
      'How do I message a candidate on the Divoox WhatsApp?',
      'What is a candidate’s priority?',
    ],
    pasos: [
      'Open People → “Zone Manager candidates.”',
      'Check “Demand by area” to see which city goes first.',
      'Open the first one on the list: the highest priority that has waited longest.',
      'Call them at the time they asked for, or write to them from “Message them.”',
      'Move them to “Called,” then “Interview,” and leave a note of what was discussed.',
      'When you decide, mark them “Approved” or “Dismissed.” To give them the role, use “Make Zone Manager” in their file.',
    ],
    nota: 'The role’s percentages and terms are discussed with the person: they are never written on the website or in the form.',
  },
};
