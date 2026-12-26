/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia: «que nazca cerrado y que con el toggle yo
 * pueda poner qué ve y qué no ve cualquier gerente») — todos los países. El catálogo ÚNICO de lo que
 * un gerente puede ver o hacer en su panel además de lo de siempre (vender saldo, pagar, su equipo).
 *
 * Reglas del catálogo:
 * - Todo permiso NACE CERRADO para todos: sin fila en `permisos_gerente`, no lo tiene nadie.
 * - Solo el superadministrador lo enciende y lo apaga, persona por persona (o una ciudad o un papel
 *   entero de una vez). Cada cambio queda en la bitácora con quién, a quién, qué y cuándo.
 * - `construido: false` = declarado y cerrado: su pantalla todavía no existe y el servidor NO deja
 *   encenderlo. No se muestra en el panel del superadministrador hasta que exista.
 * - «kyc» es la palanca de siempre (C-PALANCA-KYC): vive en sus columnas `puede_kyc`, con sus valores
 *   de fábrica (Gerente de Zona encendido, gerente de operaciones apagado). Aquí solo se muestra junto
 *   a las demás; su comportamiento y sus valores no cambian.
 */
export type PapelGerencia = 'gerente' | 'operaciones';

export type AlcancePermiso = 'zonas' | 'pais';

export type PermisoGerente = {
  clave: string;
  nombre: { es: string; en: string };
  descripcion: { es: string; en: string };
  /** A qué papeles se les puede encender. */
  papeles: readonly PapelGerencia[];
  /** ¿Ya existe su pantalla y su ruta? Solo estos se pueden encender. */
  construido: boolean;
  /**
   * ¿Se puede abrir a todo el país? (la gerencia nacional: hoy no existe como papel; cuando exista es
   * un gerente con este permiso en alcance «país»). Sin esto, siempre son solo sus ciudades.
   */
  conAlcancePais?: boolean;
  /** Este permiso solo sirve con otro encendido (se dice en la pantalla). */
  requiere?: string;
  /**
   * C-DELEGAR-GERENTE: el Gerente de Zona puede pasarlo a su equipo de operaciones (solo si él lo
   * tiene). Nunca lo de dinero ni los datos de contacto: esos solo los da Divoox.
   */
  delegable?: boolean;
};

export const PERMISO_KYC = 'kyc';
export const PERMISO_REGISTROS = 'registros.ver';
export const PERMISO_REGISTROS_CONTACTO = 'registros.contacto';
export const PERMISO_SOPORTE = 'soporte.ver';
/** C-COMERCIOS-DEL-GERENTE: la lista de comercios de su ciudad y en qué va cada uno. */
export const PERMISO_COMERCIOS = 'comercios.ver';
/**
 * C-CUPON-COMIDA-GERENTE: generar cupones de comida de un combo que el Gerente le compró a un
 * comercio de su ciudad. Solo el Gerente (es dinero: no se delega).
 */
export const PERMISO_CUPONES_COMIDA = 'comercios.cupones';
/** C-AVISOS-GENERALES: el Gerente de Zona escribe y manda avisos a los conductores de SU ciudad. */
export const PERMISO_AVISOS_CONDUCTORES = 'avisos.conductores';
/** C-KYC-ZONA: revisar y decidir las verificaciones de SU ciudad (la bandeja del superadmin). */
export const PERMISO_KYC_REVISAR = 'kyc.revisar';
/**
 * C-CORREGIR-NOMBRE: corregir el nombre mal escrito de un conductor de SU ciudad desde la ficha. Es un
 * dato de identidad: se enciende aparte de «revisar verificaciones», persona por persona, y no se delega.
 */
export const PERMISO_CORREGIR_NOMBRE = 'kyc.corregir_nombre';
/**
 * C-GERENTE-FICHA-SIN-ERRORES (17 dic 2026): los permisos del equipo con los que el puente de
 * verificaciones (C-KYC-ZONA) deja actuar al Gerente, y los ÚNICOS que el panel le da a la ficha: lo que
 * no está aquí (ver el dato personal completo, editar el equipo…) se esconde en su pantalla en vez de
 * dar un error «esto no es parte de tu ciudad». El servidor y el panel leen esta misma lista.
 */
export const PERMISOS_FICHA_GERENTE = [
  'kyc.ver',
  'kyc.decidir',
  'repartidores.ver',
  'repartidores.documentos',
  'repartidores.editar',
  'repartidores.gestionar',
  // Solo para «Envíales lo que falta por WhatsApp» a UNA persona de su ciudad.
  'tickets.responder',
] as const;
/** C-PANICO-PREGUNTA: atender los pánicos de los viajes de SU ciudad como un caso (respuesta, mapa, chat). */
export const PERMISO_PANICO_ZONA = 'panico.zona';
/** C-CARRERA-DE-PRUEBA: mandarle una carrera de prueba a UN conductor de su ciudad, desde el seguimiento. */
export const PERMISO_PROBAR_TIMBRE = 'timbre.probar';

