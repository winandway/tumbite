/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «debería haber un sistema automático que
 * pregunte si lo tocó por accidente o en verdad tiene un problema… una ventana desplegable donde uno
 * haga la pregunta y un chat abajo») — todos los países. La pieza única del pánico como caso: la
 * pregunta que recibe la persona, las preguntas listas del equipo y las formas de cerrar. La usan las
 * apps (pasajero y Driver), la página del viaje compartido, el panel del superadmin y el del Gerente.
 * Ficha: docs/investigaciones-rea/2026-12-16-panico-pregunta-automatica.md
 */
import type { Idioma } from './idiomas';
import { fechaBase } from './semaforo';

/** Lo que la persona puede contestar a «¿Estás bien?». */
export type RespuestaPanico = 'bien' | 'ayuda';

/** Sin respuesta en este tiempo, el caso sube a rojo (Gerencia, 16 dic 2026). */
export const PANICO_ESCALA_MS = 2 * 60_000;
/** Dos toques del mismo viaje dentro de este tiempo son UN caso («tocó 2 veces»). */
export const PANICO_DUPLICADO_MIN = 5;

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, Gerencia): una emergencia es «en curso» si quien tocó
 * tenía un viaje, pedido o ruta activos, o terminados hace estos minutos o menos. DECISIÓN NUESTRA, SIN
 * FUENTE: es lo de fábrica y se cambia en Configuración del superadmin.
 */
export const EMERGENCIA_EN_CURSO_MIN = 30;
export const EMERGENCIA_EN_CURSO_MIN_RANGO = { min: 5, max: 240 } as const;
/** La sirena del panel suena hasta 30 minutos desde el último toque (o desde «Necesito ayuda»). */
export const SIRENA_PANICO_MIN = 30;

/**
 * Lo que la app nueva suma a la petición de emergencia: `true` = ya abrió el marcador con el número de
 * emergencias del país. Sin el campo es la app de hoy. Quiere decir que ABRIÓ la llamada, no que llamó.
 */
export type LlamadaEmergencia = { llamadaAbierta?: boolean | null };

/** La ventana que aparece en la app (y en la página del viaje compartido) al tocar pánico. */
export const TEXTOS_PREGUNTA_PANICO = {
  es: {
    titulo: 'Recibimos tu alerta. ¿Estás bien?',
    cuerpo: 'Tu aviso quedó registrado. Cuéntanos qué pasó.',
    bien: 'Fue sin querer, estoy bien',
    ayuda: 'Necesito ayuda',
    gracias: 'Gracias. Avisamos al equipo que estás bien.',
    enCamino:
      'Si estás en peligro, llama primero al número de emergencias. Avisamos a nuestro equipo para dar seguimiento.',
    llamar: 'Llamar a emergencias',
    cerrar: 'Cerrar',
    error: 'No pudimos enviar tu respuesta. Inténtalo otra vez.',
    sinAviso:
      'No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.',
  },
  en: {
    titulo: 'We got your alert. Are you OK?',
    cuerpo: 'Your alert was recorded. Tell us what happened.',
    bien: 'It was an accident, I’m OK',
    ayuda: 'I need help',
    gracias: 'Thanks. We let the team know you’re OK.',
    enCamino:
      'If you’re in danger, call your emergency number first. We’ve alerted our team to follow up.',
    llamar: 'Call emergency services',
    cerrar: 'Close',
    error: 'We couldn’t send your answer. Please try again.',
    sinAviso: 'We couldn’t alert our team. If you’re in danger, call your emergency number.',
  },
} satisfies Record<Idioma, Record<string, string>>;

/** Lo que le llega a la persona por su canal oficial si no contestó en la app (2 minutos). */
export const MENSAJE_PANICO_SIN_RESPUESTA: Record<Idioma, string> = {
  es: 'Recibimos tu alerta de Divoox. ¿Estás bien? Respóndenos aquí: si fue sin querer, escribe «estoy bien». Si necesitas ayuda, escribe «ayuda» y te llamamos ya.',
  en: 'We got your Divoox alert. Are you OK? Reply here: if it was an accident, write “I’m OK”. If you need help, write “help” and we’ll call you right away.',
};

