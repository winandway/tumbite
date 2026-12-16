import type { Idioma } from './idiomas';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por Gerencia). Quien se registra en una zona sin
 * servicio o sin Gerente de Zona nunca lee «no hay servicio» ni «no hay gerente»: lee un agradecimiento
 * y la invitación a ser el Gerente de Zona, con un formulario corto. Los valores fijos y los textos
 * viven aquí, una sola vez, para la web, las tres apps, el servidor y el panel. Todos los países.
 */

/** Por qué se invita: su ciudad todavía no tiene servicio, o lo tiene pero sin Gerente de Zona. */
export type MotivoInvitacionGerente = 'sin_servicio' | 'sin_gerente';

export type InvitacionGerente = { motivo: MotivoInvitacionGerente; zona: string };

export const AREAS_CANDIDATO = ['transporte', 'ventas', 'equipos', 'negocios', 'ninguna'] as const;
export type AreaCandidato = (typeof AREAS_CANDIDATO)[number];

/** Rangos, nunca montos exactos obligatorios. En dólares para que se lean igual en todos los países. */
export const INVERSION_CANDIDATO = ['no', 'hasta_100', '100_500', 'mas_500', 'hablarlo'] as const;
export type InversionCandidato = (typeof INVERSION_CANDIDATO)[number];

export const HORARIO_CANDIDATO = ['manana', 'tarde', 'noche', 'cualquiera'] as const;
export type HorarioCandidato = (typeof HORARIO_CANDIDATO)[number];

export const HORAS_CANDIDATO = ['1-2', '3-4', '5-6', 'completo'] as const;
export type HorasCandidato = (typeof HORAS_CANDIDATO)[number];

type Par = { es: string; en: string };

export const TEXTO_AREA: Record<AreaCandidato, Par> = {
  transporte: { es: 'Transporte o reparto', en: 'Transportation or delivery' },
  ventas: { es: 'Ventas', en: 'Sales' },
  equipos: { es: 'Liderar equipos', en: 'Leading teams' },
  negocios: { es: 'Tener o manejar un negocio', en: 'Owning or running a business' },
  ninguna: { es: 'Ninguna de estas todavía', en: 'None of these yet' },
};

export const TEXTO_INVERSION: Record<InversionCandidato, Par> = {
  no: { es: 'Por ahora no', en: 'Not for now' },
  hasta_100: { es: 'Hasta 100 US$ al mes', en: 'Up to US$100 a month' },
  '100_500': { es: 'Entre 100 y 500 US$ al mes', en: 'US$100 to US$500 a month' },
  mas_500: { es: 'Más de 500 US$ al mes', en: 'More than US$500 a month' },
  hablarlo: { es: 'Prefiero hablarlo', en: 'I’d rather talk about it' },
};

export const TEXTO_HORARIO: Record<HorarioCandidato, Par> = {
  manana: { es: 'En la mañana', en: 'In the morning' },
  tarde: { es: 'En la tarde', en: 'In the afternoon' },
  noche: { es: 'En la noche', en: 'In the evening' },
  cualquiera: { es: 'A cualquier hora', en: 'Any time' },
};

export const TEXTO_HORAS_CANDIDATO: Record<HorasCandidato, Par> = {
  '1-2': { es: '1 a 2 horas al día', en: '1 to 2 hours a day' },
  '3-4': { es: '3 a 4 horas al día', en: '3 to 4 hours a day' },
  '5-6': { es: '5 a 6 horas al día', en: '5 to 6 hours a day' },
  completo: { es: 'Tiempo completo', en: 'Full time' },
};

/** El texto de un valor fijo en el idioma pedido (el valor tal cual si no está en la tabla). */
export function textoDe(tabla: Record<string, Par>, k: string, idioma: Idioma): string {
  const par = Object.entries(tabla).find(([c]) => c === k)?.[1];
  return par ? (idioma === 'en' ? par.en : par.es) : k;
}

/**
 * El mensaje amable después de registrarse. En positivo, sin «pronto» ni «beta», y nunca «no hay
 * gerente» ni «no hay servicio» (C-CANDIDATO-GERENTE).
 */
