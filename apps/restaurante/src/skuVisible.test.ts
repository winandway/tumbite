import { describe, expect, it } from 'vitest';
import { skuNuevo, skuVisible } from './catalogoLogica';

// C-SKU-INTERNO-OCULTO: el código que inventa la app para un producto sin código de barras
// es interno; el dueño no tiene por qué verlo debajo del nombre.
describe('skuVisible', () => {
  it('no muestra el código que inventa la app', () => {
    expect(skuVisible(skuNuevo(''))).toBe('');
  });
  it('del código de barras muestra solo los dígitos', () => {
    expect(skuVisible(skuNuevo('7591234567890'))).toBe('7591234567890');
  });
  it('el código que puso el dueño se muestra tal cual', () => {
    expect(skuVisible('HAR-001')).toBe('HAR-001');
    expect(skuVisible(null)).toBe('');
  });
});
