/**
 * C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026, Gerencia) — todos los países. Qué vio el teléfono al tocar Aceptar
 * o Rechazar. Lista cerrada: es lo único que el servidor guarda.
 */
export const RESULTADOS_TOQUE = [
  'aceptada',
  'rechazada',
  // El servidor contestó que no, y por qué.
  'no_otro_conductor',
  'no_cerrada',
  'no_ocupado',
  'no_saldo',
  'no_otro_motivo',
  /** El servidor contestó con un fallo suyo (5xx). */
  'fallo_servidor',
  /** Se cumplió el tope de espera sin respuesta. */
  'sin_respuesta',
  /** La red falló antes del tope. */
  'error_red',
] as const;
export type ResultadoToque = (typeof RESULTADOS_TOQUE)[number];

/** El código con que el servidor dice por qué no se quedó la oferta (además del texto). */
export const CODIGO_NO_SE_TOMO = {
  otro: 'oferta_de_otro',
  cerrada: 'oferta_cerrada',
  ocupado: 'conductor_ocupado',
  saldo: 'saldo_no_alcanza',
} as const;

const POR_CODIGO: Record<string, ResultadoToque> = {
  [CODIGO_NO_SE_TOMO.otro]: 'no_otro_conductor',
  [CODIGO_NO_SE_TOMO.cerrada]: 'no_cerrada',
  [CODIGO_NO_SE_TOMO.ocupado]: 'no_ocupado',
  [CODIGO_NO_SE_TOMO.saldo]: 'no_saldo',
};

/**
 * De qué fue el error. El cliente (`ErrorApi`) dice 0 tanto si la red falló como si venció la espera: los
 * separa cuánto tardó (`topeMs`, con medio segundo de margen por el reloj).
 */
export function resultadoDeError(e: unknown, tardoMs: number, topeMs: number): ResultadoToque {
  const x = (e ?? {}) as { estado?: unknown; datos?: { codigo?: unknown } };
  const estado = typeof x.estado === 'number' ? x.estado : 0;
  if (estado >= 500) return 'fallo_servidor';
  if (estado >= 400) return POR_CODIGO[String(x.datos?.codigo)] ?? 'no_otro_motivo';
  return tardoMs >= topeMs - 500 ? 'sin_respuesta' : 'error_red';
}
