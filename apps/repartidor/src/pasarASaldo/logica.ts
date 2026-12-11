import { centavosDe } from '../retiroPagoMovil/logica';

/**
 * C-GANANCIAS-A-SALDO (8 dic 2026, Richard): «Pasar a mi saldo» es el botón principal de las
 * ganancias. Retirar sigue igual (es su dinero), pero lo que se le ofrece primero es usarlo para
 * trabajar sin comprar recarga. El servidor pasa lo de `regalosPorCobrar` (lo que Divoox le debe,
 * que está en sus ganancias) y nunca de más.
 */
export const mostrarPasarASaldo = (p: { regalosPorCobrar?: number } | null | undefined) =>
  (p?.regalosPorCobrar ?? 0) > 0;

export type FalloPasar = 'monto' | 'mucho';

/** Vacío = todo. Si no, el monto escrito en centavos, entre uno y lo que tiene. */
export function montoAPasar(
  texto: string,
  maximo: number,
): { monto: number } | { fallo: FalloPasar } {
  if (!texto.trim()) return { monto: maximo };
  const m = centavosDe(texto);
  if (m == null || m <= 0) return { fallo: 'monto' };
  if (m > maximo) return { fallo: 'mucho' };
  return { monto: m };
}