export const PERMISOS_GERENTE: readonly PermisoGerente[] = [
  {
    clave: 'ficha.originales',
    nombre: {
      es: 'Ver fotos originales con registro de acceso',
      en: 'View original photos with access logging',
    },
    descripcion: {
      es: 'Ver fotos originales con registro de acceso en su zona. No concede aprobación ni pagos.',
      en: 'View original photos with access logging in their zone. Does not grant approval or payout rights.',
    },
    papeles: ['gerente'],
    construido: true,
    requiere: 'ficha.estado',
  },
  {
    clave: 'ficha.corregir',
    nombre: {
      es: 'Pedir correcciones con plazo al conductor',
      en: 'Request document corrections with a deadline',
    },
    descripcion: {
      es: 'Pedir correcciones con plazo al conductor en su zona. No concede aprobación ni pagos.',
      en: 'Request document corrections with a deadline in their zone. Does not grant approval or payout rights.',
    },
    papeles: ['gerente'],
    construido: true,
    requiere: 'ficha.estado',
  },
  {
    clave: 'ficha.pago',
    nombre: {
      es: 'Consultar el estado del retiro sin datos bancarios',
      en: 'Check withdrawal status without bank details',
    },
    descripcion: {
      es: 'Consultar el estado del retiro sin datos bancarios en su zona. No concede aprobación ni pagos.',
      en: 'Check withdrawal status without bank details in their zone. Does not grant approval or payout rights.',
    },
    papeles: ['gerente'],
    construido: true,
    requiere: 'ficha.estado',
  },
  {
    clave: 'ficha.estado',
    nombre: { es: 'Consultar fichas y requisitos', en: 'Look up drivers and requirements' },
    descripcion: {
      es: 'Consultar fichas y requisitos en su zona. No concede aprobación ni pagos.',
      en: 'Look up drivers and requirements in their zone. Does not grant approval or payout rights.',
    },
    papeles: ['gerente'],
    construido: true,
  },
  {
    clave: PERMISO_KYC,
    nombre: { es: 'Puede verificar conductores (KYC)', en: 'Can verify drivers (KYC)' },
    descripcion: {
      es: 'Registra conductores y hace la verificación en persona: cédula, cara y papeles.',
      en: 'Registers drivers and does the in-person verification: ID, face and papers.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: true,
  },
  {
    clave: PERMISO_REGISTROS,
    nombre: { es: 'Ver registros de su ciudad', en: 'See sign-ups in their city' },
    descripcion: {
      es: 'Cuántos clientes, conductores y comercios se registraron hoy, ayer, en siete y treinta días y en total, la curva por día, cuántos confirmaron el celular y cuántos conductores están aprobados. Solo de sus ciudades.',
      en: 'How many customers, drivers and businesses signed up today, yesterday, in seven and thirty days and in total, the daily curve, how many confirmed their phone and how many drivers are approved. Only for their cities.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: true,
    conAlcancePais: true,
  },
  {
    clave: PERMISO_REGISTROS_CONTACTO,
    nombre: {
      es: 'Ver celular y correo de los registrados',
      en: 'See phone and email of new sign-ups',
    },
    descripcion: {
      es: 'En la lista de registros recientes, además del nombre y la fecha, ve el celular y el correo de cada persona. Si también ve los comercios de su ciudad, ve además el teléfono de cada comercio.',
      en: 'In the list of recent sign-ups, besides the name and the date, they see each person’s phone and email. If they also see the businesses in their city, they see each business’s phone too.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    requiere: PERMISO_REGISTROS,
  },
  {
    // C-SOPORTE-GERENTE (13 dic 2026, Richard: «que cada gerente de zona tenga esa bandeja de entrada
    // con los mensajes para responder… si ellos no responden, yo debo responder»).
    clave: PERMISO_SOPORTE,
    nombre: {
      es: 'Atender el soporte de su ciudad',
      en: 'Handle support in their city',
    },
    descripcion: {
      es: 'Su bandeja «Soporte»: las conversaciones de clientes y conductores de su ciudad que Camila dejó para una persona. Responde por la misma vía por la que le escribieron y marca resuelto. Si pasan tres horas sin respuesta, el caso sube a Divoox.',
      en: 'Their “Support” inbox: conversations from customers and drivers in their city that Camila left for a person. They reply through the same channel the person used and mark it solved. If three hours go by without a reply, the case goes up to Divoox.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: true,
  },
  {
    clave: PERMISO_AVISOS_CONDUCTORES,
    nombre: {
      es: 'Mandar avisos a los conductores de su ciudad',
      en: 'Send notices to drivers in their city',
    },
    descripcion: {
      es: 'Escribe un aviso en español y en inglés y lo manda (ahora o programado) a los conductores de su ciudad: les llega al celular y queda en «Avisos» de Divoox Driver. Nunca a otra ciudad.',
      en: 'Writes a notice in Spanish and English and sends it (now or scheduled) to the drivers in their city: it reaches their phone and stays in “Inbox” in Divoox Driver. Never to another city.',
    },
    papeles: ['gerente'],
    construido: true,
  },
  // C-KYC-ZONA (15 dic 2026, Richard por Gerencia): los Gerentes revisan la verificación de su ciudad.
  {
    // C-KYC-ZONA: la MISMA bandeja de Verificaciones del superadministrador, recortada a su ciudad.
    clave: PERMISO_KYC_REVISAR,
    nombre: {
      es: 'Revisar las verificaciones de su ciudad',
      en: 'Review verifications in their city',
    },
    descripcion: {
      es: 'Revisa y decide los documentos de los conductores de su ciudad (identidad, cara, licencia, seguro y vehículo), igual que Verificaciones de Divoox. La revisión automática va primero: le llegan solo los casos que el sistema no pudo aprobar solo. Cada decisión queda a su nombre.',
      en: 'Reviews and decides the documents of drivers in their city (ID, face, license, insurance and vehicle), the same as Divoox Verifications. Automatic review goes first: they only get the cases the system could not approve on its own. Every decision is logged under their name.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: true,
  },
  // C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia): nace cerrado y solo sirve con el de revisar.
  {
    clave: PERMISO_CORREGIR_NOMBRE,
    nombre: {
      es: 'Corregir el nombre de un conductor de su ciudad',
      en: 'Fix the name of a driver in their city',
    },
    descripcion: {
      es: 'En la ficha de verificación, corrige el nombre de un conductor de su ciudad cuando lo escribió mal (una letra cambiada, un apellido que falta). Tiene que escribir el motivo. Queda anotado quién lo cambió, el nombre de antes y el nuevo, y el conductor recibe un aviso.',
      en: 'On the verification file, fixes the name of a driver in their city when it was typed wrong (a swapped letter, a missing surname). A reason is required. Who changed it, the old name and the new one are logged, and the driver gets a notice.',
    },
    papeles: ['gerente'],
    construido: true,
    requiere: PERMISO_KYC_REVISAR,
  },
  // C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
  // de zona»): la misma tarjeta de emergencia del superadmin, recortada a su ciudad, con la misma guía.
  {
    clave: PERMISO_PANICO_ZONA,
    nombre: {
      es: 'Atender los pánicos de su ciudad',
      en: 'Handle panic alerts in their city',
    },
    descripcion: {
      es: 'Su pestaña «Pánico»: cada vez que alguien de un viaje de su ciudad toca el botón de pánico, ve si respondió «Fue sin querer» o «Necesito ayuda», el mapa, el botón para llamar y un chat por el canal oficial de Divoox con preguntas listas. Lo cierra eligiendo qué pasó.',
      en: 'Their “Panic” tab: every time someone on a ride in their city taps the panic button, they see whether they answered “It was an accident” or “I need help”, the map, a call button and a chat through the official Divoox channel with ready-made questions. They close it by choosing what happened.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: true,
  },
  // C-CARRERA-DE-PRUEBA (26 dic 2026, Richard): saber de verdad si a un conductor le suenan las ofertas.
  {
    clave: PERMISO_PROBAR_TIMBRE,
    nombre: {
      es: 'Mandar una carrera de prueba a un conductor de su ciudad',
      en: 'Send a test ride to a driver in their city',
    },
    descripcion: {
      es: 'En el seguimiento de conductores, le manda una oferta de prueba a un conductor de su ciudad que está conectado, para saber si le llega. No es un viaje: no mueve dinero ni cuenta para nada. Ve si la aceptó, en cuántos segundos, o qué falló. Máximo tres por conductor al día.',
      en: 'In driver follow-up, sends a test offer to a driver in their city who is online, to find out if it reaches them. It is not a ride: it moves no money and counts for nothing. They see whether it was accepted, in how many seconds, or what failed. At most three per driver per day.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
    delegable: false,
  },
  // ───── Declarados y cerrados: su pantalla no existe todavía (no se pueden encender) ─────
  {
    clave: 'origen.ver',
    nombre: { es: 'Ver de dónde llegan los registros', en: 'See where sign-ups come from' },
    descripcion: {
      es: 'Cuántos registros de su ciudad llegaron por anuncios, por su código o directo, y cuántos ya hicieron su primer viaje.',
      en: 'How many sign-ups in their city came from ads, from their code or directly, and how many already took their first ride.',
    },
    papeles: ['gerente'],
    construido: false,
    conAlcancePais: true,
  },
  {
    clave: 'viajes.activos',
    nombre: { es: 'Carreras en curso', en: 'Active rides' },
    descripcion: {
      es: 'Cantidad de carreras asignadas y en curso en la ciudad base, sin datos personales.',
      en: 'Assigned and ongoing ride counts in the home city, without personal data.',
    },
    papeles: ['operaciones'],
    construido: true,
  },
  {
    clave: 'flota.mapa',
    nombre: { es: 'Mapa de conductores', en: 'Driver map' },
    descripcion: {
      es: 'Conductores conectados con GPS reciente en la ciudad base, sin teléfonos ni nombres.',
      en: 'Online drivers with recent GPS in the home city, without names or phone numbers.',
    },
    papeles: ['operaciones'],
    construido: true,
  },
  {
    clave: 'pedidos.ver',
    nombre: {
      es: 'Ver viajes y pedidos en curso de su ciudad',
      en: 'See rides and orders in progress in their city',
    },
    descripcion: {
      es: 'La lista de viajes y pedidos que están pasando ahora en su ciudad, con su estado. Sin datos de pago.',
      en: 'The list of rides and orders happening now in their city, with their status. No payment data.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: false,
    conAlcancePais: true,
  },
  {
    clave: 'saldos.ver',
    nombre: {
      es: 'Ver el saldo de los conductores de su ciudad',
      en: 'See the balance of drivers in their city',
    },
    descripcion: {
      es: 'Cuánto saldo tiene cada conductor de su ciudad y quién se quedó sin saldo para trabajar.',
      en: 'How much balance each driver in their city has and who ran out of balance to work.',
    },
    papeles: ['gerente'],
    construido: false,
  },
  {
    clave: 'campanas.ver',
    nombre: {
      es: 'Ver las campañas y regalos de su ciudad',
      en: 'See campaigns and gifts in their city',
    },
    descripcion: {
      es: 'Los regalos de bienvenida entregados y los cupos de campaña que le quedan a su ciudad.',
      en: 'The welcome gifts given and the campaign slots left for their city.',
    },
    papeles: ['gerente'],
    construido: false,
    conAlcancePais: true,
  },
  {
    clave: PERMISO_COMERCIOS,
    nombre: { es: 'Ver los comercios de su ciudad', en: 'See the businesses in their city' },
    descripcion: {
      es: 'La lista de comercios de su ciudad: cuáles están en revisión, cuáles ya se aprobaron y todavía no cargaron su carta, cuántos productos tiene cada uno y si están abiertos.',
      en: 'The list of businesses in their city: which are under review, which were approved and have not added their menu yet, how many items each one has and whether they are open.',
    },
    papeles: ['gerente', 'operaciones'],
    construido: true,
  },
  {
    clave: PERMISO_CUPONES_COMIDA,
    nombre: {
      es: 'Regalar cupones de comida de un comercio',
      en: 'Give out food coupons for a business',
    },
    descripcion: {
      es: 'Después de comprarle combos a un comercio de su ciudad, genera los cupones con el nombre del combo, su precio, cuántos son y hasta cuándo sirven, y los manda por WhatsApp o los imprime. Tiene que adjuntar la captura del pago al comercio. Divoox no mueve dinero: solo queda anotado.',
      en: 'After buying combos from a business in their city, they generate the coupons with the combo name, its price, how many and until when they are valid, and send them on WhatsApp or print them. They must attach the proof of payment to the business. Divoox moves no money: it is only recorded.',
    },
    papeles: ['gerente'],
    construido: true,
    requiere: PERMISO_COMERCIOS,
  },
];

export const permisoGerente = (clave: string): PermisoGerente | undefined =>
  PERMISOS_GERENTE.find((p) => p.clave === clave);

/** Los que ya tienen pantalla: los únicos que se muestran y se pueden encender. */
export const PERMISOS_GERENTE_CONSTRUIDOS = PERMISOS_GERENTE.filter((p) => p.construido);

/** C-DELEGAR-GERENTE: lo que el Gerente de Zona puede pasar a su equipo de operaciones. */
export const PERMISOS_DELEGABLES = PERMISOS_GERENTE.filter((p) => p.construido && p.delegable);