export function mensajeInvitacionGerente(inv: InvitacionGerente, idioma: Idioma) {
  const z = inv.zona;
  if (idioma === 'en')
    return inv.motivo === 'sin_servicio'
      ? {
          titulo: 'Thanks for signing up!',
          texto: `You’re one of the first in ${z}. We’ll let you know as soon as Divoox arrives here.`,
          pregunta: `Want to bring Divoox to ${z}?`,
          boton: 'You can be the Zone Manager →',
        }
      : {
          titulo: 'Thanks for signing up!',
          texto: `You’re one of the first to use Divoox in ${z}.`,
          pregunta: `Want to grow Divoox in ${z}?`,
          boton: 'You can be the Zone Manager →',
        };
  return inv.motivo === 'sin_servicio'
    ? {
        titulo: '¡Gracias por registrarte!',
        texto: `Eres de los primeros en ${z}. Te avisamos apenas Divoox llegue aquí.`,
        pregunta: `¿Quieres traer Divoox a ${z}?`,
        boton: 'Puedes ser el Gerente de Zona →',
      }
    : {
        titulo: '¡Gracias por registrarte!',
        texto: `Eres de los primeros en usar Divoox en ${z}.`,
        pregunta: `¿Quieres hacer crecer Divoox en ${z}?`,
        boton: 'Puedes ser el Gerente de Zona →',
      };
}

/** Los textos del formulario corto «Sé el Gerente de Zona de {zona}» (apps y web). */
export function textosFormularioCandidato(zona: string, idioma: Idioma) {
  const en = idioma === 'en';
  return {
    titulo: en ? `Be the Zone Manager for ${zona}` : `Sé el Gerente de Zona de ${zona}`,
    intro: en
      ? 'A Zone Manager welcomes and organizes the drivers, businesses and customers of their city, and earns from the activity of their team. Tell us a little about you and we’ll call you.'
      : 'El Gerente de Zona recibe y organiza a los conductores, negocios y clientes de su ciudad, y gana con el movimiento de su equipo. Cuéntanos un poco de ti y te llamamos.',
    nombre: en ? 'Your full name' : 'Tu nombre y apellido',
    celular: en ? 'Mobile number' : 'Celular',
    correo: en ? 'Email' : 'Correo',
    contactoAyuda: en
      ? 'Leave at least one: your mobile or your email.'
      : 'Deja al menos uno: tu celular o tu correo.',
    pais: en ? 'Country' : 'País',
    zona: en ? 'City or area' : 'Ciudad o zona',
    areas: en ? 'What experience do you have?' : '¿Qué experiencia tienes?',
    areasAyuda: en ? 'Choose all that apply.' : 'Elige todas las que apliquen.',
    conoce: en
      ? 'Do you know drivers or taxi or motorcycle groups in your area?'
      : '¿Conoces conductores o grupos de taxi o moto en tu zona?',
    conoceDetalle: en ? 'Tell us which ones (optional)' : 'Cuéntanos cuáles (opcional)',
    si: en ? 'Yes' : 'Sí',
    no: 'No',
    horas: en ? 'How much time could you give it?' : '¿Cuánto tiempo le puedes dedicar?',
    inversion: en
      ? 'Would you invest in local advertising?'
      : '¿Estarías dispuesto a invertir en publicidad local?',
    porque: en ? 'Why are you interested?' : '¿Por qué te interesa?',
    horario: en ? 'Best time to call you' : 'Mejor horario para llamarte',
    enviar: en ? 'Send' : 'Enviar',
    enviando: en ? 'Sending…' : 'Enviando…',
    listoTitulo: en ? 'We received your application' : 'Recibimos tu postulación',
    listoTexto: en
      ? `Thank you. Our management team will call you to talk about ${zona}.`
      : `Gracias. Nuestra Gerencia te va a llamar para conversar sobre ${zona}.`,
    cerrar: en ? 'Close' : 'Cerrar',
    ahoraNo: en ? 'Not now' : 'Ahora no',
  };
}

/** Lo que manda la app o la web al enviar el formulario corto. */
export type CandidatoGerenteEnvio = {
  nombre: string;
  celular: string;
  correo: string;
  pais: string;
  zona: string;
  areas: AreaCandidato[];
  conoceConductores: 'si' | 'no';
  conoceDetalle: string;
  horas: HorasCandidato;
  inversion: InversionCandidato;
  porque: string;
  horario: HorarioCandidato;
  idioma: Idioma;
  // C-CANDIDATO-CAPITAL: el perfil de emprendedor, plano (las versiones viejas de las apps no lo mandan).
} & Partial<PerfilCandidato>;

// ─────────── C-CANDIDATO-CAPITAL (16 dic 2026, orden de Richard por Gerencia) ───────────
//
// El perfil de emprendedor del candidato: si vive en su ciudad, a qué se dedica, si ha dirigido un
// equipo, si tiene negocio, cuántos comercios conoce, si tiene un punto de atención y vehículo, con
// cuánto capital de lanzamiento cuenta, de dónde saldría y cuándo podría empezar. Todo en rangos.
// REGLA (no se publica): el dinero NUNCA se le paga a Divoox y Divoox no cobra cuota de entrada. El
// capital es del Gerente y lo invierte en su propia operación. Ningún texto dice «gratis» ni
// «franquicia» ni pone un monto fijo.

