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
};
