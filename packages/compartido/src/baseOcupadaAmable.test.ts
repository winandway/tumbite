import { describe, expect, it } from 'vitest';
import { CODIGO_BASE_OCUPADA, ErrorApi, esErrorBaseOcupada } from './api';

// C-BASE-OCUPADA-AMABLE (17 dic 2026): cuando la base está saturada, la persona nunca ve una frase
// técnica ni en rojo. El texto es amable y las pantallas lo pintan en gris (o no lo muestran).
describe('C-BASE-OCUPADA-AMABLE · la base ocupada se reconoce y se dice con amabilidad', () => {
  it('un 503 con el código de base ocupada se reconoce', () => {
    const e = new ErrorApi('x', 503, undefined, { codigo: CODIGO_BASE_OCUPADA });
    expect(esErrorBaseOcupada(e)).toBe(true);
    expect(e.baseOcupada).toBe(true);
  });
  it('otro 503, otro error o un valor suelto no cuentan', () => {
    expect(esErrorBaseOcupada(new ErrorApi('x', 503, undefined, { codigo: 'otra' }))).toBe(false);
    expect(
      esErrorBaseOcupada(new ErrorApi('x', 500, undefined, { codigo: CODIGO_BASE_OCUPADA })),
    ).toBe(false);
    expect(esErrorBaseOcupada(new Error('x'))).toBe(false);
    expect(esErrorBaseOcupada(null)).toBe(false);
  });
});
