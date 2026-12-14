import type { Turno } from '@tumbite/compartido';

/** C-ASISTENTE-COMERCIO: los pasos del asistente después del alta, en orden. */
export const PASOS_ASISTENTE = ['productos', 'portada', 'horario', 'encender'] as const;
export type PasoAsistente = (typeof PASOS_ASISTENTE)[number];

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
