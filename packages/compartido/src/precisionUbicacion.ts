/**
 * C-UBICACION-PRECISA (17 dic 2026, Gerencia) — todos los países. Un viaje o pedido nunca se decide con
 * una ubicación aproximada. Con «Ubicación precisa» apagada (Android 12+ o iPhone con «Ubicación
 * exacta» en no), el teléfono da una cuadrícula de uno a tres kilómetros; el conductor aparece lejos
 * de donde está. Como Uber y DiDi: esa ubicación no recibe ofertas y la app pide encender la precisa.
 *
 * - `buena`: hasta PRECISION_MALA_M. Entra normal.
 * - `mala`: GPS flojo (edificio, túnel). Sigue recibiendo, pero DESPUÉS de quien tiene buena.
 * - `aproximada`: más de PRECISION_APROXIMADA_M. No recibe ofertas hasta que la lectura mejore.
 * Sin dato (apps viejas, primera lectura) cuenta como buena: nunca se castiga lo que no se sabe.
 */
export const PRECISION_MALA_M = 200;
export const PRECISION_APROXIMADA_M = 1000;

export type ClasePrecision = 'buena' | 'mala' | 'aproximada';

export function clasePrecision(metros: number | null | undefined): ClasePrecision {
  if (metros == null || !Number.isFinite(metros)) return 'buena';
  if (metros > PRECISION_APROXIMADA_M) return 'aproximada';
  if (metros > PRECISION_MALA_M) return 'mala';
  return 'buena';
}

/** Para ordenar candidatos: 0 la buena, 1 la mala. (La aproximada ni entra a la lista.) */
export function rangoPrecision(metros: number | null | undefined): number {
  return clasePrecision(metros) === 'buena' ? 0 : 1;
}

/** El permiso del teléfono, tal como lo da expo-location. */
export type PermisoUbicacionDetalle = {
  android?: { accuracy?: 'fine' | 'coarse' | 'none' };
  ios?: { accuracy?: 'full' | 'reduced' };
} | null;

/** ¿La persona dio solo la ubicación aproximada? */
export function permisoAproximado(permiso: PermisoUbicacionDetalle | undefined): boolean {
  return permiso?.android?.accuracy === 'coarse' || permiso?.ios?.accuracy === 'reduced';
}
