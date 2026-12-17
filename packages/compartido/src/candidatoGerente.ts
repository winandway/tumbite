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
    horas: en ? 'How much time could you give it?' : '¿Cuánto tiempo le puedes dedicar?',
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
  horas: HorasCandidato;
  horario: HorarioCandidato;
  idioma: Idioma;
  // Lo que mandaban las versiones de las apps anteriores al perfil (C-CANDIDATO-CAPITAL): se sigue
  // aceptando, pero las nuevas mandan el perfil de emprendedor en su lugar.
  areas?: AreaCandidato[];
  conoceConductores?: 'si' | 'no';
  conoceDetalle?: string;
  inversion?: InversionCandidato;
  porque?: string;
} & Partial<PerfilCandidato>;

// ─────────── C-CANDIDATO-CAPITAL v2 (16 dic 2026, aprobado por Richard por Gerencia) ───────────
//
// La fuente es la página «antes y después» que Richard aprobó («ese formulario está muy bien… así como
// está bien»). El perfil de emprendedor junta lo necesario para saber a quién llamar primero, sin
// cerrarle la puerta a nadie: su experiencia dirigiendo gente, su estimado de lo que cuesta lanzar,
// la publicidad que ya pagó, su red en la ciudad, su empresa y su local, cuándo podría lanzar y su
// plan de los tres primeros meses.
// REGLAS (no se publican): el formulario NUNCA pregunta cuánto dinero tiene ni de dónde sale (eso se
// conversa en la entrevista); el dinero NUNCA se le paga a Divoox y Divoox no cobra cuota de entrada;
// ningún texto dice «gratis» ni «franquicia» ni pone un monto fijo; no se pregunta el nivel de estudios.

export const CARGO_CANDIDATO = [
  'dueno_empleados',
  'gerente',
  'independiente',
  'conductor_apps',
  'otro',
] as const;
export const A_CARGO_CANDIDATO = ['ninguna', '1_10', '11_50', 'mas_50'] as const;
export const ANIOS_CANDIDATO = ['menos_1', '1_3', 'mas_3'] as const;
/** El estimado del lanzamiento, en dólares (el último es «60.000 USD o más»). */
export const ESTIMADO_CANDIDATO = [
  '5000',
  '8000',
  '12000',
  '18000',
  '20000',
  '25000',
  '30000',
  '40000',
  '50000',
  '60000',
] as const;
export const PUBLICIDAD_CANDIDATO = ['redes', 'calle', 'ambas', 'nunca'] as const;
export const PUBLICIDAD_MES_CANDIDATO = ['menos_300', '300_1000', 'mas_1000'] as const;
export const CONDUCTORES_CANDIDATO = ['menos_20', '20_100', '100_300', 'mas_300'] as const;
export const COMERCIOS_CANDIDATO = ['ninguno', 'menos_10', '10_30', 'mas_30'] as const;
export const LINEAS_CANDIDATO = ['dirijo', 'conozco', 'no'] as const;
export const EMPRESA_CANDIDATO = ['si', 'personal', 'no'] as const;
export const LOCAL_CANDIDATO = ['si', 'puedo', 'no'] as const;
export const LANZAR_CANDIDATO = ['este_mes', '1_3', 'mas_adelante'] as const;
/** Lo que el equipo anota después de la entrevista: si cuenta con el monto del lanzamiento. */
export const CUENTA_MONTO = ['si', 'parte', 'no'] as const;
/** El plan de los tres primeros meses: obligatorio y con detalle. */
export const PLAN_MINIMO = 200;
export const PLAN_MAXIMO = 3000;

export type EstimadoCandidato = (typeof ESTIMADO_CANDIDATO)[number];
export type CuentaMonto = (typeof CUENTA_MONTO)[number];

