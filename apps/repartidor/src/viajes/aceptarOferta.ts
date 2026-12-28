import { MS_REPREGUNTAR_TRAS_ACEPTAR } from '../cargaViva';

/**
 * C-ACEPTAR-NO-SE-PEGA (28 dic 2026) — todos los países · Driver, viajes, envíos y comida. Qué pasa entre
 * tocar «Aceptar» y ver el trabajo. Sin React ni Expo.
 *
 * Antes, con el «sí» del servidor en la mano, la app hacía hasta cuatro preguntas en fila antes de pintar
 * el viaje. Ahora hace una sola, la del trabajo, y lo demás se carga detrás. La respuesta de Aceptar no trae
 * los datos del viaje (solo «ok»), por eso esa pregunta hace falta.
 */

/** Lo que se espera la lectura del trabajo con la hoja puesta; después sigue sola, detrás. */
export const TOPE_LECTURA_MS = 8_000;
/** Cuándo se vuelve a preguntar mientras no se sepa. */
export const MS_REPREGUNTAR_AVISO = [...MS_REPREGUNTAR_TRAS_ACEPTAR, 15_000, 30_000] as const;
/**
 * Pasado este rato, un «no tienes viaje» ya se cree. Antes puede ser que el servidor todavía esté
 * procesando el «Aceptar» o que la base vaya un paso atrás.
 */
export const MARGEN_SIN_VIAJE_MS = 10_000;
/** En duda se pregunta al cortarse, al volver (la app o la red) y una última vez aquí. Nada más. */
export const MS_CERRAR_DUDA = MARGEN_SIN_VIAJE_MS + 2_000;
/**
 * Red de seguridad contra un fallo nuestro: lo más que se queda la espera DESDE que el servidor volvió a
 * contestar. Sin red no corre: sin saber si el viaje es suyo no se suelta la barra.
 */
export const TOPE_ABRIENDO_MS = 60_000;
/** Desde cuándo la espera se dice con palabras. */
export const ESPERA_CALLADA_S = 3;

export type ResultadoAceptar =
  /** El trabajo es suyo y ya está pintado. */
  | { tipo: 'listo' }
  /** El servidor dijo que sí, pero sus datos no han llegado. */
  | { tipo: 'confirmado' }
  /** La oferta de prueba del timbre: no hay viaje que buscar. */
  | { tipo: 'prueba' }
  /** El servidor dijo que no, con su motivo. */
  | { tipo: 'rechazado'; error: unknown }
  /** Sin respuesta: puede que sí y puede que no. */
  | { tipo: 'duda'; error?: unknown };

/** Un 4xx es un «no» claro. Sin red, por tiempo o con el servidor en apuros no se sabe. */
export function esDuda(error: unknown): boolean {
  const estado = (error as { estado?: unknown } | null)?.estado;
  if (typeof estado !== 'number') return true;
  return estado < 400 || estado >= 500 || estado === 408 || estado === 429;
}

/**
 * `leer` trae el trabajo que contestó el servidor y los ids que dice que son suyos. Aquí se compara con el
 * aceptado: si no está entre ellos, no se pinta nada.
 * Una lectura que llega tarde también lo pinta.
 */
export async function aceptarTrabajo<T>(p: {
  /** El trabajo que se está aceptando. */
  id: string;
  mandar: () => Promise<unknown>;
  /** Un «Aceptar» anterior de esta oferta se quedó sin respuesta: pudo haber llegado. */
  enDuda?: boolean;
  leer: () => Promise<{ trabajo: T; suyos: readonly string[] } | null>;
  pintar: (trabajo: T) => void;
  /** El servidor contestó (sí, no, o se acabó la espera): lo pedido antes ya no vale. */
  alResolver: () => void;
  /** El servidor dijo que sí: ya es suyo, faltan sus datos. */
  alConfirmar: () => void;
}): Promise<ResultadoAceptar> {
  const buscar = () =>
    p.leer().then(
      (r) => {
        if (!r?.suyos.includes(p.id)) return 'no' as const;
        p.pintar(r.trabajo);
        return 'suyo' as const;
      },
      (e: unknown) => {
        console.warn('aceptar: no se pudo leer el trabajo', e);
        return 'no_se' as const;
      },
    );
  const buscarConTope = async () => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const r = await Promise.race([
      buscar(),
      new Promise<'no_se'>((listo) => {
        reloj = setTimeout(() => listo('no_se'), TOPE_LECTURA_MS);
      }),
    ]);
    clearTimeout(reloj);
    return r;
  };
  let respuesta: unknown;
  try {
    respuesta = await p.mandar();
  } catch (error) {
    p.alResolver();
    if (!esDuda(error)) {
      if (!p.enDuda) return { tipo: 'rechazado', error };
      // C-ACEPTAR-NO-SE-CUELGA: el anterior pudo quedar aceptado. Antes de decirle que no, se pregunta.
      const r = await buscarConTope();
      if (r === 'suyo') return { tipo: 'listo' };
      return r === 'no' ? { tipo: 'rechazado', error } : { tipo: 'duda', error };
    }
    // Se pregunta detrás: la hoja se quita ya, con el aviso, y si resulta suyo sale solo.
    void buscar();
    return { tipo: 'duda', error };
  }
  p.alResolver();
  if ((respuesta as { prueba?: unknown } | null)?.prueba === true) return { tipo: 'prueba' };
  p.alConfirmar();
  return { tipo: (await buscarConTope()) === 'suyo' ? 'listo' : 'confirmado' };
}

