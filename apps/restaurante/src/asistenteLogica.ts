import { type Activacion, type Turno, pendientesActivacion } from '@tumbite/compartido';

/** C-ASISTENTE-COMERCIO: los pasos del asistente después del alta, en orden. */
export const PASOS_ASISTENTE = ['productos', 'portada', 'horario', 'encender'] as const;
export type PasoAsistente = (typeof PASOS_ASISTENTE)[number];

/**
 * C-COMERCIO-LISTA-UNICA: a qué paso lleva cada cosa que falta. Sirve para las claves de la lista de
 * activación y para las del revisor («foto», «punto»). Lo que no tiene paso propio (teléfono, cuenta
 * de cobro, dirección) se resuelve en «Encender», que es donde está su casilla.
 */
export function pasoDeFalta(clave: string): PasoAsistente {
  if (clave === 'platos') return 'productos';
  if (clave === 'portada' || clave === 'foto') return 'portada';
  if (clave === 'horario') return 'horario';
  return 'encender';
}

/** Por dónde retoma el asistente: el primer paso con algo pendiente; si no falta nada, «Encender». */
export function primerPasoPendiente(a: Activacion | null | undefined): PasoAsistente {
  const pasos = pendientesActivacion(a).map((i) => pasoDeFalta(i.clave));
  return PASOS_ASISTENTE.find((p) => pasos.includes(p)) ?? 'encender';
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** «Abro estos días de tal hora a tal hora» → los turnos del servidor. Null si algo no sirve. */
export function turnosDeHorarioSimple(
  dias: number[],
  abre: string,
  cierra: string,
): Turno[] | null {
  const a = abre.trim();
  const c = cierra.trim();
  const unicos = [...new Set(dias)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!unicos.length || !HORA.test(a) || !HORA.test(c) || a === c) return null;
  return unicos.sort((x, y) => x - y).map((dia) => ({ dia, abre: a, cierra: c }));
}