/** Lo que agrega el perfil de emprendedor (lo mandan la web y las apps). */
export type PerfilCandidato = {
  cargo: (typeof CARGO_CANDIDATO)[number];
  aCargo: (typeof A_CARGO_CANDIDATO)[number];
  anios: (typeof ANIOS_CANDIDATO)[number];
  estimado: EstimadoCandidato;
  publicidad: (typeof PUBLICIDAD_CANDIDATO)[number];
  /** Vacío si nunca pagó publicidad. */
  publicidadMes: (typeof PUBLICIDAD_MES_CANDIDATO)[number] | '';
  conductores: (typeof CONDUCTORES_CANDIDATO)[number];
  comercios: (typeof COMERCIOS_CANDIDATO)[number];
  lineas: (typeof LINEAS_CANDIDATO)[number];
  empresa: (typeof EMPRESA_CANDIDATO)[number];
  local: (typeof LOCAL_CANDIDATO)[number];
  /** Opcional. */
  instagram: string;
  lanzar: (typeof LANZAR_CANDIDATO)[number];
  plan: string;
  aceptaCapital: boolean;
};

/** Las preguntas de opciones del perfil (todas menos el plan, Instagram y la casilla). */
export type PreguntaPerfil =
  | 'cargo'
  | 'aCargo'
  | 'anios'
  | 'estimado'
  | 'publicidad'
  | 'publicidadMes'
  | 'conductores'
  | 'comercios'
  | 'lineas'
  | 'empresa'
  | 'local'
  | 'lanzar';

/** «25.000» o «25,000», sin depender del Intl del teléfono. */
const miles = (n: number, sep: string) => {
  const cifras = String(Math.trunc(n));
  const grupos: string[] = [];
  for (let fin = cifras.length; fin > 0; fin -= 3)
    grupos.unshift(cifras.slice(Math.max(0, fin - 3), fin));
  return grupos.join(sep);
};

const ESTIMADOS = Object.fromEntries(
  ESTIMADO_CANDIDATO.map((v) => {
    const n = Number(v);
    const mas = v === '60000';
    return [
      v,
      {
        es: `${miles(n, '.')} USD${mas ? ' o más' : ''}`,
        en: `US$${miles(n, ',')}${mas ? ' or more' : ''}`,
      },
    ];
  }),
) as Record<EstimadoCandidato, Par>;

/** Las opciones de cada pregunta del perfil, con su texto en los dos idiomas. */
export const OPCIONES_PERFIL: { [K in PreguntaPerfil]: Record<string, Par> } = {
  cargo: {
    dueno_empleados: { es: 'Dueño de negocio con empleados', en: 'Business owner with employees' },
    gerente: { es: 'Gerente o supervisor', en: 'Manager or supervisor' },
    independiente: { es: 'Independiente', en: 'Self-employed' },
    conductor_apps: { es: 'Conductor de apps', en: 'Rideshare or delivery driver' },
    otro: { es: 'Otro', en: 'Other' },
  },
  aCargo: {
    ninguna: { es: 'Ninguna', en: 'None' },
    '1_10': { es: '1 a 10', en: '1 to 10' },
    '11_50': { es: '11 a 50', en: '11 to 50' },
    mas_50: { es: 'Más de 50', en: 'More than 50' },
  },
  anios: {
    menos_1: { es: 'Menos de 1', en: 'Less than 1' },
    '1_3': { es: '1 a 3', en: '1 to 3' },
    mas_3: { es: 'Más de 3', en: 'More than 3' },
  },
  estimado: ESTIMADOS,
  publicidad: {
    redes: { es: 'Sí, en redes sociales', en: 'Yes, on social media' },
    calle: { es: 'Sí, en calle o radio', en: 'Yes, on the street or radio' },
    ambas: { es: 'Las dos', en: 'Both' },
    nunca: { es: 'Nunca', en: 'Never' },
  },
  publicidadMes: {
    menos_300: { es: 'Menos de 300 USD', en: 'Less than US$300' },
    '300_1000': { es: '300 a 1.000 USD', en: 'US$300 to US$1,000' },
    mas_1000: { es: 'Más de 1.000 USD', en: 'More than US$1,000' },
  },
  conductores: {
    menos_20: { es: 'Menos de 20', en: 'Fewer than 20' },
    '20_100': { es: '20 a 100', en: '20 to 100' },
    '100_300': { es: '100 a 300', en: '100 to 300' },
    mas_300: { es: 'Más de 300', en: 'More than 300' },
  },
  comercios: {
    ninguno: { es: 'Ninguno', en: 'None' },
    menos_10: { es: 'Menos de 10', en: 'Fewer than 10' },
    '10_30': { es: '10 a 30', en: '10 to 30' },
    mas_30: { es: 'Más de 30', en: 'More than 30' },
  },
  lineas: {
    dirijo: { es: 'Sí, dirijo una', en: 'Yes, I run one' },
    conozco: { es: 'Conozco a varios', en: 'I know several' },
    no: { es: 'No', en: 'No' },
  },
  empresa: {
    si: { es: 'Sí', en: 'Yes' },
    personal: { es: 'Personal (firma personal)', en: 'Sole proprietorship' },
    no: { es: 'No', en: 'No' },
  },
  local: {
    si: { es: 'Sí, propio o alquilado', en: 'Yes, owned or rented' },
    puedo: { es: 'Lo puedo conseguir', en: 'I can get one' },
    no: { es: 'No', en: 'No' },
  },
  lanzar: {
    este_mes: { es: 'Este mes', en: 'This month' },
    '1_3': { es: 'En 1 a 3 meses', en: 'In 1 to 3 months' },
    mas_adelante: { es: 'Más adelante', en: 'Later on' },
  },
};