export type Trabajo = 'viaje' | 'pedido';
export type AvisoAceptar = {
  tipo: 'confirmado' | 'duda' | 'no_quedo' | 'rechazado';
  de: Trabajo;
  id: string;
  en: number;
  /** El motivo del servidor, ya en el idioma del conductor. */
  motivo?: string;
  /** Tocó «Entendido»: el aviso no se pinta, pero el trabajo se sigue esperando. */
  leido?: boolean;
  /** El envío que se cortó por tiempo sigue vivo y puede llegar: ningún «no tienes viaje» vale todavía. */
  enviando?: boolean;
  /** La primera respuesta buena del servidor después de este Aceptar: desde aquí corre el tope. */
  respondio?: number;
};

/**
 * Lo que dice el servidor de sus trabajos cambia el aviso: si lo tiene, se quita (ya está en pantalla); si
 * pasado el margen sigue sin tenerlo, se vuelve un «no quedó contigo».
 */
export function avisoTrasLectura(
  aviso: AvisoAceptar | null,
  lectura: {
    de: Trabajo;
    suyos: readonly string[];
    /** Cuándo se PIDIÓ esta lectura: una pedida antes del margen no dice que no, aunque llegue después. */
    ahora: number;
    /** El viaje que dejó de ser suyo: su pantalla lo dice todo, pero solo de ESE viaje. */
    perdidoId?: string | undefined;
  },
): AvisoAceptar | null {
  if (!aviso || aviso.de !== lectura.de) return aviso;
  if (lectura.suyos.includes(aviso.id) || lectura.perdidoId === aviso.id) return null;
  // El «Aceptar» puede seguir procesándose en el servidor: decir que no antes de tiempo sería mentira.
  if (
    (aviso.tipo === 'duda' || aviso.tipo === 'confirmado') &&
    !aviso.enviando &&
    lectura.ahora - aviso.en > MARGEN_SIN_VIAJE_MS
  )
    return { ...aviso, tipo: 'no_quedo', leido: false };
  return aviso;
}

/** El servidor contestó algo bueno (volvió la red): se anota la primera vez. */
export const conRespuesta = (aviso: AvisoAceptar | null, ahora: number): AvisoAceptar | null =>
  aviso && aviso.respondio === undefined ? { ...aviso, respondio: ahora } : aviso;

/** El envío terminó de verdad: el margen para creerse un «no tienes viaje» corre desde aquí. */
export const envioTerminado = (
  aviso: AvisoAceptar | null,
  p: { id: string; cortado: number; en: number },
): AvisoAceptar | null =>
  aviso?.id === p.id && aviso.en === p.cortado && aviso.enviando
    ? { ...aviso, en: p.en, enviando: false }
    : aviso;

/** «Entendido»: una espera sin resolver solo se esconde; lo demás se quita. */
export const cerrarAviso = (aviso: AvisoAceptar | null): AvisoAceptar | null =>
  aviso?.tipo === 'duda' || aviso?.tipo === 'confirmado' ? { ...aviso, leido: true } : null;

export type AceptarEnCurso = { de: Trabajo; id: string };

/**
 * C-ABRIENDO-SIN-DESCONECTAR: ¿hay un trabajo que puede ser suyo y todavía no está en pantalla? Con el
 * Aceptar de camino, en duda o confirmado sin datos. Mientras tanto no hay cómo desconectarse.
 */
export function trabajoPorAbrir(
  enCurso: AceptarEnCurso | null,
  aviso: AvisoAceptar | null,
): { de: Trabajo; respondio?: number | undefined; suyo: boolean } | null {
  // Se acaba solo: el envío y la lectura tienen su tope.
  if (enCurso) return { de: enCurso.de, suyo: false };
  if (aviso?.tipo !== 'duda' && aviso?.tipo !== 'confirmado') return null;
  return { de: aviso.de, respondio: aviso.respondio, suyo: aviso.tipo === 'confirmado' };
}

