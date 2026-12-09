import { describe, expect, it } from 'vitest';
import { nivelCredito } from './logica';

/** C-CREDITO-CONDUCTOR (8 dic 2026): cuándo Driver muestra la deuda y cuándo dice que llegó al límite. */
describe('C-CREDITO-CONDUCTOR: el aviso de la deuda en Driver', () => {
  const c = { limite: 1_000, debe: 0, disponible: 1_000, ganancias: 0 };
  it('sin deuda no hay aviso', () => {
    expect(nivelCredito(null, 50)).toBeNull();
    expect(nivelCredito(c, 50)).toBeNull();
  });
  it('con deuda y crédito para otra comisión: «debe»; sin crédito para otra: «límite»', () => {
    expect(nivelCredito({ ...c, debe: 300, disponible: 700 }, 50)).toBe('debe');
    expect(nivelCredito({ ...c, debe: 980, disponible: 20 }, 50)).toBe('limite');
    expect(nivelCredito({ ...c, debe: 1_000, disponible: 0 }, 0)).toBe('limite');
  });
});
