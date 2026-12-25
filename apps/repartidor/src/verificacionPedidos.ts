/**
 * C-PEDIDO-CON-BOTON (25 dic 2026, Gerencia) — todos los países. De lo que el equipo pidió de nuevo de
 * la identidad, qué foto se le pone a mano al conductor en «Verificación» aunque siga aprobada: la
 * cédula por delante o la cara. Antes, con la identidad aprobada, esa pantalla no tenía ningún botón.
 */
export type PedidoIdentidad = { clave: string; motivo: string };
export type PiezaPedida = { pieza: 'doc_frente' | 'selfie'; motivo: string };

export function piezasPedidas(pedidos: readonly PedidoIdentidad[] | undefined): PiezaPedida[] {
  const salida: PiezaPedida[] = [];
  for (const p of pedidos ?? []) {
    const pieza = p.clave === 'cedula' ? 'doc_frente' : p.clave === 'cara' ? 'selfie' : null;
    if (pieza && !salida.some((x) => x.pieza === pieza)) salida.push({ pieza, motivo: p.motivo });
  }
  return salida;
}
