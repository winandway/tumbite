import type { Asunto } from './asuntos';
import type { Clase, Razon } from './reglas';

/**
 * C-CAMILA-AUDITOR: de quién depende lo que no quedó resuelto. Una recarga sin atender es del equipo y un
 * papel rechazado es de la persona: no son una falla de Camila. A Camila solo se le anota cuando contestó
 * ella sola y consta que no hay nada esperando a otros. Si no consta, «sin saber».
 */
export const QUIENES = ['equipo', 'persona', 'camila', 'sin_saber'] as const;
export type Quien = (typeof QUIENES)[number];

/** Qué hay esperando a otros en ese asunto. Nulo solo si se pudo mirar y no hay nada. */
export function loQueEspera(d: {
  conCuenta: boolean;
  /** Un caso o un ticket abierto. */
  conElEquipo: boolean;
  /** Un bloqueo puesto o un papel pedido de nuevo. */
  frenada: boolean;
  /** A quién espera cada cosa suya que sigue mal. */
  esperan: readonly Quien[];
}): Quien | null {
  if (d.conElEquipo) return 'equipo';
  if (!d.conCuenta || d.frenada) return 'sin_saber';
  const quienes = new Set(d.esperan);
  if (quienes.size > 1) return 'sin_saber';
  return [...quienes][0] ?? null;
}

const DE_PALABRAS: readonly Razon[] = ['dice_que_sigue', 'volvio_a_reclamar', 'volvio_mismo_tema'];

/** Solo para lo no resuelto. Lo demás no depende de nadie: nulo. */
export function dequienDepende(
  razon: Razon,
  d: {
    espera: Quien | null;
    asunto: Pick<Asunto, 'camila' | 'equipo'>;
    /** Qué fue lo contrario, si la razón es esa. */
    contraria?: Clase | null;
  },
): Quien | null {
  if (razon === 'caso_abierto' || razon === 'ticket_abierto' || razon === 'sigue_sin_atender')
    return 'equipo';
  if (razon === 'sigue_rechazado') return 'persona';
  if (razon === 'senal_contraria' && d.contraria === 'documento_rechazado') return 'persona';
  const pudoSerElla =
    DE_PALABRAS.includes(razon) ||
    (razon === 'senal_contraria' && d.contraria === 'rechazo_conexion');
  if (pudoSerElla)
    return d.espera ?? (d.asunto.camila && !d.asunto.equipo ? 'camila' : 'sin_saber');
  return razon === 'senal_contraria' ? 'sin_saber' : null;
}

/** La razón y de quién depende viajan juntas en la columna `razon`: «dice_que_sigue:camila». */
export const conQuien = (razon: string, quien: Quien | null) =>
  quien ? `${razon}:${quien}` : razon;
export function partirRazon(guardada: string): { razon: string; depende: Quien | null } {
  const [razon = '', quien] = guardada.split(':');
  return { razon, depende: QUIENES.find((q) => q === quien) ?? null };
}