/** Los valores de cada pregunta de opciones, en su orden. */
export const VALORES_PERFIL: { [K in PreguntaPerfil]: readonly string[] } = {
  cargo: CARGO_CANDIDATO,
  aCargo: A_CARGO_CANDIDATO,
  anios: ANIOS_CANDIDATO,
  estimado: ESTIMADO_CANDIDATO,
  publicidad: PUBLICIDAD_CANDIDATO,
  publicidadMes: PUBLICIDAD_MES_CANDIDATO,
  conductores: CONDUCTORES_CANDIDATO,
  comercios: COMERCIOS_CANDIDATO,
  lineas: LINEAS_CANDIDATO,
  empresa: EMPRESA_CANDIDATO,
  local: LOCAL_CANDIDATO,
  lanzar: LANZAR_CANDIDATO,
};

/** Las opciones de una pregunta del perfil (sin indexar con una clave suelta). */
export function opcionesPerfil(pregunta: PreguntaPerfil): readonly string[] {
  return new Map<string, readonly string[]>(Object.entries(VALORES_PERFIL)).get(pregunta) ?? [];
}

/** El texto de arriba del formulario: qué es el cargo y qué prepara con su propio capital. */
/**
 * C-STARTUP-DONDE-HACE-FALTA (16 dic 2026, Richard): cómo se presenta Divoox ante candidatos, socios
 * y Gerentes de Zona. Sin «beta» ni capital semilla. Solo en esos textos, nunca en las pantallas de
 * uso diario ni en lo legal.
 */
export function presentacionDivoox(idioma: Idioma): string {
  return idioma === 'en'
    ? 'Divoox is a US delivery and logistics technology startup, in the middle of its launch.'
    : 'Divoox es una startup de tecnología de delivery y logística de Estados Unidos, en pleno lanzamiento.';
}

export function encabezadoCandidato(ciudad: string, idioma: Idioma): [string, string] {
  const c = ciudad.trim();
  if (idioma === 'en')
    return [
      `${presentacionDivoox('en')} Bring Divoox to your city. We’re looking for the Zone Manager for ${c || 'your city'}: the person who builds and leads the team of drivers, businesses and customers in their city, and earns from everything their team moves. It’s a role for entrepreneurs.`,
      'The Zone Manager launches Divoox in their city with their own capital: uniforms and jackets for their team, advertising on social media and on the street, events and their service point. The capital depends on the size of the city: in a large city it is higher and in a small one it is lower. The exact amount comes from a study we do together before starting.',
    ];
  return [
    `${presentacionDivoox('es')} Lleva Divoox a tu ciudad. Buscamos al Gerente de Zona de ${c || 'tu ciudad'}: la persona que arma y dirige el equipo de conductores, comercios y clientes de su ciudad, y gana con todo lo que su equipo mueve. Es un cargo para emprendedores.`,
    'El Gerente de Zona lanza Divoox en su ciudad con su propio capital: uniformes y chaquetas para su equipo, publicidad en redes y en la calle, eventos y su punto de atención. El capital depende del tamaño de la ciudad: en una ciudad grande es mayor y en una pequeña es menor. El monto exacto sale de un estudio que hacemos juntos antes de arrancar.',
  ];
}

