import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-POSTULACION-GERENTE (30 nov 2026) y C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por
 * Gerencia) — todos los países. Cómo atender en el panel a los candidatos a Gerente de Zona: los que se
 * postulan en divoox.com/zone-managers y los que se registran en una ciudad sin servicio o sin Gerente.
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
      'En Personas → «Candidatos a Gerente de Zona» llegan quienes quieren ser Gerente de Zona: los que se postulan en divoox.com y los que se registran en una ciudad sin servicio o sin Gerente. Al lado, «Demanda por zona» dice dónde se registra gente y todavía no hay Gerente.',
    explicacion: [
      'Cuando alguien se registra (app de clientes, Driver o la web) en una ciudad donde Divoox no abre, o que no tiene Gerente de Zona, ve las gracias y la invitación «Puedes ser el Gerente de Zona». Si llena el formulario corto, llega aquí con «Desde el registro». Los que se postulan en la página de Gerentes de Zona llegan con «Desde la web».',
      'Cada candidato nuevo suma uno al número del menú y te llega un correo con sus datos y el enlace a su ficha. Los marcados como prueba no cuentan.',
      'Arriba filtras por país y por ciudad o zona, y por estado: «Nuevo», «Llamado», «Entrevista», «Aprobado», «Descartado» o «Todos». Por orden, arriba va quien lleva más tiempo esperando una respuesta; lo ya aprobado o descartado va al final. «Orden: Lo más reciente» pone arriba lo último que llegó.',
      'Cada candidato muestra en la lista tres etiquetas: su capital para el lanzamiento (por rangos y en dólares), de dónde saldría (propio, con un socio, con un préstamo o todavía no lo tiene) y cuándo podría empezar. Los que llegaron con el formulario anterior no las traen.',
      'La ficha del que llegó desde el registro trae su celular o correo, su ciudad, su experiencia, si conoce conductores o grupos de taxi o moto, las horas que puede dedicarle, cuánto invertiría en publicidad local (por rangos), por qué le interesa y el mejor horario para llamarlo. La del que llegó desde la web trae además su cédula o RIF, su local y sus redes.',
      'Debajo va su «Perfil de emprendedor»: su capital, de dónde saldría, cuándo empieza, si vive en la ciudad y desde hace cuánto, a qué se dedica, si ha dirigido un equipo, si tiene negocio propio, cuántos comercios conoce, si tiene local o punto de atención y si tiene vehículo. Marcó que el capital es suyo y lo invierte en su propia operación: Divoox no cobra nada para entrar, y eso nunca se le pide.',
      '«Correos al candidato» dice qué le llegó y cuándo. Al postularse le llega «Recibimos tu postulación». Al pasarlo a «Entrevista» le llega la invitación a una llamada, y al pasarlo a «Descartado» un agradecimiento amable, nunca «no calificas». Antes de cambiar el estado el panel te pregunta si seguimos, porque le escribe a la persona. Cada correo sale una sola vez aunque cambies el estado varias veces. Si no dejó correo, la ficha dice «no dejó correo: llámalo».',
      'Llámalo en el horario que pidió y pásalo a «Llamado»: el número del menú baja. Después «Entrevista», y al final «Aprobado» o «Descartado». La nota interna guarda lo que se habló.',
      '«Demanda por zona» cuenta, por ciudad, cuántas personas se registraron (clientes, conductores y negocios) donde no hay servicio o no hay Gerente, y cuántos candidatos hay ahí. Arriba sale la ciudad con más gente: es donde más conviene buscar Gerente primero. «Ver candidatos» abre la lista de esa ciudad.',
      'Aprobar NO nombra a nadie Gerente de Zona. El cargo lo da Richard, o quien él autorice, en su ficha de Verificaciones, Repartidores o Clientes → «Hacer Gerente de Zona», eligiendo la zona.',
      'Fuera de esos tres correos a cada candidato, desde aquí no se le escribe a nadie más: un aviso por correo o SMS a muchas personas lo decide Gerencia aparte.',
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
        'La ficha de un candidato que llegó desde el registro: celular, ciudad, experiencia, publicidad local, mejor horario para llamarlo, horas al día, si conoce conductores y por qué quiere el cargo, con los botones para cambiar el estado.',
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
    ],
    pasos: [
      'Abre Personas → «Candidatos a Gerente de Zona».',
      'Mira «Demanda por zona» para saber qué ciudad va primero.',
      'Abre un candidato nuevo y llámalo en el horario que pidió.',
      'Pásalo a «Llamado», luego a «Entrevista», y deja la nota de lo que se habló.',
      'Cuando decidas, márcalo «Aprobado» o «Descartado». Para darle el cargo, usa «Hacer Gerente de Zona» en su ficha.',
    ],
    nota: 'Los porcentajes y las condiciones del cargo se conversan con la persona: no se escriben en la web ni en el formulario.',
  },
  en: {
    id: 'zone-manager-applications',
    titulo: 'Zone Manager candidates and demand by area',
    resumen:
      'People → “Zone Manager candidates” collects everyone who wants to be a Zone Manager: those who apply on divoox.com and those who sign up in a city without service or without a Zone Manager. Next to it, “Demand by area” shows where people are signing up and there is no Zone Manager yet.',
    explicacion: [
      'When someone signs up (customer app, Driver or the web) in a city where Divoox has not opened, or that has no Zone Manager, they see a thank-you and the invitation “You can be the Zone Manager.” If they fill out the short form, they show up here as “From sign-up.” Those who apply on the Zone Managers page show up as “From the website.”',
      'Every new candidate adds one to the menu number and you get an email with their details and the link to their file. Candidates marked as tests don’t count.',
      'At the top you filter by country and by city or area, and by status: “New,” “Called,” “Interview,” “Approved,” “Dismissed” or “All.” By default, whoever has been waiting longest for an answer comes first; approved or dismissed candidates go last. “Order: Most recent” puts the latest one first.',
      'Each candidate shows three tags in the list: their launch capital (by ranges, in US dollars), where it would come from (their own, with a partner, with a loan, or not yet) and when they could start. Those who applied with the previous form don’t have them.',
      'The file of someone who came from sign-up has their mobile number or email, city, experience, whether they know drivers or taxi or motorcycle groups, the hours they can dedicate, how much they would invest in local advertising (by ranges), why they are interested and the best time to call them. Someone who came from the website also has their ID or tax ID, their shop and their social media.',
      'Below is their “Entrepreneur profile”: their capital, where it would come from, when they start, whether they live in the city and for how long, what they do, whether they have led a team, whether they have their own business, how many businesses they know, whether they have a shop or service point and whether they have a vehicle. They checked that the capital is theirs and they invest it in their own operation: Divoox charges nothing to join, and that is never asked of them.',
      '“Emails to the candidate” shows what they received and when. When they apply they get “We received your application.” Moving them to “Interview” sends the invitation to a call, and moving them to “Dismissed” sends a kind thank-you, never “you don’t qualify.” Before changing the status the panel asks you to confirm, because it writes to the person. Each email goes out only once even if you change the status several times. If they left no email, the file says “no email left: call them.”',
      'Call them at the time they asked for and move them to “Called”: the menu number goes down. Then “Interview,” and finally “Approved” or “Dismissed.” The internal note keeps what was discussed.',
      '“Demand by area” counts, per city, how many people signed up (customers, drivers and businesses) where there is no service or no Zone Manager, and how many candidates there are. The city with the most people comes first: that is where to look for a Zone Manager first. “See candidates” opens that city’s list.',
      'Approving does NOT appoint anyone as Zone Manager. Richard, or someone he authorizes, gives the role in their file under Verifications, Drivers or Customers → “Make Zone Manager,” choosing the zone.',
      'Apart from those three emails to each candidate, nothing is sent to anyone else from here: an email or text to many people is decided separately by Management.',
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
        'The file of a candidate who came from sign-up: mobile number, city, experience, local advertising, best time to call, hours a day, whether they know drivers and why they want the role, with the buttons to change the status.',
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
    ],
    pasos: [
      'Open People → “Zone Manager candidates.”',
      'Check “Demand by area” to see which city goes first.',
      'Open a new candidate and call them at the time they asked for.',
      'Move them to “Called,” then “Interview,” and leave a note of what was discussed.',
      'When you decide, mark them “Approved” or “Dismissed.” To give them the role, use “Make Zone Manager” in their file.',
    ],
    nota: 'The role’s percentages and terms are discussed with the person: they are never written on the website or in the form.',
  },
};
