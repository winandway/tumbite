import { describe, expect, it } from 'vitest';
import { muestraFotoRecogida } from './fotosDelPedido';

const foto = { tomadaEn: '2026-12-15T15:00:00Z', confirmadaEn: '2026-12-15T15:01:00Z' };

describe('C-FOTOS-EN-EL-HISTORIAL · la foto de recogida en el pedido del cliente', () => {
  it('se ve en camino y también cuando el pedido ya se entregó', () => {
    expect(muestraFotoRecogida('en_camino', foto)).toBe(true);
    expect(muestraFotoRecogida('entregado', foto)).toBe(true);
  });
  it('no se ve antes de salir, ni cancelado, ni sin la confirmación del restaurante', () => {
    expect(muestraFotoRecogida('listo', foto)).toBe(false);
    expect(muestraFotoRecogida('cancelado', foto)).toBe(false);
    expect(muestraFotoRecogida('entregado', { ...foto, confirmadaEn: null })).toBe(false);
    expect(muestraFotoRecogida('entregado', null)).toBe(false);
  });
});