/**
 * La cuenta atrás en cero cierra la oferta, también con un envío colgado (C-ACEPTAR-NO-SE-CUELGA). Solo se
 * queda si el servidor ya dijo que es suya.
 */
export const seVence = (quedan: number, confirmada: boolean) => quedan === 0 && !confirmada;

const T = {
  es: {
    lenta: {
      viaje: 'Tu señal está lenta. Seguimos confirmando el viaje…',
      pedido: 'Tu señal está lenta. Seguimos confirmando el pedido…',
    },
    suyo: { viaje: 'El viaje es tuyo. Abriéndolo…', pedido: 'El pedido es tuyo. Abriéndolo…' },
    sinRed: 'Sin conexión.',
    abriendo: { viaje: 'Abriendo tu viaje…', pedido: 'Abriendo tu pedido…' },
    confirmando: { viaje: 'Confirmando tu viaje…', pedido: 'Confirmando tu pedido…' },
    confirmado: {
      viaje: 'El viaje es tuyo. Tu señal está lenta; se abre solo en cuanto lleguen los datos.',
      pedido: 'El pedido es tuyo. Tu señal está lenta; se abre solo en cuanto lleguen los datos.',
    },
    duda: {
      viaje: 'No sabemos todavía si el viaje quedó contigo: falló la señal. Seguimos preguntando.',
      pedido:
        'No sabemos todavía si el pedido quedó contigo: falló la señal. Seguimos preguntando.',
    },
    no_quedo: {
      viaje: 'El viaje no quedó contigo.',
      pedido: 'El pedido no quedó contigo.',
    },
    otraVez: 'Falló la señal y no hubo respuesta. Toca Aceptar otra vez.',
    entendido: 'Entendido',
  },
  en: {
    lenta: {
      viaje: 'Your signal is slow. Still confirming the trip…',
      pedido: 'Your signal is slow. Still confirming the order…',
    },
    suyo: { viaje: 'The trip is yours. Opening it…', pedido: 'The order is yours. Opening it…' },
    sinRed: 'No connection.',
    abriendo: { viaje: 'Opening your trip…', pedido: 'Opening your order…' },
    confirmando: { viaje: 'Confirming your trip…', pedido: 'Confirming your order…' },
    confirmado: {
      viaje: 'The trip is yours. Your signal is slow; it will open as soon as the details arrive.',
      pedido:
        'The order is yours. Your signal is slow; it will open as soon as the details arrive.',
    },
    duda: {
      viaje: 'We don’t know yet if you got the trip: the signal dropped. We’re still checking.',
      pedido: 'We don’t know yet if you got the order: the signal dropped. We’re still checking.',
    },
    no_quedo: {
      viaje: 'You didn’t get this trip.',
      pedido: 'You didn’t get this order.',
    },
    otraVez: 'The signal dropped and there was no answer. Tap Accept again.',
    entendido: 'Got it',
  },
};
const enSuIdioma = (idioma: string) => (idioma === 'en' ? T.en : T.es);
const segun = (t: Record<Trabajo, string>, de: Trabajo) => (de === 'viaje' ? t.viaje : t.pedido);

/** Lo que se lee bajo los botones mientras se acepta; null = todavía nada (es lo normal). */
export function textoEsperaAceptar(p: {
  idioma: string;
  de: Trabajo;
  /** Segundos desde que tocó Aceptar; null = no está aceptando. */
  segundos: number | null;
  confirmada: boolean;
  /** El toque anterior se quedó sin respuesta y la oferta sigue abierta. */
  sinRespuesta?: boolean;
}): string | null {
  const t = enSuIdioma(p.idioma);
  if (p.segundos === null) return p.sinRespuesta ? t.otraVez : null;
  if (p.confirmada) return segun(t.suyo, p.de);
  return p.segundos >= ESPERA_CALLADA_S ? segun(t.lenta, p.de) : null;
}

/** Lo que dice el inicio en vez de la barra de desconectarse. */
export function textoPorAbrir(
  p: { de: Trabajo; suyo: boolean; sinRed: boolean },
  idioma: string,
): string {
  const t = enSuIdioma(idioma);
  const texto = segun(p.suyo ? t.abriendo : t.confirmando, p.de);
  return p.sinRed ? `${t.sinRed} ${texto}` : texto;
}

export function textoAvisoAceptar(
  aviso: AvisoAceptar,
  idioma: string,
): { texto: string; boton: string } {
  const t = enSuIdioma(idioma);
  const texto =
    aviso.tipo === 'confirmado'
      ? segun(t.confirmado, aviso.de)
      : aviso.tipo === 'duda'
        ? segun(t.duda, aviso.de)
        : [segun(t.no_quedo, aviso.de), aviso.motivo].filter(Boolean).join(' ');
  return { texto, boton: t.entendido };
}