export const RESIDENCIA_CANDIDATO = ['no_vivo', 'menos_1', '1_5', 'mas_5'] as const;
export const OCUPACION_CANDIDATO = ['empleado', 'negocio_propio', 'independiente', 'otro'] as const;
export const EQUIPO_CANDIDATO = ['nunca', '1_5', '6_20', '21_50', 'mas_50'] as const;
export const COMERCIOS_CANDIDATO = ['ninguno', '1_5', '6_20', 'mas_20'] as const;
export const CAPITAL_CANDIDATO = [
  'menos_1000',
  '1000_3000',
  '3000_5000',
  '5000_10000',
  'mas_10000',
] as const;
export const ORIGEN_CAPITAL = ['propio', 'socio', 'prestamo', 'no_tengo'] as const;
export const INICIO_CANDIDATO = ['ya', 'un_mes', 'tres_meses'] as const;

export type CapitalCandidato = (typeof CAPITAL_CANDIDATO)[number];
export type OrigenCapital = (typeof ORIGEN_CAPITAL)[number];
export type InicioCandidato = (typeof INICIO_CANDIDATO)[number];

/** Lo que agrega el perfil de emprendedor (lo mandan la web y las apps). */
export type PerfilCandidato = {
  residencia: (typeof RESIDENCIA_CANDIDATO)[number];
  ocupacion: (typeof OCUPACION_CANDIDATO)[number];
  equipo: (typeof EQUIPO_CANDIDATO)[number];
  negocio: 'si' | 'no';
  negocioCual: string;
  comercios: (typeof COMERCIOS_CANDIDATO)[number];
  punto: 'si' | 'no';
  vehiculo: 'si' | 'no';
  capital: CapitalCandidato;
  origenCapital: OrigenCapital;
  inicio: InicioCandidato;
  aceptaCapital: boolean;
};

/** Las opciones de cada pregunta del perfil, con su texto en los dos idiomas. */
export const OPCIONES_PERFIL: {
  residencia: Record<PerfilCandidato['residencia'], Par>;
  ocupacion: Record<PerfilCandidato['ocupacion'], Par>;
  equipo: Record<PerfilCandidato['equipo'], Par>;
  comercios: Record<PerfilCandidato['comercios'], Par>;
  capital: Record<CapitalCandidato, Par>;
  origenCapital: Record<OrigenCapital, Par>;
  inicio: Record<InicioCandidato, Par>;
} = {
  residencia: {
    no_vivo: { es: 'No vivo en esa ciudad', en: 'I don’t live in that city' },
    menos_1: { es: 'Sí, desde hace menos de un año', en: 'Yes, for less than a year' },
    '1_5': { es: 'Sí, desde hace 1 a 5 años', en: 'Yes, for 1 to 5 years' },
    mas_5: { es: 'Sí, desde hace más de 5 años', en: 'Yes, for more than 5 years' },
  },
  ocupacion: {
    empleado: { es: 'Empleado', en: 'Employee' },
    negocio_propio: { es: 'Negocio propio', en: 'My own business' },
    independiente: { es: 'Independiente', en: 'Self-employed' },
    otro: { es: 'Otro', en: 'Other' },
  },
  equipo: {
    nunca: { es: 'No he dirigido un equipo', en: 'I haven’t led a team' },
    '1_5': { es: 'Sí, de 1 a 5 personas', en: 'Yes, 1 to 5 people' },
    '6_20': { es: 'Sí, de 6 a 20 personas', en: 'Yes, 6 to 20 people' },
    '21_50': { es: 'Sí, de 21 a 50 personas', en: 'Yes, 21 to 50 people' },
    mas_50: { es: 'Sí, de más de 50 personas', en: 'Yes, more than 50 people' },
  },
  comercios: {
    ninguno: { es: 'Todavía ninguno', en: 'None yet' },
    '1_5': { es: 'De 1 a 5', en: '1 to 5' },
    '6_20': { es: 'De 6 a 20', en: '6 to 20' },
    mas_20: { es: 'Más de 20', en: 'More than 20' },
  },
  capital: {
    menos_1000: { es: 'Menos de 1.000 US$', en: 'Less than US$1,000' },
    '1000_3000': { es: '1.000 a 3.000 US$', en: 'US$1,000 to US$3,000' },
    '3000_5000': { es: '3.000 a 5.000 US$', en: 'US$3,000 to US$5,000' },
    '5000_10000': { es: '5.000 a 10.000 US$', en: 'US$5,000 to US$10,000' },
    mas_10000: { es: 'Más de 10.000 US$', en: 'More than US$10,000' },
  },
  origenCapital: {
    propio: { es: 'Propio', en: 'My own' },
    socio: { es: 'Con un socio', en: 'With a partner' },
    prestamo: { es: 'Con un préstamo', en: 'With a loan' },
    no_tengo: { es: 'Todavía no lo tengo', en: 'I don’t have it yet' },
  },
  inicio: {
    ya: { es: 'Ya', en: 'Right away' },
    un_mes: { es: 'En un mes', en: 'In a month' },
    tres_meses: { es: 'En tres meses', en: 'In three months' },
  },
};

