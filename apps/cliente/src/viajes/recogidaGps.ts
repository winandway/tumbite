import { metrosEntre } from '@tumbite/compartido';

/**
 * C-RECOGIDA-GPS-FRESCA (17 dic 2026, Gerencia) — todos los países, app cliente.
 * La última ubicación conocida del teléfono solo sirve de punto de partida si es de hace menos de
 * 2 minutos y de 100 m o menos de error; si no, se espera la lectura nueva (como Uber y DiDi).
 */
export const MAX_EDAD_ULTIMA_MS = 2 * 60_000;
export const PRECISION_ULTIMA_M = 100;
/** Si la lectura nueva cae a más de esto del punto guardado, el punto guardado era viejo. */
export const METROS_PARA_REFRESCAR = 50;

/**
 * ¿La recogida salió sola del GPS (y no la eligió la persona)? Se marca «gps»; un borrador de antes de
 * la marca cuenta como automático solo sin punto de referencia escrito (esa es la señal de que la
 * persona lo trabajó a mano).
 */
export function recogidaEsAutomatica(origen: string | undefined, referencia: string | undefined) {
  if (origen === 'gps') return true;
  if (origen) return false;
  return !referencia?.trim();
}

export function recogidaDebeRefrescarse(
  guardada: { lat: number; lng: number },
  nueva: { lat: number; lng: number },
): boolean {
  return metrosEntre(guardada, nueva) > METROS_PARA_REFRESCAR;
}
