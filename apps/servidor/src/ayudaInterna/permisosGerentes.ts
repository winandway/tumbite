import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia) — todos los países. La sección «Permisos de
 * gerentes» del superadmin: qué ve cada gerente en su panel, con un interruptor por permiso. Ayuda
 * INTERNA (nunca va a Docs públicos: allí solo va lo que el gerente ve en «Registros»).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas con
 * `scripts/docs/capturas-permisos-gerentes.mjs` contra el servidor local, con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `permisos-gerentes-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const permisosGerentes: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'manager-permissions',
    titulo: 'Permisos de gerentes: qué ve cada gerente en su panel',
    resumen:
      'Desde «Permisos de gerentes» decides, persona por persona, qué ve cada Gerente de Zona y cada gerente de operaciones además de lo de siempre. Los gerentes de zona pueden consultar fichas y el estado del retiro y pedir correcciones. Las fotos originales requieren permiso individual o acceso de revisión. Cada cambio queda guardado con quién lo hizo y cuándo.',
    explicacion: [
      'Dónde está: menú, al final, en Sistema y configuración, «Permisos de gerentes». Solo lo mueve quien puede configurar el dinero de toda la empresa.',
      'La lista va por ciudad. En cada ciudad aparece su Gerente de Zona y, debajo, sus gerentes de operaciones. Cada persona tiene un interruptor por permiso: verde y «Encendido», o gris y «Apagado». Se guarda al tocarlo; no hay botón de guardar.',
      '«Puede verificar conductores (KYC)» es la palanca de siempre y ahora también vive aquí. Sus valores no cambiaron: el Gerente de Zona nace encendido y el gerente de operaciones nace apagado. Apagada, esa persona no registra ni verifica conductores; lo demás de su panel sigue igual.',
      '«Ver registros de su ciudad» le abre al gerente la pestaña «Registros» de su panel: cuántos clientes, conductores y comercios se registraron hoy, ayer, en siete y treinta días y en total, la curva por día, cuántos confirmaron el celular y cuántos conductores están aprobados. Ve solo sus ciudades. En la lista de los últimos registros ve el nombre, el tipo y la fecha.',
      '«Ver celular y correo de los registrados» es un permiso aparte: con él, en esa misma lista aparecen el celular y el correo de cada persona. Solo sirve con «Ver registros de su ciudad» encendido. Enciéndelo solo a quien de verdad va a llamar a la gente.',
      '«Ver los comercios de su ciudad» le abre al gerente la pestaña «Comercios» de su panel: los comercios de sus ciudades y en qué va cada uno. Arriba salen los que ya aprobamos y todavía no cargaron su carta, con los días que llevan así y cuántos recordatorios les enviamos; después los que tienen menos de tres productos, los que están en revisión y los que ya venden. Sirve para que el gerente los visite y los ayude a subir sus primeros productos. El teléfono del comercio solo aparece si esa persona tiene además «Ver celular y correo de los registrados».',
      'Con «Ver registros» encendido aparece «Qué ciudades ve». Nace en «Solo sus ciudades». «Todo su país» es para una gerencia nacional: esa persona ve los registros de todas las ciudades de su país.',
      '«Corregir el nombre de un conductor de su ciudad» le deja al Gerente de Zona, en la ficha de verificación, corregir el nombre de un conductor de su ciudad que lo escribió mal. Tiene que escribir el motivo, queda anotado a su nombre y el conductor recibe un aviso. Nace apagado y solo sirve con «Revisar las verificaciones de su ciudad» encendido. Enciéndelo solo a quien ya revisa documentos con cuidado.',
      '«Mandar una carrera de prueba a un conductor de su ciudad» le pone al gerente, en el seguimiento de conductores de su panel, el botón «Mandar carrera de prueba» y su resultado. Solo con conductores de su ciudad, conectados y libres, y tres por conductor al día como mucho. No es un viaje ni mueve dinero. Nace apagado; el Gerente de Zona puede pasárselo a su gerente de operaciones.',
      'Para no ir uno por uno, arriba está «Encender o apagar para varios»: eliges el permiso y a quiénes (todos los Gerentes de Zona, todos los gerentes de operaciones o todos los de una ciudad). Antes de guardar te dice a quiénes les va a cambiar y te pide confirmar. Solo cambia a quien no lo tenga ya así.',
      'Cada persona tiene su propio permiso: el del gerente de operaciones no depende del de su Gerente. Una persona nueva nace con todo apagado, menos la verificación de conductores del Gerente de Zona.',
      'Los días de «Registros» van con la hora de la ciudad del gerente: su «hoy» empieza a su medianoche. En «Campaña» los días van con la hora del servidor, así que el número de un día puede variar un poco entre las dos pantallas; los totales coinciden.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La pantalla Permisos de gerentes con una ciudad, su Gerente de Zona y su gerente de operaciones, y un interruptor por permiso que dice Encendido o Apagado.',
        'Un interruptor por permiso y por persona. Verde es encendido.',
      ),
      cap(
        'encendido',
        'es',
        'El permiso Ver registros de su ciudad encendido para un Gerente de Zona, con el aviso verde y el selector Qué ciudades ve en Solo sus ciudades.',
        'Al encenderlo lo dice en verde y aparece «Qué ciudades ve».',
      ),
      cap(
        'varios',
        'es',
        'El bloque Encender o apagar para varios con el permiso elegido, a quiénes, y la confirmación antes de guardar.',
        'Para toda una ciudad o todo un tipo de gerente, con confirmación.',
      ),
      cap(
        'celular',
        'es',
        'La misma pantalla en un celular: cada persona con sus interruptores, uno debajo del otro.',
        'En el celular se usa igual.',
      ),
    ],
    preguntas: [
      '¿Cómo le dejo ver los registros a un gerente?',
      '¿Dónde enciendo o apago que un gerente verifique conductores?',
      '¿Cómo enciendo un permiso para todos los gerentes de una ciudad?',
      '¿Un gerente puede ver los registros de otra ciudad?',
      '¿Quién ve el celular y el correo de los registrados?',
      '¿Cómo ve un gerente qué comercios de su ciudad no han subido su carta?',
      '¿Dónde queda guardado quién cambió un permiso?',
    ],
    pasos: [
      'Abre el menú y, en Sistema y configuración, toca «Permisos de gerentes».',
      'Busca la ciudad y a la persona.',
      'Toca el interruptor del permiso. En verde dice «Encendido»; el aviso confirma a quién se lo diste.',
      'Si esa persona debe ver todo el país, cambia «Qué ciudades ve» a «Todo su país».',
      'Para varios a la vez, usa «Encender o apagar para varios», elige el permiso y a quiénes, y confirma.',
    ],
    nota: 'A quién se le enciende cada permiso lo decide Richard, gerente por gerente. Nada se enciende solo.',
  },
  en: {
    id: 'manager-permissions',
    titulo: 'Manager permissions: what each manager sees in their panel',
    resumen:
      'From “Manager permissions” you decide, person by person, what each Zone Manager and each Operations Manager sees on top of the usual. Zone managers can check driver records and withdrawal status and request corrections. Original photos require individual access or review privileges. Each change is saved with who made it and when.',
    explicacion: [
      'Where it is: the menu, at the bottom, under System and settings, “Manager permissions”. Only someone who can configure money for the whole company can change it.',
      'The list is grouped by city. Each city shows its Zone Manager and, below, their Operations Managers. Each person has one switch per permission: green and “On”, or gray and “Off”. It saves when you tap it; there is no save button.',
      '“Can verify drivers (KYC)” is the same switch as before and now lives here too. Its values did not change: a Zone Manager starts on and an Operations Manager starts off. When off, that person can’t register or verify drivers; the rest of their panel stays the same.',
      '“See sign-ups in their city” opens the “Sign-ups” tab in the manager’s panel: how many customers, drivers and businesses signed up today, yesterday, in seven and thirty days and in total, the daily curve, how many confirmed their phone and how many drivers are approved. They see only their cities. In the list of latest sign-ups they see the name, the type and the date.',
      '“See phone and email of new sign-ups” is a separate permission: with it, that same list also shows each person’s phone and email. It only works with “See sign-ups in their city” turned on. Turn it on only for people who will actually call them.',
      '“See the businesses in their city” opens the “Businesses” tab in the manager’s panel: the businesses in their cities and where each one stands. At the top are the ones we already approved that have not added their menu yet, with how many days they have been like that and how many reminders we sent; then the ones with fewer than three items, the ones under review and the ones already selling. It lets the manager visit them and help them add their first items. The business phone only shows if that person also has “See phone and email of new sign-ups”.',
      'With “See sign-ups” on, “Which cities they see” appears. It starts at “Only their cities”. “Their whole country” is for a national manager: that person sees sign-ups for every city in their country.',
      '“Fix the name of a driver in their city” lets the Zone Manager, on the verification file, fix the name of a driver in their city who typed it wrong. A reason is required, it is logged under their name and the driver gets a notice. It starts off and only works with “Review verifications in their city” on. Turn it on only for someone who already reviews documents carefully.',
      '“Send a test ride to a driver in their city” gives the manager, in driver follow-up on their panel, the “Send test ride” button and its result. Only for drivers in their city who are online and free, at most three per driver per day. It isn’t a ride and moves no money. Off by default; the Zone Manager can pass it to their operations manager.',
      'So you don’t go one by one, “Turn on or off for several” sits at the top: choose the permission and who gets it (all Zone Managers, all Operations Managers, or everyone in one city). Before saving it tells you who will change and asks you to confirm. It only changes people who don’t already have it that way.',
      'Each person has their own permission: an Operations Manager’s doesn’t depend on their Zone Manager’s. A new person starts with everything off, except driver verification for a Zone Manager.',
      'Days in “Sign-ups” follow the manager’s city time: their “today” starts at their midnight. In “Campaign” days follow server time, so a single day’s number can differ slightly between the two screens; totals match.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The Manager permissions screen with a city, its Zone Manager and its Operations Manager, and one switch per permission that says On or Off.',
        'One switch per permission and per person. Green means on.',
      ),
      cap(
        'encendido',
        'en',
        'The See sign-ups in their city permission turned on for a Zone Manager, with the green notice and the Which cities they see selector set to Only their cities.',
        'Turning it on shows a green notice and “Which cities they see”.',
      ),
      cap(
        'varios',
        'en',
        'The Turn on or off for several block with the chosen permission, who gets it, and the confirmation before saving.',
        'For a whole city or a whole kind of manager, with confirmation.',
      ),
      cap(
        'celular',
        'en',
        'The same screen on a phone: each person with their switches, one below the other.',
        'It works the same on a phone.',
      ),
    ],
    preguntas: [
      'How do I let a manager see sign-ups?',
      'Where do I turn driver verification on or off for a manager?',
      'How do I turn a permission on for every manager in a city?',
      'Can a manager see sign-ups for another city?',
      'Who sees the phone and email of new sign-ups?',
      'How does a manager see which businesses in their city have not added their menu?',
      'Where is it recorded who changed a permission?',
    ],
    pasos: [
      'Open the menu and, under System and settings, tap “Manager permissions”.',
      'Find the city and the person.',
      'Tap the switch for the permission. Green says “On”; the notice confirms who got it.',
      'If that person should see the whole country, change “Which cities they see” to “Their whole country”.',
      'For several at once, use “Turn on or off for several”, choose the permission and who, and confirm.',
    ],
    nota: 'Richard decides who gets each permission, manager by manager. Nothing turns on by itself.',
  },
};
