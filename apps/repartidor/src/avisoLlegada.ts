/**
 * C-AVISO-LLEGADA-NO-SE-PEGA (24 dic 2026) — todos los países, Comida. «Llegada registrada. El
 * restaurante ya sabe que estás aquí» se quedaba arriba durante toda la entrega y hasta en la Billetera,
 * ya entregado. Vale solo en el inicio, con el pedido al que llegó y mientras no lo haya recogido.
 */
export function avisoSigueValiendo(
  aviso: string,
  llegadaOk: string,
  activo: { estado: string; llegoRestaurante?: unknown } | null | undefined,
  vista: string,
): boolean {
  if (!aviso) return false;
  if (aviso !== llegadaOk) return true;
  return vista === 'inicio' && !!activo?.llegoRestaurante && activo.estado !== 'en_camino';
}
