import { describe, expect, it } from 'vitest';
import { avisoCarro } from './avisoCarro';
import { TEXTOS_MOTO } from './textos';

/**
 * C-AVISO-CARRO-SIN-CAMIONETA (13 dic 2026): en Valencia la pantalla de Carro decía «Para 6, elige
 * Camioneta» aunque la ciudad solo tiene Carro. Lo vio el auditor de tiendas en las capturas de Apple
 * (guía 2.1 y 2.3: no se anuncia lo que la app no ofrece). La Camioneta se nombra solo si viene en las
 * opciones de la cotización.
 */
describe('avisoCarro', () => {
  for (const idioma of ['es', 'en'] as const) {
    const t = TEXTOS_MOTO[idioma];
    it(`${idioma}: sin Camioneta en la ciudad, no la nombra`, () => {
      const texto = avisoCarro(t, [{ categoria: 'estandar' }]);
      expect(texto).toBe(t.avisoCarroSinXl);
      expect(texto).not.toMatch(/Camioneta|SUV/);
    });
    it(`${idioma}: sin opciones todavía, tampoco`, () => {
      expect(avisoCarro(t, undefined)).toBe(t.avisoCarroSinXl);
    });
    it(`${idioma}: con Camioneta en la lista, la recomienda para 6`, () => {
      expect(avisoCarro(t, [{ categoria: 'estandar' }, { categoria: 'xl' }])).toBe(t.avisoCarro);
    });
  }
});