/** El encabezado del formulario: qué es el cargo y qué prepara para el lanzamiento. */
export function encabezadoCandidato(ciudad: string, idioma: Idioma): [string, string] {
  const c = ciudad.trim();
  if (idioma === 'en')
    return [
      `Bring Divoox to your city. We’re looking for the Zone Manager for ${c || 'your city'}: the person who builds and leads the team of drivers, businesses and customers in their city, and earns from everything their team moves. It’s a role for entrepreneurs.`,
      'What the Zone Manager prepares for the launch: their team’s uniforms (shirts and, where it’s cold, jackets), local advertising (social media, flyers, events) and their service point. This takes launch capital of their own, which depends on the size of the city. Before starting, we study your city together and give you the estimated amount.',
    ];
  return [
    `Lleva Divoox a tu ciudad. Buscamos al Gerente de Zona de ${c || 'tu ciudad'}: la persona que arma y dirige el equipo de conductores, comercios y clientes de su ciudad, y gana con todo lo que su equipo mueve. Es un cargo para emprendedores.`,
    'Qué prepara el Gerente de Zona para el lanzamiento: los uniformes de su equipo (camisas y, donde hace frío, chaquetas), la publicidad local (redes sociales, volantes, eventos) y su punto de atención. Para eso hace falta un capital de lanzamiento propio, que depende del tamaño de la ciudad. Antes de arrancar hacemos juntos un estudio de tu ciudad y te damos el monto estimado.',
  ];
}

/** Las preguntas del perfil de emprendedor, en el idioma pedido. */
export function textosPerfilCandidato(idioma: Idioma) {
  const en = idioma === 'en';
  return {
    residencia: en
      ? 'Do you live in that city? For how long?'
      : '¿Vives en esa ciudad? ¿Desde hace cuánto?',
    ocupacion: en ? 'What do you do today?' : '¿A qué te dedicas hoy?',
    equipo: en
      ? 'Have you led a team? How many people?'
      : '¿Has dirigido un equipo? ¿De cuántas personas?',
    negocio: en
      ? 'Do you have, or have you had, your own business?'
      : '¿Tienes o has tenido un negocio propio?',
    negocioCual: en ? 'Which one?' : '¿Cuál?',
    comercios: en
      ? 'Do you know businesses or restaurants that would join?'
      : '¿Conoces comercios o restaurantes que se sumarían?',
    punto: en
      ? 'Do you have a shop, an office or a place to serve your team?'
      : '¿Tienes local, oficina o un punto donde atender a tu equipo?',
    vehiculo: en ? 'Do you have your own vehicle?' : '¿Tienes vehículo propio?',
    capital: en
      ? 'How much capital do you have for the launch?'
      : '¿Con cuánto capital cuentas para el lanzamiento?',
    capitalAyuda: en
      ? 'In US dollars, in every country.'
      : 'En dólares, en todos los países (también en Venezuela).',
    origenCapital: en ? 'Where would it come from?' : '¿De dónde saldría?',
    inicio: en ? 'When could you start?' : '¿Cuándo podrías empezar?',
    aceptaCapital: en
      ? 'I understand the launch capital is mine and I invest it in my own operation in my city.'
      : 'Entiendo que el capital de lanzamiento es mío y lo invierto en mi propia operación en mi ciudad.',
    aceptaCapitalFalta: en
      ? 'Check this box to send your application.'
      : 'Marca esta casilla para enviar tu postulación.',
    elegir: en ? 'Choose an option' : 'Elige una opción',
  };
}

/** El texto de una opción del perfil (el valor tal cual si no está). */
export function textoPerfil(
  pregunta: keyof typeof OPCIONES_PERFIL,
  valor: string,
  idioma: Idioma,
): string {
  // eslint-disable-next-line security/detect-object-injection -- pregunta es una unión cerrada de claves fijas
  return textoDe(OPCIONES_PERFIL[pregunta] as Record<string, Par>, valor, idioma);
}
