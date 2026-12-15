import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-SIN-JURISDICCIONES-RESTRINGIDAS (15 dic 2026, Stripe): la página de Cuba (y de las otras
 * jurisdicciones sancionadas) ya no existe: el servidor responde 410, nunca 200, con o sin /es/, con o
 * sin barra final, y fuera de los buscadores.
 */
describe('C-SIN-JURISDICCIONES-RESTRINGIDAS · el servidor', () => {
  it('Cuba y las demás responden 410, no 200', async () => {
    const m = mundo();
    for (const ruta of [
      '/country/cuba',
      '/es/country/cuba',
      '/country/cuba/',
      '/country/Cuba',
      '/country/iran',
      '/es/country/north-korea',
      '/country/syria',
      '/country/crimea',
      '/country/donetsk',
      '/country/luhansk',
      '/city/la-habana',
      '/es/city/havana',
    ]) {
      const r = await m.llamar('GET', ruta);
      expect(r.estado, ruta).toBe(410);
      expect(r.res.headers.get('x-robots-tag'), ruta).toContain('noindex');
    }
  });

  it('un país normal no se ve afectado por el 410', async () => {
    const m = mundo();
    const r = await m.llamar('GET', '/country/colombia');
    expect(r.estado).not.toBe(410);
  });
});
