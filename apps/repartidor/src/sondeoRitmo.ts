/**
 * C-SONDEO-DEL-SERVIDOR (16 dic 2026, base saturada): el ritmo con que Driver pregunta lo manda el
 * servidor. Carril rápido (estado, ofertas, viaje en curso): entre 3 y 15 s, 5 s por defecto. Carril
 * lento (panel de servicios, billetera, ruta de Flex): nunca más seguido que el rápido, 30 s por defecto.
 */
export type Ritmo = { rapido: number; lento: number };
export const RITMO_INICIAL: Ritmo = { rapido: 5000, lento: 30_000 };

export function ritmoDelServidor(
  antes: Ritmo,
  s: { sondeoMs?: number; sondeoLentoMs?: number },
): Ritmo {
  if (!s.sondeoMs && !s.sondeoLentoMs) return antes;
  const rapido = Math.min(15_000, Math.max(3000, s.sondeoMs ?? antes.rapido));
  const lento = Math.max(rapido, s.sondeoLentoMs ?? antes.lento);
  return antes.rapido === rapido && antes.lento === lento ? antes : { rapido, lento };
}

/** ¿Esta vuelta trae también el carril lento? Siempre si no es el sondeo, o si ya le toca. */
export const tocaCarrilLento = (completa: unknown, ahora: number, lentoHasta: number) =>
  completa !== false || ahora >= lentoHasta;
