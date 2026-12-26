/**
 * C-CUENTA-SIN-SALTO (26 dic 2026, Gerencia; lo halló la sesión del recibo de viaje) — todos los países.
 * En Cuenta, las filas de abajo («Así te ven los pasajeros», «Mis viajes», «Clientes fijos»…) van a la
 * vista si el registro está completo y plegadas en «Más opciones» si falta algo. Antes de saber cuál
 * de las dos, la app las pintaba a la vista y un instante después las plegaba: a un conductor nuevo
 * que entraba rápido la fila le saltaba bajo el dedo y podía tocar otra cosa.
 *
 * Ahora, mientras no se sabe qué le falta, ese bloque guarda su lugar sin filas que se puedan tocar.
 * Si la respuesta no llega (sin señal), a los pocos segundos se muestran las filas: nadie se queda sin
 * su menú por un fallo de red.
 */
export type FilasDeCuenta = 'reservadas' | 'plegadas' | 'abiertas';

/** Cuánto se espera la respuesta de «qué te falta» antes de mostrar las filas de todos modos. */
export const ESPERA_FILAS_CUENTA_MS = 2500;

export function filasDeCuenta(a: {
  /** `null` = todavía no se sabe qué le falta. */
  registroIncompleto: boolean | null;
  /** Tocó «Más opciones». */
  abrioMas: boolean;
  /** Ya pasó la espera sin respuesta. */
  esperaVencida: boolean;
}): FilasDeCuenta {
  if (a.abrioMas) return 'abiertas';
  if (a.registroIncompleto === null) return a.esperaVencida ? 'abiertas' : 'reservadas';
  return a.registroIncompleto ? 'plegadas' : 'abiertas';
}
