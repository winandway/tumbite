/**
 * C-FOTOS-EN-EL-HISTORIAL (25 dic 2026, Richard) — todos los países. Las dos fotos del pedido (la de
 * recogida en el restaurante y la de entrega en mano) quedan en el pedido del cliente también
 * después de entregado, no solo mientras va en camino. La de recogida se muestra solo cuando el
 * restaurante ya confirmó que se lo entregó al conductor.
 */
export function muestraFotoRecogida(
  estado: string,
  foto: { tomadaEn: string; confirmadaEn: string | null } | null | undefined,
): boolean {
  return (estado === 'en_camino' || estado === 'entregado') && !!foto?.confirmadaEn;
}