/** Las preguntas listas del equipo (la lista desplegable sobre el chat del caso). */
export const PREGUNTAS_PANICO: readonly Record<Idioma, string>[] = [
  {
    es: '¿Estás bien? ¿Necesitas que llamemos a la policía?',
    en: 'Are you OK? Do you need us to call the police?',
  },
  { es: '¿Dónde estás ahora?', en: 'Where are you right now?' },
  { es: '¿El conductor sigue contigo?', en: 'Is the driver still with you?' },
  { es: '¿Puedes hablar ahora por teléfono?', en: 'Can you talk on the phone right now?' },
  {
    es: 'Ya avisamos a las autoridades, quédate en un lugar seguro.',
    en: 'We already notified the authorities. Please stay somewhere safe.',
  },
];

/** Cómo se cierra un caso de pánico (en vez de la casilla vacía de antes). */
export type CierrePanico =
  'sin_querer' | 'sin_querer_hablado' | 'hablado_bien' | 'problema' | 'policia' | 'otro';

/**
 * «No contesta»: se intentó hablar y no se pudo. NO es un cierre: queda quién y a qué hora lo intentó, y
 * el caso sigue abierto (Gerencia, 26 dic 2026).
 */
export const NO_CONTESTA = 'no_contesta';

export const CIERRES_PANICO: readonly {
  clave: CierrePanico;
  nombre: Record<Idioma, string>;
  /** «Otro» exige escribir qué pasó; las demás dejan la nota opcional. */
  notaObligatoria?: boolean;
  /** Lo contestó ella misma en la app. Si lo dijo hablando, es «Hablamos: fue sin querer». */
  soloSiDijoBien?: boolean;
}[] = [
  {
    clave: 'sin_querer',
    nombre: {
      es: 'Fue sin querer (lo contestó en la app)',
      en: 'It was an accident (answered in the app)',
    },
    soloSiDijoBien: true,
  },
  {
    clave: 'sin_querer_hablado',
    nombre: { es: 'Hablamos: fue sin querer', en: 'We talked: it was an accident' },
  },
  {
    clave: 'hablado_bien',
    nombre: {
      es: 'Se habló con la persona, está bien',
      en: 'We talked to the person, they’re OK',
    },
  },
  {
    clave: 'problema',
    nombre: {
      es: 'Problema con el conductor o el pasajero (abrir reporte)',
      en: 'Problem with the driver or the rider (open a report)',
    },
  },
  {
    clave: 'policia',
    nombre: { es: 'Se avisó a la policía', en: 'The police were notified' },
  },
  {
    clave: 'otro',
    nombre: { es: 'Otro (escribir)', en: 'Other (write it)' },
    notaObligatoria: true,
  },
];

export const cierrePanico = (clave: string) => CIERRES_PANICO.find((c) => c.clave === clave);

/**
 * El color del caso: rojo si pidió ayuda o subió por no contestar; verde si dijo que fue sin querer;
 * ámbar mientras espera su respuesta. Lo usan el superadmin y el Gerente (una sola regla).
 */
export function colorCasoPanico(c: {
  respuesta: string | null;
  escalada_en: string | null;
}): 'rojo' | 'verde' | 'ambar' {
  if (c.respuesta === 'ayuda' || (c.escalada_en && c.respuesta !== 'bien')) return 'rojo';
  if (c.respuesta === 'bien') return 'verde';
  return 'ambar';
}

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026): pasado este tiempo una posición ya no es «ahora»
 * (los mismos 3 minutos con que el servidor deja de creer en la ubicación de un conductor).
 */
export const UBICACION_PANICO_VIEJA_MIN = 3;

/** Minutos que tiene una ubicación; null si no se sabe su hora (nunca se inventa «ahora»). */
export function minutosDeUbicacion(en: unknown, ahora = Date.now()): number | null {
  if (typeof en !== 'string' || !en) return null;
  const ms = fechaBase(en);
  return Number.isNaN(ms) ? null : Math.max(0, Math.floor((ahora - ms) / 60_000));
}

/** ¿Esa posición se puede llamar «ahora»? Con la hora desconocida, no. */
export const ubicacionEsDeAhora = (minutos: number | null) =>
  minutos != null && minutos < UBICACION_PANICO_VIEJA_MIN;
