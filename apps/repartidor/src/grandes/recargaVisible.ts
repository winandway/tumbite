import { usaPagoMovil } from '@tumbite/compartido';

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE (22 dic 2026) — Venezuela (todo país con pago móvil). Cuándo la tarjeta
 * «Tu Gerente» de Driver muestra la recarga por pago móvil: con un pago móvil a la vista («Ya pagué») o,
 * sin ninguno, para que el conductor lea el motivo en vez de una tarjeta callada. Nunca al propio
 * Gerente ni sin conexión.
 */
export function muestraRecarga(
  g: { pais: string; esUsted: boolean; pagoMovil: unknown },
  conApi: boolean,
): boolean {
  if (!conApi || g.esUsted) return false;
  return Boolean(g.pagoMovil) || usaPagoMovil(g.pais);
}
