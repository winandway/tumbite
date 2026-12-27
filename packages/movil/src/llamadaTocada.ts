import { ErrorApi } from '@tumbite/compartido';
import { type LlamadaAppDelViaje, finSegunServidor, opcionesDeLlamada } from './llamadaApp';

/**
 * C-LLAMADA-WEB (27 dic 2026, visto por Richard) — todos los países, Divoox y Driver. Tocar el aviso de
 * una llamada que ya terminó no explicaba nada. Aquí se decide qué se dice, sin tocar las fases de la
 * llamada (`llamadaApp.ts`): si sigue sonando, contesta la pantalla de siempre.
 */
export type ToqueLlamada = {
  viajeId: string;
  llamadaId: string;
  /** Cambia con cada toque: tocar otra vez el mismo aviso vuelve a mirar. */
  vez: number;
};

const ID = /^[\w-]{8,64}$/;

/** La llamada de un aviso de viaje, o null si el aviso no es de una llamada. */
export function llamadaDelToque(
  d: Record<string, unknown>,
): Pick<ToqueLlamada, 'viajeId' | 'llamadaId'> | null {
  if (d.tipo !== 'viaje') return null;
  const { viajeId, llamadaApp } = d;
  if (typeof viajeId !== 'string' || typeof llamadaApp !== 'string') return null;
  return ID.test(viajeId) && ID.test(llamadaApp) ? { viajeId, llamadaId: llamadaApp } : null;
}

export type EstadoToque = 'sigue' | 'terminada' | 'sin_senal' | 'fallo';

/** Pregunta por esa llamada con la ruta de siempre (solo lee; la usa quien llama mientras suena). */
export async function mirarLlamada(
  pedir: (ruta: string) => Promise<{ estado: string }>,
  t: Pick<ToqueLlamada, 'viajeId' | 'llamadaId'>,
): Promise<EstadoToque> {
  try {
    const r = await pedir(`/datos/viajes/${t.viajeId}/llamada-app/${t.llamadaId}`);
    return finSegunServidor(r.estado) ? 'terminada' : 'sigue';
  } catch (e) {
    if (e instanceof ErrorApi && e.sinConexion) return 'sin_senal';
    // El viaje ya no es suyo o la llamada no está: para la persona, esa llamada terminó.
    if (e instanceof ErrorApi && e.estado === 404) return 'terminada';
    return 'fallo';
  }
}

const VIVOS = new Set(['asignado', 'conductor_llego', 'en_curso']);

/** ¿Se ofrece «Volver a llamar»? Solo con el viaje activo y alguna forma de llamar. */
export function sePuedeVolverALlamar(
  viaje: { estado: string; llamada: LlamadaAppDelViaje | null | undefined } | null,
): boolean {
  return Boolean(viaje && VIVOS.has(viaje.estado) && opcionesDeLlamada(viaje.llamada).length);
}

const TEXTOS = {
  es: {
    abriendo: 'Abriendo la llamada…',
    terminada: 'Esta llamada ya terminó',
    volverALlamar: 'Volver a llamar',
    entendido: 'Entendido',
    cerrar: 'Cerrar',
    sinSenal: 'No hay señal',
    sinSenalDetalle: 'Revisa tu internet y vuelve a intentarlo.',
    fallo: 'No pudimos abrir la llamada',
    falloDetalle: 'Vuelve a intentarlo en un momento.',
    reintentar: 'Reintentar',
  },
  en: {
    abriendo: 'Opening the call…',
    terminada: 'This call has ended',
    volverALlamar: 'Call back',
    entendido: 'Got it',
    cerrar: 'Close',
    sinSenal: 'No connection',
    sinSenalDetalle: 'Check your internet and try again.',
    fallo: 'We couldn’t open the call',
    falloDetalle: 'Try again in a moment.',
    reintentar: 'Try again',
  },
} as const;

export const textosLlamadaTocada = (idioma: string) => (idioma === 'en' ? TEXTOS.en : TEXTOS.es);
