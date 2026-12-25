import { describe, expect, it } from 'vitest';
import { equivalenteLocal } from './tasaReferencia';
import { acreditadoPorRecibido, dolaresDeLocal, montoDeBanco } from './recargaRecibida';

/** C-RECARGA-MONTO-RECIBIDO (24 dic 2026): lo que llegó al banco, en centavos de saldo. */
describe('C-RECARGA-MONTO-RECIBIDO', () => {
  it('convierte hacia abajo con la tasa fijada, sin perder el centavo del monto exacto', () => {
    expect(dolaresDeLocal(200_000, 948.9664)).toBe(210);
    expect(dolaresDeLocal(100_000, 948.9664)).toBe(105);
    // Bs 1.897,93 es lo que la app pidió por 2,00: dividir a secas daría 1,99.
    expect(Math.floor(189_793 / 948.9664)).toBe(199);
    for (const usd of [1, 199, 200, 201, 333, 5_000, 99_999])
      for (const tasa of [36.5, 400, 948.9664, 1234.5678]) {
        const bs = equivalenteLocal(usd, tasa);
        expect(dolaresDeLocal(bs, tasa)).toBe(usd);
        expect(dolaresDeLocal(bs - 1, tasa)).toBe(usd - 1);
      }
  });

  it('no acepta montos ni tasas inválidos', () => {
    expect(() => dolaresDeLocal(10.5, 400)).toThrow();
    expect(() => dolaresDeLocal(-1, 400)).toThrow();
    expect(() => dolaresDeLocal(100, 0)).toThrow();
  });

  it('en dólares acredita lo mismo; en bolívares, a la tasa de la recarga', () => {
    expect(acreditadoPorRecibido({ pagadoEn: 'USD', tasa: null }, 550)).toBe(550);
    expect(acreditadoPorRecibido({ pagadoEn: 'VES', tasa: 948.9664 }, 200_000)).toBe(210);
    expect(acreditadoPorRecibido({ pagadoEn: 'VES', tasa: null }, 200_000)).toBeNull();
  });

  it('lee el monto como lo escribe el banco, con o sin separador de miles', () => {
    for (const t of ['2000', '2.000', '2,000', '2.000,00', '2,000.00', 'Bs 2.000,00', '2000,0'])
      expect(montoDeBanco(t), t).toBe(200_000);
    expect(montoDeBanco('1897.93')).toBe(189_793);
    expect(montoDeBanco('1.234.567,89')).toBe(123_456_789);
    for (const t of ['', 'abc', '-5', '20.00.0', '1,2345', '12.34,5678', '1.2.3'])
      expect(montoDeBanco(t), t).toBeNull();
  });
});