/** Las preguntas del perfil de emprendedor, en el idioma pedido. */
export function textosPerfilCandidato(idioma: Idioma) {
  const en = idioma === 'en';
  return {
    seccionExperiencia: en ? 'Your experience' : 'Tu experiencia',
    cargo: en
      ? 'What has been your most important business or role?'
      : '¿Cuál ha sido tu negocio o cargo más importante?',
    aCargo: en ? 'How many people did you manage?' : '¿Cuántas personas tenías a cargo?',
    anios: en ? 'For how many years?' : '¿Cuántos años lo llevaste?',
    seccionLanzamiento: en ? 'The launch' : 'El lanzamiento',
    estimado: en
      ? 'How much do you think it takes to launch a delivery app in your city?'
      : '¿Con cuánto crees que se hace el lanzamiento de una app de reparto en tu ciudad?',
    estimadoElegir: en ? 'Choose an amount' : 'Elige un monto',
    publicidad: en
      ? 'Have you paid for advertising for a business?'
      : '¿Has pagado publicidad para un negocio?',
    publicidadMes: en
      ? 'How much did you invest in one month, at most?'
      : '¿Cuánto llegaste a invertir en un mes?',
    seccionRed: en ? 'Your network in the city' : 'Tu red en la ciudad',
    conductores: en
      ? 'How many drivers could you bring in the first month?'
      : '¿A cuántos conductores podrías sumar el primer mes?',
    comercios: en
      ? 'And how many businesses or restaurants?'
      : '¿Y cuántos comercios o restaurantes?',
    lineas: en
      ? 'Do you run, or know the owner of, a taxi or motorcycle-taxi line?'
      : '¿Diriges o conoces a algún dueño de línea de taxi o moto?',
    lineasAyuda: en
      ? 'Lines are only invited to join your team.'
      : 'Las líneas solo se invitan a unirse a tu equipo.',
    seccionPresencia: en ? 'Presence and company' : 'Presencia y empresa',
    empresa: en
      ? 'Do you have a registered company (EIN or similar)?'
      : '¿Tienes empresa registrada (RIF jurídico o similar)?',
    local: en
      ? 'Do you have a shop or office in the city?'
      : '¿Tienes local u oficina en la ciudad?',
    instagram: en
      ? 'Instagram or website of your business (optional)'
      : 'Instagram o página de tu negocio (opcional)',
    seccionArranque: en ? 'Time and start' : 'Tiempo y arranque',
    lanzar: en ? 'When could you launch?' : '¿Cuándo podrías lanzar?',
    plan: en
      ? 'In a few lines: how would you make your city know Divoox in the first three months?'
      : 'En pocas líneas: ¿cómo harías que tu ciudad conozca Divoox en los primeros tres meses?',
    planAyuda: (n: number) =>
      en
        ? `At least ${PLAN_MINIMO} characters (${n} so far).`
        : `Mínimo ${PLAN_MINIMO} caracteres (llevas ${n}).`,
    planFalta: en
      ? `Tell us your plan in at least ${PLAN_MINIMO} characters.`
      : `Cuéntanos tu plan en al menos ${PLAN_MINIMO} caracteres.`,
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
export function textoPerfil(pregunta: PreguntaPerfil, valor: string, idioma: Idioma): string {
  // eslint-disable-next-line security/detect-object-injection -- pregunta es una unión cerrada de claves fijas
  return textoDe(OPCIONES_PERFIL[pregunta], valor, idioma);
}

// ─────────── La marca de prioridad (solo la ve el equipo; el candidato nunca) ───────────

/**
 * Cuánto pesa cada respuesta. Pesan la experiencia dirigiendo gente, la publicidad que ha pagado, su
 * red, su estimado del lanzamiento y el plan; después de la entrevista, si cuenta con el monto. De 0 a
 * 100. Richard decide siempre: la marca solo ordena la fila.
 */
const PESOS = {
  aCargo: { ninguna: 0, '1_10': 8, '11_50': 14, mas_50: 18 },
  cargo: { dueno_empleados: 4, gerente: 3, independiente: 1, conductor_apps: 0, otro: 0 },
  anios: { menos_1: 0, '1_3': 2, mas_3: 3 },
  publicidad: { nunca: 0, redes: 5, calle: 5, ambas: 8 },
  publicidadMes: { '': 0, menos_300: 2, '300_1000': 5, mas_1000: 7 },
  conductores: { menos_20: 0, '20_100': 6, '100_300': 10, mas_300: 12 },
  comercios: { ninguno: 0, menos_10: 3, '10_30': 6, mas_30: 8 },
  lineas: { no: 0, conozco: 3, dirijo: 5 },
  cuentaMonto: { '': 0, no: 0, parte: 5, si: 10 },
} as const;

const peso = (tabla: Record<string, number>, k: string) =>
  new Map(Object.entries(tabla)).get(k) ?? 0;

/** Entiende la magnitud del lanzamiento: un estimado realista suma más. */
function pesoEstimado(e: string) {
  const n = Number(e);
  if (n >= 18000) return 10;
  if (n >= 12000) return 6;
  if (n >= 8000) return 3;
  return 0;
}

/** El que ya pensó en su ciudad lo escribe con detalle. */
function pesoPlan(plan: string) {
  const n = plan.trim().length;
  if (n >= 600) return 15;
  if (n >= 400) return 10;
  if (n >= PLAN_MINIMO) return 6;
  return 0;
}

export function prioridadCandidato(
  p: Pick<
    PerfilCandidato,
    | 'cargo'
    | 'aCargo'
    | 'anios'
    | 'estimado'
    | 'publicidad'
    | 'publicidadMes'
    | 'conductores'
    | 'comercios'
    | 'lineas'
    | 'plan'
  > | null,
  cuentaMonto: CuentaMonto | '' = '',
): number {
  if (!p) return 0;
  const total =
    peso(PESOS.aCargo, p.aCargo) +
    peso(PESOS.cargo, p.cargo) +
    peso(PESOS.anios, p.anios) +
    peso(PESOS.publicidad, p.publicidad) +
    (p.publicidad === 'nunca' ? 0 : peso(PESOS.publicidadMes, p.publicidadMes)) +
    peso(PESOS.conductores, p.conductores) +
    peso(PESOS.comercios, p.comercios) +
    peso(PESOS.lineas, p.lineas) +
    pesoEstimado(p.estimado) +
    pesoPlan(p.plan) +
    peso(PESOS.cuentaMonto, cuentaMonto);
  return Math.max(0, Math.min(100, total));
}

export type NivelPrioridad = 'alta' | 'media' | 'baja' | 'sin_perfil';

export function nivelPrioridad(puntos: number, conPerfil: boolean): NivelPrioridad {
  if (!conPerfil) return 'sin_perfil';
  if (puntos >= 55) return 'alta';
  if (puntos >= 30) return 'media';
  return 'baja';
}

// ─────────── «Escribirle»: las plantillas rápidas del equipo (se pueden editar antes de mandar) ───────────

export const PLANTILLAS_ESCRIBIRLE = ['entrevista', 'gerente_ciudad', 'informacion'] as const;
export type PlantillaEscribirle = (typeof PLANTILLAS_ESCRIBIRLE)[number];

export function textoPlantillaEscribirle(
  plantilla: PlantillaEscribirle,
  nombre: string,
  ciudad: string,
  idioma: Idioma,
): string {
  const primero = nombre.trim().split(/\s+/)[0] || nombre.trim();
  const c = ciudad.trim();
  if (idioma === 'en') {
    if (plantilla === 'entrevista')
      return `Hi ${primero}, we reviewed your application to be the Zone Manager for ${c} and we’d like to talk with you. What two or three times this week work for you?`;
    if (plantilla === 'gerente_ciudad')
      return `Hi ${primero}, in ${c} someone is already preparing the launch. Would you be interested in joining their team, or would you rather launch it on your own?`;
    return `Hi ${primero}, thanks for your application for ${c}. Could you tell us a little more about your plan for the first three months and the team you would start with?`;
  }
  if (plantilla === 'entrevista')
    return `Hola, ${primero}. Revisamos tu postulación para ser el Gerente de Zona de ${c} y queremos conversar contigo. ¿Qué dos o tres horarios te quedan bien esta semana?`;
  if (plantilla === 'gerente_ciudad')
    return `Hola, ${primero}. En ${c} ya hay una persona preparando el lanzamiento. ¿Te interesaría sumarte a su equipo, o prefieres lanzarlo por tu cuenta?`;
  return `Hola, ${primero}. Gracias por tu postulación para ${c}. ¿Nos cuentas un poco más de tu plan para los tres primeros meses y del equipo con el que arrancarías?`;
}
