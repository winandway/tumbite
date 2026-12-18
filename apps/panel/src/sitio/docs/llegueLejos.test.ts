import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_LLEGUE_LEJOS, GUIA_LLEGUE_LEJOS } from './llegueLejos';

/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026) — todos los países. La guía del pasajero está completa en los dos
 * idiomas, con capturas reales de cada idioma, sin nada interno, y publicada en «Para pedir».
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-LLEGUE-LEJOS-HONESTO: la guía pública', () => {
  it('está completa en español e inglés, con su captura real de cada idioma', () => {
    const { es, en } = GUIA_LLEGUE_LEJOS;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBe(CAPTURAS_LLEGUE_LEJOS[idioma].length);
      for (const c of g.capturas ?? []) {
        expect(c.src).toContain(`-${idioma}.webp`);
        expect(existsSync(join(PUBLICO, c.src)), c.src).toBe(true);
      }
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'stripe'])
        expect(texto).not.toContain(p);
    }
  });

  it('está publicada en «Para pedir» en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const)
      expect(
        DOCS[idioma]
          .find((s) => s.id === 'ordering')
          ?.guias.some((g) => g.id === 'ride-driver-says-arrived'),
      ).toBe(true);
  });
});
