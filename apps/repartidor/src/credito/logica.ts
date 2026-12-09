/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): Divoox le presta al conductor la COMISIÓN de sus
 * carreras (nunca el precio del viaje) hasta el límite de su ciudad. Con deuda, Driver la muestra
 * arriba con «Pagar con mis ganancias» o «Recargar»; al llegar al límite lo dice claro y amable.
 */
export type Credito = { limite: number; debe: number; disponible: number; ganancias: number };

export function nivelCredito(
  c: Credito | null | undefined,
  comisionTipica: number,
): 'debe' | 'limite' | null {
  if (!c || c.debe <= 0) return null;
  return c.disponible < Math.max(1, comisionTipica) ? 'limite' : 'debe';
}
